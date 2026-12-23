// Partner URLs from one config: shared/js/core/sites.js. Writes each site's partner network URLs
// (the front agent's "tools" and "link_labels" in agents/*.hocon) and its manifest's
// allowed_peers. The LLM proxy's ALLOWED_ORIGINS come from the directory's members file
// (scripts/directory.mjs), which lists these sites too.
//
//   node scripts/partners.mjs            # this machine: the `dev` origins (changes nothing today)
//   node scripts/partners.mjs --deploy   # the `deployed` https origins; refuses while one is empty
//   node scripts/partners.mjs --check    # write nothing; exit 1 if the files differ from the config
//
// Then run npm run agents, which rebuilds the network files from the .hocon files.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { SITES } from "../shared/js/core/sites.js";

const root = fileURLToPath(new URL("..", import.meta.url));
/** Each site's folder, its .hocon, and its partners in the order its agents list them: the two
 * sister sites, then the hub's directory (docs/agent-directory.md), which finds every other member. */
export const LAYOUT = {
  stays: { dir: "sites/stays", hocon: "sites/stays/agents/hanoi_stays.hocon", partners: ["eats", "tours", "hub"] },
  tours: { dir: "sites/tours", hocon: "sites/tours/agents/hanoi_footsteps.hocon", partners: ["eats", "stays", "hub"] },
  eats: { dir: "sites/eats", hocon: "sites/eats/agents/hanoi_eats.hocon", partners: ["tours", "stays", "hub"] },
  // A member that joined through the directory: its one partner is the hub. It is not in SITES,
  // which is copied into the three sites; its own URLs are in sites/hub/members.json.
  events: { dir: "sites/events", hocon: "sites/events/agents/hanoi_events.hocon", partners: ["hub"] },
};

/** The folder a site is served from, with no "/" at the end, in this mode. */
export function originOf(key, mode, sites = SITES) {
  const site = sites[key];
  if (mode === "deploy") {
    if (!site.deployed) throw new Error(`SITES.${key}.deployed is empty in shared/js/core/sites.js: fill in its https URL first.`);
    const url = new URL(site.deployed);
    if (url.protocol !== "https:") throw new Error(`SITES.${key}.deployed must be https (${site.deployed}).`);
    return site.deployed.replace(/\/$/, "");
  }
  return site.dev;
}

/** A site's network URL in this mode: its folder, then its network name. */
export function networkUrl(key, mode, sites = SITES) {
  return `${originOf(key, mode, sites)}/${sites[key].network}`;
}

/**
 * The new text of every file this script writes, by repo path, from the files' current text.
 * Pure: `read(path)` gives a file's text; nothing is written.
 */
export function plan(mode, read = (path) => readFileSync(`${root}${path}`, "utf8"), sites = SITES) {
  const out = {};
  for (const [key, layout] of Object.entries(LAYOUT)) {
    // Any quoted URL that ends in a partner's network name becomes that partner's URL.
    let hocon = read(layout.hocon);
    for (const partner of layout.partners) {
      const name = sites[partner].network;
      hocon = hocon.replace(new RegExp(`"https?://[^"\\s]+/${name}"`, "g"), `"${networkUrl(partner, mode, sites)}"`);
    }
    out[layout.hocon] = hocon;
    const manifestPath = `${layout.dir}/agent-manifest.json`;
    const manifest = JSON.parse(read(manifestPath));
    manifest.allowed_peers = layout.partners.map((partner) => new URL(originOf(partner, mode, sites)).origin);
    out[manifestPath] = `${JSON.stringify(manifest, null, 2)}\n`;
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const mode = args.includes("--deploy") ? "deploy" : "dev";
  let files;
  try {
    files = plan(mode);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  const changed = Object.entries(files).filter(([path, text]) => readFileSync(`${root}${path}`, "utf8") !== text);
  if (args.includes("--check")) {
    for (const [path] of changed) console.log(`differs: ${path}`);
    process.exit(changed.length ? 1 : 0);
  }
  for (const [path, text] of changed) writeFileSync(`${root}${path}`, text);
  console.log(changed.length ? `Wrote (${mode}): ${changed.map(([p]) => p).join(", ")}. Now run npm run agents.` : `Nothing to change (${mode}).`);
}
