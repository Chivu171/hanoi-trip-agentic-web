// Serve the hub and each site on its own port, so each site is its own origin
// (like separate domains on the web):
//   hub :8000  stays :8001  tours :8002  eats :8003
// Listens on localhost only. To open it from another device on your tailnet:
//   BIND="127.0.0.1 $(tailscale ip -4)" npm run serve
// Ctrl+C stops them all.
//
// Why not `python3 -m http.server`: the Python that ships with macOS (3.9) queues only 5
// waiting connections, and a page asks for dozens of files at once, so the browser sometimes
// got a reset connection and a photo or a script went missing.
import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const SITES = [
  { port: 8000, dir: root },
  { port: 8001, dir: join(root, "sites/stays") },
  { port: 8002, dir: join(root, "sites/tours") },
  { port: 8003, dir: join(root, "sites/eats") },
];
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".md": "text/markdown; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8", ".hocon": "text/plain; charset=utf-8",
};

/** The file a URL path names inside `dir`, or null if it points outside it. */
export function fileFor(dir, urlPath) {
  const path = decodeURIComponent(urlPath.split("?")[0]);
  const file = resolve(dir, "." + normalize(path));
  return file === dir || file.startsWith(dir.endsWith(sep) ? dir : dir + sep) ? file : null;
}

function handler(dir, port) {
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
    try {
      let info = await stat(file);
      if (info.isDirectory()) {
        if (!req.url.split("?")[0].endsWith("/")) return res.writeHead(301, { location: req.url.replace(/(\?|$)/, "/$1") }).end();
        file = join(file, "index.html");
        info = await stat(file);
      }
      res.writeHead(200, {
        "content-type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream",
        "content-length": info.size,
        "cache-control": "no-store", // always the file as it is now, while editing
      });
      if (req.method === "HEAD") return res.end();
      createReadStream(file).pipe(res);
    } catch {
      send(404, "Not found");
    }
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const hosts = (process.env.BIND || "127.0.0.1").split(/\s+/).filter(Boolean);
  for (const host of hosts) {
    for (const { port, dir } of SITES) {
      createServer(handler(dir, port)).listen({ port, host, backlog: 511 });
    }
    const name = host === "127.0.0.1" ? "localhost" : host;
    console.log(`Hub http://${name}:8000   Stays :8001   Tours :8002   Eats :8003`);
  }
}
