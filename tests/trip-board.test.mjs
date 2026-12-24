// The trip board's shared core (docs/cruse-trip-board.md): rows → checks → one presentation,
// and the page's ledger of partner answers. Each site's own mapping is tested in its agent test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pinClock, TODAY } from "./helpers.mjs";
import { TripBoard, BOARD_ID, MAX_ROWS, findIn, sameSite, timeOf, cell, partnerLink, privacyProblem } from "../shared/js/core/trip-board.js";
import { PartnerLedger } from "../shared/js/core/partner-ledger.js";
import { normalizePresentation } from "../sites/eats/runtime/cruse.js";
import { TraceBus } from "../sites/eats/runtime/trace.js";

await pinClock(); // Thursday 10 Dec 2026

const SITE = { name: "Hanoi Eats", network: "hanoi_eats" };
const REF = "http://[::1]:8003/hanoi_eats#save_to_plan";
/** This site's lookup: two known places, one with a button. */
const own = (row, date) => {
  if (/cha ca|chả cá/i.test(row.place)) return { ok: true, place: "Chả Cá Lã Vọng, Nguyễn Trường Tộ", button: { action: REF, label: "Save to my plan", arguments: { place: "cha-ca", date } } };
  return { ok: false, reason: `${row.place} is not a place on Hanoi Eats` };
};
const FOOTSTEPS = { network: "hanoi_footsteps", name: "Hanoi Footsteps", text: "Open on Fri 11 Dec: **Hỏa Lò Prison** (1 Hỏa Lò, 08:00–17:00) and the Temple of Literature.", at: new Date("2026-12-10T02:42:00Z") };
const row = (over = {}) => ({ day: "2026-12-11", time: "19:00", place: "Chả Cá Lã Vọng", site: "Hanoi Eats", why: "near your stay", ...over });

test("trip board: a valid board is one report and a button per own row, and the runtime accepts it as it is", () => {
  const out = TripBoard.build({ rows: [row(), row({ place: "hoa lo prison", site: "Hanoi Footsteps", time: "morning", why: "history" })], site: SITE, own, ledger: [FOOTSTEPS], now: new Date("2026-12-10T03:00:00Z") });
  assert.equal(out.ok, true);
  assert.equal(out.shown, 2);
  assert.deepEqual(out.left_off, []);
  const { presentation, issues } = normalizePresentation(out.presentation, "x");
  assert.deepEqual(issues, []);
  // What the model reads is itself a presentation: passing the whole result works too.
  const seen = JSON.parse(JSON.stringify(out));
  assert.equal(seen.presentation, undefined, "not twice");
  const whole = normalizePresentation(seen, "x");
  assert.deepEqual(whole.issues, []);
  assert.deepEqual(whole.presentation.components.map((c) => c.id), presentation.components.map((c) => c.id));
  assert.deepEqual(presentation.components.map((c) => [c.kind, c.id]), [["report", BOARD_ID], ["action", "row-2"]]);
  const md = presentation.components[0].markdown;
  // Sorted by day and time: the morning sight first.
  assert.match(md, /\| 1 \| Fri 11 Dec \| morning \| Hỏa Lò Prison \|/);
  assert.match(md, /\| 2 \| Fri 11 Dec \| 19:00 \| Chả Cá Lã Vọng, Nguyễn Trường Tộ \| Hanoi Eats \| near your stay \| Hanoi Eats data \|/);
  assert.match(md, /Checked by Hanoi Eats at 10:00\./);
  const button = presentation.components[1];
  assert.equal(button.action, REF);
  assert.deepEqual(button.arguments, { place: "cha-ca", date: "2026-12-11" });
  assert.equal(button.title, "Row 2 · Fri 11 Dec 19:00 · Chả Cá Lã Vọng, Nguyễn Trường Tộ");
});

test("trip board: a row with a missing field is refused with a reason, and the others stay", () => {
  for (const field of ["day", "time", "place", "site", "why"]) {
    const out = TripBoard.build({ rows: [row({ [field]: "" }), row()], site: SITE, own });
    assert.equal(out.ok, true, field);
    assert.equal(out.shown, 1, field);
    assert.equal(out.left_off.length, 1, field);
    assert.match(out.left_off[0].reason, new RegExp(`missing ${field}`), field);
    assert.match(TripBoard.markdownOf(out.presentation), /Not on the board:/);
  }
  const none = TripBoard.build({ rows: [row({ why: undefined })], site: SITE, own });
  assert.equal(none.ok, false);
  assert.equal(none.left_off[0].row, 1);
  // Bad time, a day that is no date, a past day, an own place the site does not have.
  const bad = TripBoard.build({ rows: [row({ time: "late" }), row({ day: "someday" }), row({ day: "2026-12-01" }), row({ place: "Pizza Hut" })], site: SITE, own });
  assert.equal(bad.ok, false);
  const reasons = bad.left_off.map((l) => l.reason);
  for (const [i, pattern] of [/is not HH:MM/, /is not a date/, /Tue 1 Dec is in the past/, /Pizza Hut is not a place on Hanoi Eats/].entries()) assert.match(reasons[i], pattern);
});

test("trip board: a partner row keeps its source, its link and the partner's spelling, and has no button", () => {
  const out = TripBoard.build({ rows: [row({ place: "Hoa Lo Prison (1 Hoa Lo)", site: "Footsteps", time: "09:00" })], site: SITE, own, ledger: [FOOTSTEPS] });
  assert.equal(out.ok, true);
  const md = TripBoard.markdownOf(out.presentation);
  assert.match(md, /\| Hỏa Lò Prison \| \[Hanoi Footsteps ↗\]\(http:\/\/127\.0\.0\.1:8002\/\?open=[^)\s]+\) \| near your stay \| Hanoi Footsteps's answer, 09:42 \|/);
  // The link opens that sight's own panel on Footsteps (?open=), with the day: nothing else.
  const link = new URL(/\]\((http[^)]+)\)/.exec(md)[1]);
  assert.deepEqual([...link.searchParams], [["open", "Hỏa Lò Prison"], ["date", "2026-12-11"], ["time", "09:00"]]);
  assert.equal(partnerLink("hanoi_stays", { place: "Lantern Lane House", date: "2026-12-11" }), "http://localhost:8001/?open=Lantern+Lane+House&checkIn=2026-12-11");
  assert.doesNotMatch(md, /Hanoi Eats data/, "never labelled as this site");
  assert.equal(out.presentation.components.length, 1, "no button for a partner row");
  // A member not in sites.js links to the hub.
  assert.equal(partnerLink("hanoi_events"), "http://localhost:8000/");
});

test("trip board: a partner row with no answer from it, or a place not in the answer, is refused", () => {
  const out = TripBoard.build({ rows: [
    row({ place: "Temple of Literature", site: "Hanoi Stays" }),
    row({ place: "Ho Chi Minh Mausoleum", site: "Hanoi Footsteps" }),
    row(),
  ], site: SITE, own, ledger: [FOOTSTEPS] });
  assert.equal(out.shown, 1);
  assert.deepEqual(out.left_off.map((l) => l.reason), ["Hanoi Stays has not answered in this chat", "not in an answer from Hanoi Footsteps in this chat"]);
  // "near …" is where, not a place, even when the partner's answer says it.
  const vague = TripBoard.build({ rows: [row({ place: "near Hỏa Lò", site: "Hanoi Footsteps" }), row()], site: SITE, own, ledger: [FOOTSTEPS] });
  assert.deepEqual(vague.left_off.map((l) => l.reason), ["not a place's name"]);
  // A partner's place cannot pass as this site's own.
  const posing = TripBoard.build({ rows: [row({ place: "Hỏa Lò Prison", site: "Hanoi Eats" })], site: SITE, own, ledger: [FOOTSTEPS] });
  assert.equal(posing.ok, false);
});

test("trip board: contact details, the visitor's own name and booking codes never reach the board", () => {
  const said = ["My name is Anna Lee, plan my Friday please"];
  const rows = [
    row({ why: "email me at anna.lee@example.com" }),
    row({ why: "call +84 912 345 678" }),
    row({ why: "for Anna Lee" }),
    row({ why: "booked as HS-7KQ2" }),
    row({ place: "hf-ab12 tour", site: "Hanoi Footsteps" }),
    row(),
  ];
  // An OpenStreetMap id is not a phone number.
  assert.equal(privacyProblem(row({ place: "osm-node-10044381092" })), "");
  const out = TripBoard.build({ rows, site: SITE, own, ledger: [FOOTSTEPS], visitorSaid: said });
  assert.equal(out.shown, 1);
  assert.deepEqual(out.left_off.map((l) => l.reason), ["a row held contact details", "a row held contact details", "a row held contact details", "a row held a booking code", "a row held a booking code"]);
  const all = JSON.stringify(out);
  for (const secret of ["anna.lee@example.com", "912 345", "Anna Lee", "HS-7KQ2", "hf-ab12"]) assert.ok(!all.includes(secret), secret);
});

test("trip board: cells cannot break the table or add a link; at most 12 rows", () => {
  assert.equal(cell("a | b\n[x](https://evil.example) *c*"), "a \\| b x(https://evil.example) c");
  const out = TripBoard.build({ rows: Array.from({ length: MAX_ROWS + 2 }, (_, i) => row({ time: `${String(6 + i).padStart(2, "0")}:00` })), site: SITE, own });
  assert.equal(out.shown, MAX_ROWS);
  assert.equal(out.left_off.length, 2);
  assert.match(out.left_off[0].reason, /holds 12 rows/);
});

test("trip board: day, time, site and place helpers", () => {
  assert.deepEqual(timeOf("7:30"), { text: "07:30", at: "07:30" });
  assert.deepEqual(timeOf("19h"), { text: "19:00", at: "19:00" });
  assert.deepEqual(timeOf("tối"), { text: "evening", at: "19:00" });
  assert.equal(timeOf("25:00"), null);
  assert.ok(sameSite("hanoi_footsteps", { name: "Hanoi Footsteps", network: "hanoi_footsteps" }));
  assert.ok(sameSite("Hanoi Eats Assistant", SITE));
  assert.ok(!sameSite("Hanoi", SITE));
  assert.equal(findIn("Try Bún Chả Hương Liên (24 Lê Văn Hưu).", "bun cha huong lien"), "Bún Chả Hương Liên");
  assert.equal(findIn("Bún chả", "bu"), null, "fewer than 3 letters never match");
  assert.equal(findIn("Phở Thìnner", "pho thin"), null, "word boundaries");
  // The visitor's "thứ 6" is the coming Friday.
  const out = TripBoard.build({ rows: [row({ day: "thứ 6" })], site: SITE, own });
  assert.match(TripBoard.markdownOf(out.presentation), /Fri 11 Dec/);
  assert.equal(TODAY, "2026-12-10");
});

test("partner ledger: keeps other networks' answers, names them from their manifest, forgets on New chat", () => {
  const trace = new TraceBus();
  const ledger = new PartnerLedger("hanoi_eats").attach(trace);
  const span = trace.start("remote_fetch", { network: "hanoi_footsteps" });
  trace.end(span, { network: "hanoi_footsteps", peerOrigin: "http://127.0.0.1:8002", brand: "Hanoi Footsteps Assistant" });
  trace.note("agent_result", { network: "hanoi_footsteps", origin: "127.0.0.1:8002", agent: "footsteps_guide", text: FOOTSTEPS.text });
  trace.note("agent_result", { network: "hanoi_eats", origin: "[::1]:8003", agent: "eats_guide", text: "Our own answer" });
  trace.note("agent_result", { network: "hanoi_events", agent: "events_guide", text: "" });
  trace.note("agent_result", { network: "hanoi_events", agent: "events_guide", text: "Christmas Eve on Nhà Thờ street" });
  const entries = ledger.entries();
  assert.deepEqual(entries.map((e) => [e.network, e.name]), [["hanoi_footsteps", "Hanoi Footsteps"], ["hanoi_events", "Hanoi Events"]]);
  ledger.clear();
  assert.deepEqual(ledger.entries(), []);
});

test("partner ledger: the copy check notes a board the page did not build, and only that", () => {
  const trace = new TraceBus();
  const ledger = new PartnerLedger("hanoi_eats").attach(trace);
  const noted = [];
  ledger.onChanged = (ev) => noted.push(ev.agent);
  const built = TripBoard.build({ rows: [row()], site: SITE, own }).presentation;
  ledger.keep(built);
  trace.note("presentation_proposal", { network: "hanoi_eats", agent: "eats_guide", presentation: built });
  assert.deepEqual(noted, []);
  const changed = structuredClone(built);
  changed.components[0].markdown += "\n| 9 | Sat 12 Dec | 10:00 | Made up | Hanoi Eats | x | Hanoi Eats data |";
  trace.note("presentation_proposal", { network: "hanoi_eats", agent: "eats_guide", presentation: changed });
  trace.note("presentation_proposal", { network: "hanoi_eats", agent: "eats_guide", presentation: { version: 1, components: [{ kind: "info", fields: { a: 1 } }] } });
  assert.deepEqual(noted, ["eats_guide"]);
  assert.equal(TripBoard.changed(changed, ledger.built), true);
});

test("receipt line: this page's own dialog actions get one line; anything else stays as the runtime wrote it", async () => {
  const { receiptLine } = await import("../shared/js/ui/receipt-line.js");
  const base = "http://[::1]:8003/hanoi_eats";
  const lines = { save_to_plan: (r) => `Saved to your plan: ${r.saved.name}.` };
  const bubble = (ref, status, result) => `${ref}: ${status}\n${JSON.stringify(result, null, 2)}`;
  assert.equal(receiptLine(bubble(`${base}#save_to_plan`, "succeeded", { ok: true, saved: { name: "Chả Cá" } }), base, lines), "Saved to your plan: Chả Cá.");
  assert.equal(receiptLine(bubble(`${base}#save_to_plan`, "succeeded", { ok: false, reason: "That day has passed." }), base, lines), "Nothing changed: That day has passed.");
  assert.equal(receiptLine(bubble(`${base}#save_to_plan`, "unknown", {}), base, lines), null);
  assert.equal(receiptLine(bubble("http://127.0.0.1:8002/hanoi_footsteps#save_to_plan", "succeeded", { ok: true }), base, lines), null, "another site's action");
  assert.equal(receiptLine(bubble(`${base}#remove_from_plan`, "succeeded", { ok: true }), base, lines), null, "not in the lines");
  assert.equal(receiptLine("Here is your plan.", base, lines), null);
});
