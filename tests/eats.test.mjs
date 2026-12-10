import { test } from "node:test";
import assert from "node:assert/strict";
import { pinClock, dataset, ledger, GUEST } from "./helpers.mjs";
import { Calendar } from "../sites/eats/js/shared/core/calendar.js";
import { Repository } from "../sites/eats/js/shared/core/repository.js";
import { RequestLedger } from "../sites/eats/js/shared/core/request-ledger.js";
import { TableAvailability } from "../sites/eats/js/domain/table-availability.js";
import { EatsService } from "../sites/eats/js/services/eats-service.js";

await pinClock([Calendar]);

function makeService() {
  const eateries = new Repository(dataset("sites/eats/data/eateries.json").items);
  const requests = ledger("HE", RequestLedger);
  const tables = new TableAvailability(() => requests.holding().map((r) => r.item));
  return new EatsService({ eateries, tables, ledger: requests });
}

test("the hero's numbers match the data", () => {
  const items = dataset("sites/eats/data/eateries.json").items;
  assert.equal(items.length, 15);
  assert.equal(items.filter((e) => e.vegetarianFriendly).length, 10);
  assert.equal(Math.min(...items.map((e) => e.avgSpend)), 30000);
  assert.equal(Math.max(...items.map((e) => e.avgSpend)), 650000);
});

test("filters: cuisine, price, vegetarian, open now, reservable", () => {
  const service = makeService();
  assert.ok(service.search({ cuisine: "Phở" }).items.every((i) => i.eatery.cuisine === "Phở"));
  assert.ok(service.search({ priceLevels: [3] }).items.every((i) => i.eatery.priceLevel === 3));
  assert.ok(service.search({ vegetarian: true }).items.every((i) => i.eatery.vegetarianFriendly));
  // 09:30 Thursday: breakfast phở is open, the lunch-only bún chả stall is not.
  const open = service.search({ openNow: true }).items.map((i) => i.id);
  assert.ok(open.includes("pho-ong-bay") && !open.includes("bun-cha-ngo-nho"));
  assert.ok(service.search({ reservable: true }).items.every((i) => i.eatery.reservations));
});

test("sorting by distance from a point", () => {
  const service = makeService();
  const near = { lat: 21.0275, lng: 105.8355 }; // Temple of Literature
  const items = service.search({ sort: "near", near }).items;
  assert.equal(items[0].id, "com-nha-van-mieu");
  const walks = items.map((i) => i.walk);
  assert.deepEqual(walks, [...walks].sort((a, b) => a - b));
});

test("walk-in places refuse reservations; closed days are refused", () => {
  const service = makeService();
  assert.match(service.availableTimes({ eateryId: "pho-ong-bay", date: "2026-12-12", people: 2 }).errors.eateryId, /walk in/);
  assert.match(service.availableTimes({ eateryId: "bep-nha-lan", date: "2026-12-14", people: 2 }).errors.date, /closed on Mon/);
});

test("Saturday dinner rush is full at Bếp Nhà Lan, earlier times are offered", () => {
  const service = makeService();
  const { times } = service.availableTimes({ eateryId: "bep-nha-lan", date: "2026-12-12", people: 4 });
  for (const t of times.filter((x) => x.time >= "19:00" && x.time <= "20:00")) assert.equal(t.free, false, t.time);
  assert.ok(times.some((t) => t.free && t.time < "19:00"));
  assert.equal(times.at(-1).time, "21:00", "last seating an hour before closing");
});

test("same-day times need an hour's notice", () => {
  const service = makeService();
  const { times } = service.availableTimes({ eateryId: "chay-tam-an", date: "2026-12-10", people: 2 });
  assert.ok(times[0].time >= "10:30");
});

test("a table request holds the table and can be cancelled", () => {
  const service = makeService();
  const { times } = service.availableTimes({ eateryId: "maison-trang-tien", date: "2026-12-11", people: 6 });
  const slot = times.find((t) => t.free);
  const sent = service.request({ eateryId: "maison-trang-tien", date: "2026-12-11", time: slot.time, people: 6 }, GUEST);
  assert.ok(sent.ok);
  assert.match(sent.request.code, /^HE-/);
  const after = service.availableTimes({ eateryId: "maison-trang-tien", date: "2026-12-11", people: 6 }).times.find((t) => t.time === slot.time);
  assert.equal(after.free, false, "the only 6-seat table is now held");
  assert.ok(service.cancel(sent.request.code, "Clarke").ok);
  assert.equal(service.request({ eateryId: "maison-trang-tien", date: "2026-12-11", time: "03:00", people: 2 }, GUEST).errors.time, "Choose one of the times shown.");
});
