// The Hanoi Trip Directory from its members file (docs/agent-directory.md). A business joins
// with one entry in sites/hub/members.json; this script then writes:
//   - sites/hub/agents/hanoi_directory.hocon, from scripts/directory/hanoi_directory.hocon.tmpl:
//     one partner tool, one card label and one instruction line per member;
//   - allowed_peers in sites/hub/agent-manifest.json: every member's origin, and nothing else;
//   - the LLM proxy's ALLOWED_ORIGINS (llm-proxy/wrangler.jsonc): the hub and every member.
// npm run agents runs it first (scripts/build-agents.sh), then builds the network files.
//
//   node scripts/directory.mjs            # this machine: the members' `dev` origins
//   node scripts/directory.mjs --deploy   # the `deployed` https origins
//   node scripts/directory.mjs --check    # write nothing; exit 1 if a file differs
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { SITES } from "../shared/js/core/sites.js";
import { problems, originOf, networkUrlOf, labelOf } from "../sites/hub/js/domain/members.js";

const root = fileURLToPath(new URL("..", import.meta.url));
export const MEMBERS = "sites/hub/members.json";
export const TEMPLATE = "scripts/directory/hanoi_directory.hocon.tmpl";
export const HOCON = "sites/hub/agents/hanoi_directory.hocon";
export const MANIFEST = "sites/hub/agent-manifest.json";
export const WRANGLER = "llm-proxy/wrangler.jsonc";

/** "a, b or c" */
function orList(items) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} or ${items.at(-1)}`;
}

/** The hub's own origin in this mode. */
export function hubOrigin(mode) {
  return new URL(mode === "deploy" ? SITES.hub.deployed : SITES.hub.dev).origin;
}

/**
 * The new text of every file this script writes, by repo path, from the files' current text.
 * Pure: `read(path)` gives a file's text; nothing is written.
 *
 * :raises Error: When the members file breaks a rule (members.js problems()).
 */
export function plan(mode, read = (path) => readFileSync(`${root}${path}`, "utf8")) {
  const file = JSON.parse(read(MEMBERS));
  const wrong = problems(file);
  if (wrong.length) throw new Error(`${MEMBERS}:\n- ${wrong.join("\n- ")}`);
  const members = file.members;
  const quote = (text) => JSON.stringify(text);
  const founding = members.filter((m) => m.founding).map((m) => m.network);
  const hocon = read(TEMPLATE)
    .replace("@@LINK_LABELS@@", members.map((m) => `        ${quote(networkUrlOf(m, mode))}: ${quote(labelOf(m))}`).join(",\n"))
    .replace("@@MEMBER_LINES@@", members.map((m) => `- ${m.network}: ${m.offers}`).join("\n"))
    .replace("@@FOUNDING@@", orList(founding))
    .replace("@@TOOLS@@", members.map((m) => `                ${quote(networkUrlOf(m, mode))}`).join(",\n"));
  const manifest = JSON.parse(read(MANIFEST));
  manifest.allowed_peers = members.map((m) => originOf(m, mode));
  manifest.peer_policy = {
    mode: "closed",
    deny_origins: [],
    note: `Calls only its member sites (allowed_peers, from members.json: ${members.map((m) => m.name).join(", ")}), each after the visitor agrees on a card. Other agent sites may call this network's shared reads (the member list).`,
  };
  const origins = [hubOrigin(mode), ...members.map((m) => originOf(m, mode))].join(",");
  return {
    [HOCON]: hocon,
    [MANIFEST]: `${JSON.stringify(manifest, null, 2)}\n`,
    [WRANGLER]: read(WRANGLER).replace(/("ALLOWED_ORIGINS":\s*)"[^"]*"/, `$1"${origins}"`),
  };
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
  const changed = Object.entries(files).filter(([path, text]) => {
    try {
      return readFileSync(`${root}${path}`, "utf8") !== text;
    } catch {
      return true;
    }
  });
  if (args.includes("--check")) {
    for (const [path] of changed) console.log(`differs: ${path} (run npm run agents)`);
    process.exit(changed.length ? 1 : 0);
  }
  for (const [path, text] of changed) writeFileSync(`${root}${path}`, text);
  console.log(changed.length ? `Directory (${mode}): wrote ${changed.map(([p]) => p).join(", ")}.` : `Directory (${mode}): nothing to change.`);
}
