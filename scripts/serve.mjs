// Serve the hub and each site on its own port, so each site is its own origin
// (like separate domains on the web):
//   hub :8000  stays :8001  tours :8002  eats :8003  events :8004
// Listens on this machine only, on 127.0.0.1 and ::1. Open each site under its own host name,
// the one its partners use (shared/js/core/sites.js `dev`):
//   Stays http://localhost:8001   Footsteps http://127.0.0.1:8002   Eats http://[::1]:8003
//   the hub http://localhost:8000   Events http://127.0.0.1:8004 (Events' URLs live here, in
//   scripts/partners.mjs and in sites/hub/members.json, never in shared/js/core/sites.js, which is
//   copied into the three sites: a new member joins without changing them)
// To open it from another device on your tailnet:
//   BIND="127.0.0.1 ::1 $(tailscale ip -4)" npm run serve
// To stop one partner, serve only the others (a partner that is down, docs/cross-site.md):
//   ONLY=hub,stays,tours npm run serve
// Ctrl+C stops them all.
//
// Agent files: the public ones (agent-manifest.json, <network>.network.json, links.json,
// agent-mcp.json, .well-known/*) get Access-Control-Allow-Origin: *, so other agent sites can
// read them, as the skill's serve_site.mjs does; runtime/sandbox-worker.js gets its CSP. The
// hub's members.json is public too: pages read it to find the member that shares day_info
// (docs/living-itinerary.md).
//
// Rain on demand, for live runs only (docs/living-itinerary.md 8):
//   LIVING_FORECAST=evening-rain npm run serve
// puts <script src="/__dev/forecast-stub.js"> first in every served page. The stub lives in
// scripts/dev/, outside sites/, so it is never deployed, and without the variable nothing changes.
//
// The model on this machine only: config.local.json (in .gitignore, never committed), e.g.
//   { "llm": { "base_url": "http://<home machine>:1234/v1", "model": "<model id>" } }
// makes each site's served agent-manifest.json call that router as the site-paid default
// (publisher_funded) and its network files ask for that model. The files on disk, and what
// gets deployed, stay as they are. A visitor's own key still goes to byok_router.
//
// Why not `python3 -m http.server`: the Python that ships with macOS (3.9) queues only 5
// waiting connections, and a page asks for dozens of files at once, so the browser sometimes
// got a reset connection and a photo or a script went missing.
import { createServer } from "node:http";
import { createReadStream, existsSync, readFileSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const SITES = [
  { key: "hub", port: 8000, dir: join(root, "sites/hub") },
  { key: "stays", port: 8001, dir: join(root, "sites/stays") },
  { key: "tours", port: 8002, dir: join(root, "sites/tours") },
  { key: "eats", port: 8003, dir: join(root, "sites/eats") },
  { key: "events", port: 8004, dir: join(root, "sites/events") },
];
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".md": "text/markdown; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8", ".hocon": "text/plain; charset=utf-8",
};

const SANDBOX_CSP = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";

/** The local model settings from config.local.json, or null. */
export function localLlm(file = join(root, "config.local.json")) {
  if (!existsSync(file)) return null;
  const llm = JSON.parse(readFileSync(file, "utf8")).llm;
  return llm?.base_url ? llm : null;
}

/**
 * The URL paths other sites may read, from a site's agent-manifest.json (as serve_site.mjs):
 * the manifest, links, agent-mcp, each local network file and the two .well-known files.
 */
export function publicPaths(manifest) {
  const paths = new Set(["/agent-manifest.json", "/links.json", "/agent-mcp.json", "/members.json"]);
  for (const entry of manifest?.networks ?? []) {
    if (typeof entry?.hocon === "string" && entry.hocon && !/^[a-z][a-z0-9+.-]*:/i.test(entry.hocon)) {
      paths.add(`/${entry.hocon.replace(/^(\.\/|\/)+/, "")}`);
    }
  }
  const protocol = String(manifest?.linking?.protocol ?? "").match(/^([a-z][a-z0-9-]*)-link\/v1$/);
  if (protocol) {
    paths.add(`/.well-known/${protocol[1]}.json`);
    paths.add(`/.well-known/${protocol[1]}-agent.json`);
  }
  return paths;
}

/** A served copy of an agent file with the local model in it; other files unchanged. */
export function withLocalLlm(urlPath, text, llm, networkPaths) {
  if (!llm) return text;
  if (urlPath === "/agent-manifest.json") {
    const manifest = JSON.parse(text);
    manifest.llm_router = { ...manifest.llm_router, base_url: llm.base_url, publisher_funded: true, mock: false };
    if (llm.byok_router) manifest.llm_router.byok_router = llm.byok_router;
    return JSON.stringify(manifest, null, 2);
  }
  if (llm.model && networkPaths.has(urlPath) && urlPath.endsWith(".network.json")) {
    const network = JSON.parse(text);
    network.llm_config = { ...network.llm_config, model_name: llm.model };
    return JSON.stringify(network, null, 2);
  }
  return text;
}

/** The dev-only forecast stub (scripts/dev/forecast-stub.js) and the scenarios it knows. */
export const STUB_PATH = "/__dev/forecast-stub.js";
export const STUB_FILE = join(root, "scripts/dev/forecast-stub.js");
export const SCENARIOS = ["evening-rain", "dry"];

/** A served page with the forecast stub first in its <head>, when LIVING_FORECAST names a scenario. */
export function withForecastStub(urlPath, text, scenario) {
  if (!scenario || !/(\/|\.html)$/.test(urlPath)) return text;
  if (!SCENARIOS.includes(scenario)) throw new Error(`LIVING_FORECAST: unknown scenario ${scenario}. Use ${SCENARIOS.join(", ")}.`);
  return text.replace(/<head([^>]*)>/i, `<head$1>\n<script src="${STUB_PATH}" data-scenario="${scenario}"></script>`);
}

/** The sites ONLY= names ("hub,stays,tours"), or all of them when it is empty. */
export function chosenSites(only = "") {
  const keys = only.split(/[\s,]+/).filter(Boolean);
  const unknown = keys.filter((key) => !SITES.some((site) => site.key === key));
  if (unknown.length) throw new Error(`ONLY: unknown site ${unknown.join(", ")}. Use hub, stays, tours, eats, events.`);
  return keys.length ? SITES.filter((site) => keys.includes(site.key)) : SITES;
}

/** The file a URL path names inside `dir`, or null if it points outside it. */
export function fileFor(dir, urlPath) {
  const path = decodeURIComponent(urlPath.split("?")[0]);
  const file = resolve(dir, "." + normalize(path));
  return file === dir || file.startsWith(dir.endsWith(sep) ? dir : dir + sep) ? file : null;
}

async function manifestOf(dir) {
  try {
    return JSON.parse(await readFile(join(dir, "agent-manifest.json"), "utf8"));
  } catch {
    return null;
  }
}

function handler(dir, port, llm, scenario) {
  const base = resolve(dir);
  return async (req, res) => {
    // One line per request, so a missing photo or script shows up here: ":8003 404 /js/x.js".
    res.on("finish", () => { if (process.env.QUIET !== "1") console.log(`:${port} ${res.statusCode} ${req.url}`); });
    const send = (status, text) => res.writeHead(status, { "content-type": "text/plain; charset=utf-8" }).end(text);
    if (req.method !== "GET" && req.method !== "HEAD") return send(405, "Method not allowed");
    let file;
    try {
      file = fileFor(base, req.url);
    } catch {
      return send(400, "Bad path");
    }
    if (!file) return send(403, "Forbidden");
    if (scenario && req.url.split("?")[0] === STUB_PATH) file = STUB_FILE;
    try {
      let info = await stat(file);
      if (info.isDirectory()) {
        if (!req.url.split("?")[0].endsWith("/")) return res.writeHead(301, { location: req.url.replace(/(\?|$)/, "/$1") }).end();
        file = join(file, "index.html");
        info = await stat(file);
      }
      const urlPath = req.url.split("?")[0];
      const headers = {
        "content-type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream",
        "cache-control": "no-store", // always the file as it is now, while editing
      };
      // read on each request, so a rebuild needs no restart
      const manifest = urlPath.endsWith(".json") ? await manifestOf(base) : null;
      const shared = manifest ? publicPaths(manifest) : new Set();
      if (shared.has(urlPath)) headers["access-control-allow-origin"] = "*";
      if (urlPath === "/runtime/sandbox-worker.js") headers["content-security-policy"] = SANDBOX_CSP;
      if (scenario && extname(file).toLowerCase() === ".html") {
        const body = Buffer.from(withForecastStub(file, await readFile(file, "utf8"), scenario));
        res.writeHead(200, { ...headers, "content-length": body.length });
        return res.end(req.method === "HEAD" ? undefined : body);
      }
      if (manifest && llm && shared.has(urlPath)) {
        const body = Buffer.from(withLocalLlm(urlPath, await readFile(file, "utf8"), llm, shared));
        res.writeHead(200, { ...headers, "content-length": body.length });
        return res.end(req.method === "HEAD" ? undefined : body);
      }
      res.writeHead(200, { ...headers, "content-length": info.size });
      if (req.method === "HEAD") return res.end();
      createReadStream(file).pipe(res);
    } catch {
      send(404, "Not found");
    }
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const hosts = (process.env.BIND || "127.0.0.1 ::1").split(/\s+/).filter(Boolean);
  const sites = chosenSites(process.env.ONLY);
  // LOCAL_LLM=off: ignore config.local.json, as the deployed sites (visitors bring a key in ⚙).
  const llm = process.env.LOCAL_LLM === "off" ? null : localLlm();
  if (llm) console.log(`Default model (config.local.json): ${llm.model ?? "as each network says"} at ${llm.base_url}`);
  const scenario = process.env.LIVING_FORECAST || null;
  if (scenario) {
    withForecastStub("/", "<head>", scenario); // refuses an unknown scenario before listening
    console.log(`Forecast stub on every page: ${scenario} (dev only, scripts/dev/forecast-stub.js)`);
  }
  for (const host of hosts) {
    for (const { port, dir } of sites) {
      createServer(handler(dir, port, llm, scenario)).listen({ port, host, backlog: 511 });
    }
  }
  const open = { hub: "http://localhost:8000", stays: "http://localhost:8001", tours: "http://127.0.0.1:8002", eats: "http://[::1]:8003", events: "http://127.0.0.1:8004" };
  console.log(sites.map((site) => `${site.key} ${open[site.key]}`).join("   "));
}
