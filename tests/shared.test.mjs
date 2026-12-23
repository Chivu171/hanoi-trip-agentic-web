import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { MemoryStorage } from "../shared/js/core/storage.js";
import { RequestLedger, STATUS } from "../shared/js/core/request-ledger.js";
import { HostSimulator } from "../shared/js/core/host-simulator.js";
import { OpeningHours } from "../shared/js/core/opening-hours.js";
import { Geo } from "../shared/js/core/geo.js";
import { Money } from "../shared/js/core/money.js";

const root = fileURLToPath(new URL("..", import.meta.url));

function files(dir) {
  return readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? files(join(dir, name)) : [join(dir, name)]));
}

test("every site's copy of shared/ matches (run scripts/sync-shared.sh)", () => {
  const sources = files(join(root, "shared/js"));
  for (const site of ["hub", "stays", "tours", "eats", "events"]) {
    for (const source of sources) {
      const copy = join(root, "sites", site, "js/shared", relative(join(root, "shared/js"), source));
      assert.equal(readFileSync(copy, "utf8"), readFileSync(source, "utf8"), `${copy} is out of date`);
    }
    assert.equal(readFileSync(join(root, "sites", site, "css/base.css"), "utf8"), readFileSync(join(root, "shared/css/base.css"), "utf8"));
  }
});

test("the ledger survives a reload through its storage", () => {
  const storage = new MemoryStorage();
  const first = new RequestLedger({ storage, prefix: "XX" });
  const record = first.add({ item: { a: 1 }, contact: { lastName: "Clarke" } });
  const second = new RequestLedger({ storage, prefix: "XX" });
  assert.equal(second.find(record.code, "clarke").item.a, 1);
});

test("the host simulator confirms pending requests, once", () => {
  const storage = new MemoryStorage();
  const ledger = new RequestLedger({ storage, prefix: "XX" });
  const jobs = [];
  new HostSimulator(ledger, { schedule: (fn) => jobs.push(fn) }).start();
  const record = ledger.add({ item: {}, contact: { lastName: "A" } });
  assert.equal(jobs.length, 1);
  jobs.forEach((job) => job());
  assert.equal(ledger.byCode(record.code).status, STATUS.CONFIRMED);
  assert.equal(jobs.length, 1, "no second answer for the same request");
});

test("a cancelled request is not confirmed later", () => {
  const ledger = new RequestLedger({ storage: new MemoryStorage(), prefix: "XX" });
  const jobs = [];
  new HostSimulator(ledger, { schedule: (fn) => jobs.push(fn) }).start();
  const record = ledger.add({ item: {}, contact: { lastName: "A" } });
  ledger.setStatus(record.code, STATUS.CANCELLED);
  jobs.forEach((job) => job());
  assert.equal(ledger.byCode(record.code).status, STATUS.CANCELLED);
});

test("opening hours: weekday overrides, closed days, after midnight", () => {
  const hours = { default: [["17:00", "25:00"]], byWeekday: { 1: [] } };
  assert.equal(OpeningHours.isOpenOn(hours, "2026-12-14"), false); // Monday
  assert.equal(OpeningHours.isOpenAt(hours, "2026-12-12", "23:30"), true);
  assert.equal(OpeningHours.describeDay(hours, "2026-12-12"), "17:00–01:00");
  assert.equal(OpeningHours.week(hours)[0].day, "Mon");
});

test("geo and money helpers", () => {
  assert.equal(Geo.walkMinutes(Geo.LAKE, Geo.LAKE), 1);
  assert.match(Geo.fromLake({ lat: 21.0341, lng: 105.8529 }), /min walk/);
  assert.match(Geo.fromLake({ lat: 21.0653, lng: 105.8269 }), /km from/);
  assert.equal(Money.compact(650000), "650k");
  assert.equal(Money.compact(1100000), "1.1M");
  assert.equal(Money.compact(2000000), "2M");
});

test("a window past midnight counts as open early the next morning", () => {
  const hours = { default: [["16:00", "25:00"]] };
  assert.equal(OpeningHours.isOpenAt(hours, "2026-12-13", "00:30"), true);
  assert.equal(OpeningHours.isOpenAt(hours, "2026-12-13", "01:30"), false);
});

test("opening hours in the data pipeline's shape: day keys, ends past midnight, unknown", () => {
  const closed = [];
  const late = { mon: closed, tue: [["17:00", "02:00"]], wed: [["17:00", "02:00"]], thu: [["17:00", "24:00"]], fri: [["17:00", "02:00"]], sat: [["17:00", "02:00"]], sun: [["00:00", "24:00"]] };
  // 2026-12-14 is a Monday, 2026-12-15 a Tuesday.
  assert.equal(OpeningHours.isOpenOn(late, "2026-12-14"), false);
  assert.equal(OpeningHours.isOpenAt(late, "2026-12-15", "23:30"), true);
  assert.equal(OpeningHours.isOpenAt(late, "2026-12-16", "01:30"), true, "Tuesday's window runs into Wednesday");
  assert.equal(OpeningHours.isOpenAt(late, "2026-12-16", "02:00"), false);
  assert.equal(OpeningHours.isOpenAt(late, "2026-12-18", "00:30"), false, "Thursday ends at midnight");
  assert.equal(OpeningHours.isOpenAt(late, "2026-12-13", "03:00"), true, "Sunday is open all day");
  assert.equal(OpeningHours.isOpenAt(late, "2026-12-14", "00:30"), false, "…to midnight, and Monday is closed");
  assert.equal(OpeningHours.describeDay(late, "2026-12-15"), "17:00–02:00");
  assert.equal(OpeningHours.describeDay(late, "2026-12-15", { nextDay: true }), "17:00–02:00 (next day)");
  assert.equal(OpeningHours.describeDay(late, "2026-12-17", { nextDay: true }), "17:00–00:00");
  assert.equal(OpeningHours.describeDay(late, "2026-12-13", { nextDay: true }), "Open 24 hours");
  assert.equal(OpeningHours.describeDay({ default: [["16:00", "25:00"]] }, "2026-12-13", { nextDay: true }), "16:00–01:00 (next day)");
  assert.equal(OpeningHours.known(null), false);
  assert.equal(OpeningHours.isOpenAt(null, "2026-12-15", "12:00"), false);
  assert.deepEqual(OpeningHours.week(null).map((d) => d.text), Array(7).fill("Closed"));
});

test("browse: pages of results, a Show more button, pins for what the list shows", async () => {
  const { BrowseController } = await import("../shared/js/ui/browse-controller.js");
  const items = Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, location: { lat: 21, lng: 105.8 } }));
  const shown = [];
  let pins = [];
  const results = { onHover() {}, render: (list) => shown.splice(0, Infinity, ...list), append: (list) => shown.push(...list) };
  const map = { onSelect() {}, setPins: (list) => { pins = list; }, fit() {} };
  const counter = { textContent: "" };
  const browse = new BrowseController({ results, map, counter, pageSize: 3, search: () => items, toPin: (item) => item.id, open() {}, describeCount: (n) => `${n} places` });
  browse.update({});
  assert.deepEqual(shown.map((i) => i.id), ["p0", "p1", "p2"]);
  assert.deepEqual(pins, ["p0", "p1", "p2"]);
  assert.equal(counter.textContent, "7 places · showing the first 3");
  browse.showMore();
  browse.showMore();
  assert.equal(shown.length, 7);
  assert.equal(pins.length, 7);
  assert.equal(counter.textContent, "7 places");
  browse.update({});
  assert.equal(shown.length, 3, "a new search starts again from the first page");
});

test("dev server: a URL never reaches a file outside the site's folder", async () => {
  const { fileFor } = await import("../scripts/serve.mjs");
  const dir = "/srv/site";
  assert.equal(fileFor(dir, "/img/pho.jpg?v=2"), "/srv/site/img/pho.jpg");
  assert.equal(fileFor(dir, "/"), "/srv/site");
  assert.equal(fileFor(dir, "/../secret.txt"), "/srv/site/secret.txt", "a leading .. stays at the top");
  assert.equal(fileFor(dir, "/img/%2e%2e/%2e%2e/%2e%2e/etc/passwd"), "/srv/site/etc/passwd");
  assert.equal(fileFor(dir, "/Ph%E1%BB%9F.jpg"), "/srv/site/Phở.jpg");
});

test("near me: the browser's position, its refusals in plain words, and Hà Nội only", async () => {
  const { locate, inHanoi } = await import("../shared/js/ui/locator.js");
  const answer = (outcome) => ({ getCurrentPosition: (ok, fail) => (outcome.coords ? ok(outcome) : fail(outcome)) });
  assert.deepEqual(await locate({ geolocation: answer({ coords: { latitude: 21.03, longitude: 105.85, accuracy: 35.4 } }) }), { lat: 21.03, lng: 105.85, accuracy: 35 });
  await assert.rejects(locate({ geolocation: answer({ code: 1 }) }), /blocked for this site/);
  await assert.rejects(locate({ geolocation: answer({ code: 3 }) }), /took too long/);
  await assert.rejects(locate({ geolocation: null }), /can't share your location/);
  assert.equal(inHanoi({ lat: 21.0045, lng: 105.8412 }), true, "Hai Bà Trưng");
  assert.equal(inHanoi({ lat: 10.7769, lng: 106.7009 }), false, "Hồ Chí Minh City");
});

test("near me button: on, off, and refused, with a note each time", async () => {
  const { NearMe } = await import("../shared/js/ui/near-me.js");
  const button = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(_, fn) { this.click = fn; } };
  const note = { textContent: "" };
  const seen = [];
  let answer = { lat: 21.0308, lng: 105.8466, accuracy: 20 };
  const near = new NearMe(button, { note, locate: async () => { if (answer instanceof Error) throw answer; return answer; }, onChange: (p) => seen.push(p) });
  await near.toggle();
  assert.deepEqual(near.point, answer);
  assert.equal(button.attrs["aria-pressed"], "true");
  assert.match(note.textContent, /Found you/);
  await near.toggle();
  assert.equal(near.point, null, "pressing again turns it off");
  assert.equal(button.attrs["aria-pressed"], "false");
  answer = { lat: 10.78, lng: 106.7, accuracy: 20 };
  await near.toggle();
  assert.equal(near.point, null);
  assert.match(note.textContent, /outside Hà Nội/);
  answer = new Error("Location is blocked for this site.");
  await near.toggle();
  assert.match(note.textContent, /blocked/);
  assert.deepEqual(seen.map(Boolean), [true, false], "only real changes are reported");
});

test("geo: how far from the visitor, nearest first", () => {
  const me = { lat: 21.0308, lng: 105.8466 };
  assert.match(Geo.howFar({ lat: 21.0318, lng: 105.8476 }, me), /^\d+ min walk from you$/);
  assert.match(Geo.howFar({ lat: 21.0653, lng: 105.8269 }, me), /^\d\.\d km from you$/);
  const items = [{ id: "far", location: { lat: 21.06, lng: 105.82 } }, { id: "near", location: { lat: 21.031, lng: 105.847 } }];
  assert.deepEqual(Geo.byDistance(items, me).map((i) => i.id), ["near", "far"]);
  assert.equal(items[0].id, "far", "the list given is not changed");
});

test("calendar: today and now are Hà Nội's, wherever the visitor's computer is", async () => {
  const { Calendar } = await import("../shared/js/core/calendar.js");
  // 18:30 UTC on 19 Dec is 01:30 on 20 Dec in Hà Nội (UTC+7)
  assert.deepEqual(Calendar.inHanoi(new Date("2026-12-19T18:30:00Z")), { date: "2026-12-20", time: "01:30" });
  assert.deepEqual(Calendar.inHanoi(new Date("2026-12-19T16:59:00Z")), { date: "2026-12-19", time: "23:59" });
  assert.deepEqual(Calendar.inHanoi(new Date("2026-12-19T17:00:00Z")), { date: "2026-12-20", time: "00:00" });
});

test("day words: parts of the day and spans of days (Footsteps live run, 22/12)", async () => {
  const { dayOf, spanOf } = await import("../shared/js/core/day-words.js");
  const { Calendar } = await import("../shared/js/core/calendar.js");
  Calendar.fixedToday = "2026-12-10"; // a Thursday
  for (const [said, day] of [["sáng mai", "2026-12-11"], ["tối nay", "2026-12-10"], ["tomorrow morning", "2026-12-11"], ["chiều mai", "2026-12-11"]]) assert.equal(dayOf(said), day, said);
  // X1 step 2 run 1: the Footsteps guide wrote "Tue 22 Dec" to Hanoi Eats, which refused it.
  for (const said of ["Fri 25 Dec", "Fri, 25 Dec 2026", "Friday 25 December", "Tue 22 Dec"]) assert.equal(dayOf(said), said.startsWith("Tue") ? "2026-12-22" : "2026-12-25", said);
  assert.deepEqual(spanOf("this week"), { from: "2026-12-10", until: "2026-12-13" });
  assert.deepEqual(spanOf("tuần này"), { from: "2026-12-10", until: "2026-12-13" });
  assert.deepEqual(spanOf("cuối tuần này"), { from: "2026-12-12", until: "2026-12-13" });
  assert.deepEqual(spanOf("next week"), { from: "2026-12-14", until: "2026-12-20" });
  assert.equal(spanOf("friday"), null);
});
