// The trip board's shared core (docs/cruse-trip-board.md): rows → checks → one presentation,
// and the page's ledger of partner answers. Each site's own mapping is tested in its agent test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pinClock, TODAY } from "./helpers.mjs";
import { TripBoard, BOARD_ID, MAX_ROWS, NEXT, LATE, LATE_AFTER, ROWS_SCHEMA, rowOf, findIn, sameSite, timeOf, cell, partnerLink, privacyProblem } from "../shared/js/core/trip-board.js";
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
  assert.equal(out.left_off, undefined, "left_off only when a row was left off");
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
  // Sorted by day and time: the morning sight first. One day: the title says it, no Day column.
  assert.equal(presentation.components[0].title, "Your trip board · Fri 11 Dec");
  assert.match(md, /^\| # \| Time \| Place \| Site \| Why \|\n/);
  assert.match(md, /\| 1 \| morning \| Hỏa Lò Prison \| \[Hanoi Footsteps ↗\]/);
  assert.match(md, /\| 2 \| 19:00 \| Chả Cá Lã Vọng, Nguyễn Trường Tộ \| Hanoi Eats \| near your stay \|$/m);
  assert.match(md, /Checked by Hanoi Eats at 10:00\. Hanoi Footsteps rows: from its answer in this chat at 09:42\. Nothing is saved or sent until you confirm in this site's own dialog\./);
  const button = presentation.components[1];
  assert.equal(button.action, REF);
  assert.deepEqual(button.arguments, { place: "cha-ca", date: "2026-12-11" });
  assert.equal(button.title, "Row 2 · Chả Cá Lã Vọng");
});

test("trip board: a row with a missing field is refused with a reason, and the others stay", () => {
  // An empty time or site is filled in (all day, this site): see the run 7 test below.
  for (const field of ["day", "place", "why"]) {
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
  assert.match(md, /\| Hỏa Lò Prison \| \[Hanoi Footsteps ↗\]\(http:\/\/127\.0\.0\.1:8002\/\?open=Hỏa\+Lò\+Prison&date=2026-12-11&time=09:00\) \| near your stay \|$/m);
  assert.match(md, /Hanoi Footsteps rows: from its answer in this chat at 09:42\./);
  assert.doesNotMatch(md, /Nothing is saved/, "no button, no button sentence");
  // The link opens that sight's own panel on Footsteps (?open=), with the day: nothing else.
  const link = new URL(/\]\((http[^)]+)\)/.exec(md)[1]);
  assert.deepEqual([...link.searchParams], [["open", "Hỏa Lò Prison"], ["date", "2026-12-11"], ["time", "09:00"]]);
  assert.equal(partnerLink("hanoi_stays", { place: "Lantern Lane House", date: "2026-12-11" }), "http://localhost:8001/?open=Lantern+Lane+House&checkIn=2026-12-11");
  // Signs stay encoded, letters do not: the page reads the same place back.
  const odd = new URL(partnerLink("hanoi_eats", { place: "Bún Chả & Nem (Hàng Mành) 100%", date: "2026-12-11", time: "19:00" }));
  assert.deepEqual([...odd.searchParams], [["open", "Bún Chả & Nem (Hàng Mành) 100%"], ["date", "2026-12-11"], ["time", "19:00"]]);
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
  assert.deepEqual(out.left_off.map((l) => l.reason), ["No answer from Hanoi Stays in this chat yet: ask it first, then ask for the board again.", "not in an answer from Hanoi Footsteps in this chat"]);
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
  assert.equal(out.presentation.components[0].title, "Your trip board · Fri 11 Dec");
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

// ---- stage 6 finish (docs/cruse-trip-board.md 11): a shorter result the model copies in one step ----

/** Two fixed 3-row boards: a food day of this site's own places, and two partner sights + a dinner. */
const PLACES = { pho: "Phở Gia Truyền Bát Đàn, 49 Bát Đàn", "cha ca": "Chả Cá Lã Vọng, Nguyễn Trường Tộ", "bun cha": "Bún Chả Đắc Kim, 1 Hàng Mành" };
const ownThree = (r, date) => {
  const key = Object.keys(PLACES).find((p) => r.place.toLowerCase().includes(p));
  return key ? { ok: true, place: PLACES[key], button: { action: REF, label: "Save to my plan", arguments: { place: key.replace(" ", "-"), date } } } : { ok: false, reason: "no" };
};
const SIGHTS = { ...FOOTSTEPS, text: "Open on Fri 11 Dec: **Hỏa Lò Prison** (1 Hỏa Lò, 08:00–17:00) and the **Temple of Literature**." };
const FOOD_DAY = [row({ time: "08:00", place: "pho", why: "breakfast: phở" }), row({ time: "12:00", place: "bun cha", why: "lunch: bún chả" }), row({ place: "cha ca", why: "dinner: chả cá" })];
const MIXED = [row({ time: "09:00", place: "Hoa Lo Prison", site: "Hanoi Footsteps", why: "history" }), row({ time: "14:00", place: "Temple of Literature", site: "Hanoi Footsteps", why: "old university" }), row({ place: "cha ca", why: "dinner near the lake" })];
/** The same two boards' JSON at b33bb60 (before stage 6 finish), measured with this file's fixtures. */
const BEFORE = { foodDay: 1607, mixed: 1333 };

test("trip board: the result reads ok, shown, left_off, next first, and is much shorter than before", () => {
  const at = new Date("2026-12-10T03:00:00Z");
  const food = TripBoard.build({ rows: FOOD_DAY, site: SITE, own: ownThree, ledger: [SIGHTS], now: at });
  const mixed = TripBoard.build({ rows: MIXED, site: SITE, own: ownThree, ledger: [SIGHTS], now: at });
  assert.deepEqual(Object.keys(food), ["ok", "shown", "next", "version", "components"]);
  assert.equal(food.next, NEXT);
  assert.doesNotMatch(NEXT, /```/, "a fence inside the result would end the block the model writes");
  // Live 26/12 (fixed model): boards copied into a cruse-ui block could not be parsed or lost their buttons.
  assert.match(NEXT, /^Call render_cruse with this result as the presentation, unchanged;/);
  assert.doesNotMatch(NEXT, /cruse-ui/);
  const left = TripBoard.build({ rows: [...FOOD_DAY, row({ place: "Pizza Hut" })], site: SITE, own: ownThree, now: at });
  assert.deepEqual(Object.keys(left), ["ok", "shown", "left_off", "next", "version", "components"]);
  // Shorter: no Source or Site column for a board of this site's own rows, no Day column on one day,
  // short button titles, unencoded letters in partner links. The buttons' refs and arguments stay.
  const sizes = { foodDay: JSON.stringify(food).length, mixed: JSON.stringify(mixed).length };
  assert.ok(sizes.foodDay <= BEFORE.foodDay * 0.75, `food day ${sizes.foodDay} of ${BEFORE.foodDay}`);
  assert.ok(sizes.mixed <= BEFORE.mixed * 0.78, `mixed ${sizes.mixed} of ${BEFORE.mixed}`);
  assert.match(TripBoard.markdownOf(food), /^\| # \| Time \| Place \| Why \|$/m);
  assert.deepEqual(food.components.slice(1).map((c) => c.title), ["Row 1 · Phở Gia Truyền Bát Đàn", "Row 2 · Bún Chả Đắc Kim", "Row 3 · Chả Cá Lã Vọng"]);
  // Two days: the Day column is back and the title has no day.
  const two = TripBoard.build({ rows: [FOOD_DAY[0], row({ day: "2026-12-12", place: "cha ca" })], site: SITE, own: ownThree, now: at });
  assert.equal(two.components[0].title, "Your trip board");
  assert.match(TripBoard.markdownOf(two), /^\| # \| Day \| Time \| Place \| Why \|$/m);
  // Every shape is still a presentation the runtime takes as it is.
  for (const out of [food, mixed, left, two]) {
    assert.deepEqual(normalizePresentation(JSON.parse(JSON.stringify(out)), "x").issues, []);
    assert.equal(TripBoard.markdownOf(out), TripBoard.markdownOf(out.presentation));
  }
});

test("trip board: a partner row with no answer yet says to ask that partner first", () => {
  const out = TripBoard.build({ rows: [row(), row({ place: "Hỏa Lò Prison", site: "Hanoi Footsteps" })], site: SITE, own });
  assert.equal(out.left_off[0].reason, "No answer from Hanoi Footsteps in this chat yet: ask it first, then ask for the board again.");
  assert.doesNotMatch(TripBoard.markdownOf(out.presentation), /rows: from its answer/, "no partner sentence without a partner row");
  assert.match(TripBoard.markdownOf(out.presentation), /Not on the board: Hỏa Lò Prison \(No answer from Hanoi Footsteps/);
});

test("trip board: the time guard refuses a board late in a message that also asked a partner, and keeps nothing", () => {
  const kept = [];
  // A partner answered in this message (after its start at 1,000,000 ms).
  const ledger = { entries: () => [{ ...FOOTSTEPS, at: new Date(1_000_000 + 20_000) }], keep: (p) => kept.push(p) };
  let clock = 0;
  const action = TripBoard.action({ site: SITE, own, ledger, visitorSaid: () => [], startedAt: () => 1_000_000, now: () => clock });
  clock = 1_000_000 + (LATE_AFTER - 1) * 1000;
  assert.equal(action.execute({ rows: [row()] }).ok, true);
  assert.equal(kept.length, 1);
  clock = 1_000_000 + (LATE_AFTER + 1) * 1000;
  const late = action.execute({ rows: [row()] });
  assert.deepEqual(late, { ok: false, reason: LATE });
  assert.match(LATE, /tell them the board comes when they ask for it next/);
  assert.equal(kept.length, 1, "nothing kept");
  // A message that only asks for the board (the partner answered earlier) is never refused.
  const earlier = { entries: () => [{ ...FOOTSTEPS, at: new Date(1_000_000 - 60_000) }], keep: () => {} };
  const followUp = TripBoard.action({ site: SITE, own, ledger: earlier, visitorSaid: () => [], startedAt: () => 1_000_000, now: () => 1_000_000 + 80_000 });
  assert.equal(followUp.execute({ rows: [row()] }).ok, true);
  // No message start known (Node, or no trace): no guard.
  const free = TripBoard.action({ site: SITE, own, ledger, visitorSaid: () => [], startedAt: () => null, now: () => 9e15 });
  assert.equal(free.execute({ rows: [row()] }).ok, true);
});

test("trip board: a row is one line (lever F); an empty or null part is left out, never refused by the schema", () => {
  assert.deepEqual(rowOf("Sat 12 Dec | 19:00 | Chả Cá Lã Vọng | Hanoi Eats | dinner | 2 guests | "), { day: "Sat 12 Dec", time: "19:00", place: "Chả Cá Lã Vọng", site: "Hanoi Eats", why: "dinner", people: 2 });
  assert.deepEqual(rowOf("Fri 11 Dec | 14:00 | Lantern Lane House | Hanoi Stays | room | null | 13 Dec"), { day: "Fri 11 Dec", time: "14:00", place: "Lantern Lane House", site: "Hanoi Stays", why: "room", until: "13 Dec" });
  // The request's own form ("day; time; …") works too, and an object passes as it is.
  assert.deepEqual(rowOf("thứ 6; tối; Chả Cá Lã Vọng; Hanoi Eats; ăn tối"), { day: "thứ 6", time: "tối", place: "Chả Cá Lã Vọng", site: "Hanoi Eats", why: "ăn tối" });
  assert.deepEqual(rowOf({ day: "x" }), { day: "x" });
  assert.equal(ROWS_SCHEMA.items.type, "string");
  const out = TripBoard.build({ rows: ["2026-12-11 | 19:00 | Chả Cá Lã Vọng | Hanoi Eats | near your stay | - | -", "2026-12-11 | 19:00 | Chả Cá | Hanoi Eats | "], site: SITE, own });
  assert.equal(out.shown, 1);
  assert.match(out.left_off[0].reason, /missing why/);
});

test("trip board: no time is all day, no site is this site, a place's name as the site is this site's place; a member still needs its answer", () => {
  // Live run 7 (25/12): S6, E4 and F3 lost whole boards to these slips.
  const out = TripBoard.build({ rows: [
    "2026-12-11 | | Chả Cá Lã Vọng | | dinner",
    "2026-12-11 | lunch | Chả Cá Lã Vọng | Chả Cá Lã Vọng | lunch",
    "2026-12-11 | breakfast | Hỏa Lò Prison | Hanoi Footsteps | history",
    "2026-12-11 | dinner | Pizza Hut | Pizza Hut | x",
  ], site: SITE, own });
  assert.equal(out.shown, 2);
  const md = TripBoard.markdownOf(out);
  assert.match(md, /\| 1 \| all day \| Chả Cá Lã Vọng, Nguyễn Trường Tộ \|/);
  assert.match(md, /\| 2 \| noon \| Chả Cá Lã Vọng, Nguyễn Trường Tộ \|/);
  assert.deepEqual(out.left_off.map((l) => l.reason), [
    "No answer from Hanoi Footsteps in this chat yet: ask it first, then ask for the board again.",
    "No answer from Pizza Hut in this chat yet: ask it first, then ask for the board again.",
  ]);
  assert.deepEqual(timeOf("dinner"), { text: "evening", at: "19:00" });
  assert.deepEqual(timeOf("lunch"), { text: "noon", at: "12:00" });
});
