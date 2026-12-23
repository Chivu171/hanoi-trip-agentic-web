// Cloudflare Pages headers (docs/architecture.md §6): each site's _headers opens its public agent
// files to every origin and gives runtime/sandbox-worker.js the same CSP as the dev server.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const csp = read("scripts/serve.mjs").match(/const SANDBOX_CSP = "([^"]+)"/)[1];
const SITES = { hub: "hanoi_directory", stays: "hanoi_stays", tours: "hanoi_footsteps", eats: "hanoi_eats", events: "hanoi_events" };

for (const [site, network] of Object.entries(SITES)) {
  test(`hosting: sites/${site}/_headers shares the agent files and sets the sandbox CSP`, () => {
    const headers = read(`sites/${site}/_headers`);
    const rules = Object.fromEntries(headers.split(/\n(?=\/)/).filter((b) => b.startsWith("/"))
      .map((block) => { const [path, ...lines] = block.trim().split("\n"); return [path.trim(), lines.map((l) => l.trim()).filter((l) => l && !l.startsWith("#"))]; }));
    for (const path of ["/agent-manifest.json", `/${network}.network.json`, "/links.json", "/agent-mcp.json", "/.well-known/*"]) {
      assert.deepEqual(rules[path], ["Access-Control-Allow-Origin: *"], path);
      if (!path.includes("*")) assert.ok(existsSync(new URL(`../sites/${site}${path}`, import.meta.url)), `${path} exists`);
    }
    assert.deepEqual(rules["/runtime/sandbox-worker.js"], [`Content-Security-Policy: ${csp}`]);
    assert.doesNotMatch(headers, /X-Frame-Options|frame-ancestors/i, "bridge/ must stay frameable");
  });
}
