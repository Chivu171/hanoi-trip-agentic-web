// Before the repo goes public: no tracked file holds a home or tailnet address, a local path with a
// user name, an account id, a key or a file that only belongs on this machine. Matches by pattern
// only, so this file names no real value. The runtime copies (sites/*/runtime) and vendor/ are
// third-party files and are skipped.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SKIP = [/^sites\/[^/]+\/runtime\//, /(^|\/)vendor\//, /\.(png|jpe?g|webp|ico|gz)$/];

/** The tracked files this test reads. */
function tracked() {
  return execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" }).split("\0").filter(Boolean);
}

/** What must not be in a public file. Test fixtures use 100.64.0.0/16 and fake keys. */
export const RULES = [
  { what: "a tailnet (CGNAT) address outside the 100.64.0.0/16 test block", re: /\b100\.(6[5-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b/ },
  { what: "a private LAN address", re: /\b(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/ },
  { what: "a local path with a user name", re: /\/Users\/(?!<)[A-Za-z0-9._-]+|\/home\/(?!<)[a-z][a-z0-9._-]+\/|C:\\Users\\[^\\<]+/ },
  { what: "a tailnet machine name", re: /\b[a-z0-9-]+\.[a-z0-9-]+\.ts\.net\b/i },
  { what: "an account id", re: /account[\w" :=-]{0,20}\b[0-9a-f]{32}\b/i },
  { what: "an API key", re: /\b(sk-(or-v1-)?[A-Za-z0-9]{24,}|Bearer\s+[A-Za-z0-9._-]{24,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,})/ },
];

/** Every rule a text breaks, as "file:line what". */
export function findings(file, text) {
  const out = [];
  text.split("\n").forEach((line, i) => {
    for (const rule of RULES) if (rule.re.test(line)) out.push(`${file}:${i + 1} ${rule.what}`);
  });
  return out;
}

test("privacy: the rules catch each kind and let the test fixtures through", () => {
  const caught = (line) => findings("x", line).map((f) => f.replace(/^x:1 /, ""));
  assert.deepEqual(caught(`http://${["100", "101", "2", "3"].join(".")}:1234/v1`), [RULES[0].what]);
  assert.deepEqual(caught("host 100.64.0.10 and 100.64.1.2"), []);
  assert.deepEqual(caught("lms server start --bind <home-model-host>"), []);
  assert.deepEqual(caught(`on ${["192", "168", "1", "20"].join(".")}`), [RULES[1].what]);
  assert.deepEqual(caught(`cd /${"Users"}/someone/project`), [RULES[2].what]);
  assert.deepEqual(caught("cd /Users/<you>/project"), []);
  assert.deepEqual(caught(`box.tail1234.${"ts"}.net`), [RULES[3].what]);
  assert.deepEqual(caught(`"account_id": "${"a1".repeat(16)}"`), [RULES[4].what]);
  assert.deepEqual(caught(`key ${"sk-or-v1-"}${"Ab3".repeat(10)}`), [RULES[5].what]);
  assert.deepEqual(caught('const KEY = "sk-test-not-a-real-key";'), []);
});

test("privacy: no tracked file holds an address, a user's path, an account id or a key", () => {
  const files = tracked().filter((f) => !SKIP.some((re) => re.test(f)));
  assert.ok(files.length > 100, `only ${files.length} tracked files read`);
  const found = files.flatMap((f) => findings(f, readFileSync(new URL(f, `file://${ROOT}`), "utf8")));
  assert.deepEqual(found, []);
});

test("privacy: nothing that belongs only on this machine is tracked", () => {
  const local = tracked().filter((f) => /(^|\/)\.wrangler\/|(^|\/)config\.local\.|(^|\/)\.env(\.|$)|\.dev\.vars$/.test(f));
  assert.deepEqual(local, []);
});
