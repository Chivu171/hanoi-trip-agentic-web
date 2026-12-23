// Hanoi Events' data (scripts/data/events.mjs): the hand-typed seed, the weekly rules expanded to
// dated records, venue points from Wikidata, and the rules every record keeps. No network: the
// Wikidata answer is a fixture.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildEvents, expandWeekly, check, STATUSES } from "../scripts/data/events.mjs";
import * as wikidata from "../scripts/data/sources/wikidata.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const SEED = JSON.parse(read("scripts/data/events/seed.json"));
const PLACES = wikidata.parse(read("tests/fixtures/wikidata-events.json"));
const BUILT = buildEvents(SEED, { places: PLACES });
const PUBLISHED = JSON.parse(read("sites/events/data/events.json"));
const weekday = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const byId = (id) => BUILT.items.find((e) => e.id === id);

test("events data: the published file is what the seed builds (npm run data:events was run)", () => {
  assert.deepEqual(PUBLISHED.items, BUILT.items);
  assert.deepEqual(PUBLISHED.range, { from: "2026-12-24", to: "2027-02-21" });
  assert.deepEqual(check(BUILT), []);
});

test("events data: the walking street is every Friday 19:00 to Sunday 24:00 in range, and nothing else", () => {
  const rule = SEED.weekly.find((r) => r.id === "walking-street");
  const weekends = expandWeekly(rule, SEED.range);
  assert.equal(weekends[0].start, "2026-12-25", "the first Friday of the stay");
  assert.equal(weekends.at(-1).start, "2027-02-19");
  assert.equal(weekends.length, 9);
  for (const w of weekends) {
    assert.equal(weekday(w.start), 5);
    assert.equal(weekday(w.end), 0);
    assert.equal(w.time, "19:00–24:00");
  }
  // The night market's hours differ between sources: the range is kept, no time is made up.
  const market = BUILT.items.filter((e) => e.kind === "market");
  assert.equal(market.length, 9);
  assert.ok(market.every((m) => m.time === null && /18:00 or 19:00 and ends at 23:00 or 24:00/.test(m.timeNote)));
});

test("events data: every record has a source with its link and the day it was seen, and dates in range", () => {
  for (const e of BUILT.items) {
    assert.ok(e.sources.length > 0, e.id);
    for (const s of e.sources) {
      assert.match(s.url, /^https:\/\//, e.id);
      assert.match(s.seen, /^\d{4}-\d{2}-\d{2}$/, e.id);
    }
    assert.ok(e.start >= "2026-12-24" && e.end <= "2027-02-21", e.id);
    assert.ok(STATUSES.includes(e.status), e.id);
  }
});

test("events data: Tết is 6 Feb 2027, the break 4–10 Feb; New Year's Day; Christmas Day works", () => {
  const tet = byId("tet-2027");
  assert.deepEqual([tet.start, tet.end, tet.kind, tet.status], ["2027-02-04", "2027-02-10", "holiday", "confirmed"]);
  assert.match(tet.summary, /Saturday 6 February 2027/);
  assert.ok(tet.sources.some((s) => /10065_vpcp-kgvx/.test(s.url)), "the government letter");
  assert.deepEqual([byId("giao-thua-tet-2027").start, byId("ong-cong-ong-tao-2027").start, byId("ram-thang-gieng-2027").start], ["2027-02-05", "2027-01-30", "2027-02-20"]);
  assert.deepEqual([byId("new-year-day-2027").start, byId("new-year-day-2027").end], ["2027-01-01", "2027-01-03"]);
  assert.equal(byId("christmas-day-working-day").kind, "day-note");
});

test("events data: what nobody announced stays empty; planned records say planned", () => {
  const mass = byId("christmas-eve-cathedral");
  assert.equal(mass.time, null);
  assert.match(mass.timeNote, /Mass times were not announced \(seen 24\/12\/2026\)/);
  const countdown = byId("new-year-countdown-2027");
  assert.equal(countdown.status, "planned");
  assert.match(countdown.timeNote, /were not announced/);
  assert.match(byId("giao-thua-tet-2027").timeNote, /Fireworks for Tết 2027 were not announced/);
});

test("events data: venue points come from Wikidata when it has them, else the seed says where", () => {
  const cathedral = BUILT.venues.find((v) => v.id === "st-josephs-cathedral");
  assert.deepEqual(cathedral.location, { lat: 21.0286, lng: 105.849 });
  assert.equal(cathedral.locationSource, "Wikidata Q1923783 (CC0)");
  const square = BUILT.venues.find((v) => v.id === "dong-kinh-nghia-thuc-square");
  assert.match(square.locationSource, /placed by hand/);
  // No Wikidata answer at all: the venues with a Q id have no point, and none is invented.
  const offline = buildEvents(SEED, { places: new Map() });
  assert.equal(offline.venues.find((v) => v.id === "st-josephs-cathedral").location, null);
});

test("events data: a record without a source, or out of range, is refused", () => {
  const bad = { range: SEED.range, items: [{ ...BUILT.items[0], id: "x", sources: [] }, { ...BUILT.items[0], id: "y", start: "2027-03-01", end: "2027-03-01" }] };
  const wrong = check(bad).join("\n");
  assert.match(wrong, /x: every source needs/);
  assert.match(wrong, /y: dates 2027-03-01–2027-03-01 outside/);
});
