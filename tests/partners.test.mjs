// scripts/partners.mjs: the partner URLs of all three sites, and the LLM proxy's allowed
// origins, come from one config (shared/js/core/sites.js). Pure checks: nothing is written.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SITES } from "../shared/js/core/sites.js";
import { plan, LAYOUT, WRANGLER, networkUrl } from "../scripts/partners.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const SAMPLE = {
  stays: { ...SITES.stays, deployed: "https://owner.github.io/hanoi-trip-agentic-web/sites/stays/" },
  tours: { ...SITES.tours, deployed: "https://hanoi-footsteps.pages.dev/" },
  eats: { ...SITES.eats, deployed: "https://hanoi-eats.pages.dev" },
};

test("partners: the files already match the dev config (no drift)", () => {
  for (const [path, text] of Object.entries(plan("dev", read))) assert.equal(read(path), text, `${path}: run node scripts/partners.mjs`);
});

test("partners: --deploy refuses while a site has no https URL", () => {
  assert.throws(() => plan("deploy", read, { ...SAMPLE, stays: { ...SAMPLE.stays, deployed: "" } }), /SITES\.stays\.deployed is empty/);
  assert.throws(() => plan("deploy", read, { ...SAMPLE, eats: { ...SAMPLE.eats, deployed: "http://hanoi-eats.example" } }), /must be https/);
});

test("partners: --deploy writes the https URLs into every agent, manifest and the proxy", () => {
  const files = plan("deploy", read, SAMPLE);
  for (const [key, layout] of Object.entries(LAYOUT)) {
    const hocon = files[layout.hocon];
    assert.doesNotMatch(hocon, /"http:\/\/(localhost|127\.0\.0\.1|\[::1\])/, `${key}: no dev URL left`);
    for (const partner of layout.partners) {
      const url = networkUrl(partner, "deploy", SAMPLE);
      assert.equal(hocon.split(`"${url}"`).length - 1, 2, `${key}: ${url} in tools and link_labels`);
    }
    const manifest = JSON.parse(files[`${layout.dir}/agent-manifest.json`]);
    assert.deepEqual(manifest.allowed_peers, layout.partners.map((p) => new URL(SAMPLE[p].deployed).origin));
    assert.equal(manifest.peer_policy.mode, "closed");
  }
  assert.equal(networkUrl("stays", "deploy", SAMPLE), "https://owner.github.io/hanoi-trip-agentic-web/sites/stays/hanoi_stays");
  assert.match(files[WRANGLER], /"ALLOWED_ORIGINS": "https:\/\/owner\.github\.io,https:\/\/hanoi-footsteps\.pages\.dev,https:\/\/hanoi-eats\.pages\.dev"/);
  // And back: dev mode from the deployed text gives today's files again.
  const back = plan("dev", (path) => files[path] ?? read(path));
  for (const [path, text] of Object.entries(back)) assert.equal(text, read(path), path);
});
