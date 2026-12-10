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
  for (const site of ["stays", "tours", "eats"]) {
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
