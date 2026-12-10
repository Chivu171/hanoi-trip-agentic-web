import { test } from "node:test";
import assert from "node:assert/strict";
import { pinClock, dataset, ledger, GUEST } from "./helpers.mjs";
import { Calendar } from "../sites/stays/js/shared/core/calendar.js";
import { Repository } from "../sites/stays/js/shared/core/repository.js";
import { RequestLedger, STATUS } from "../sites/stays/js/shared/core/request-ledger.js";
import { RoomAvailability } from "../sites/stays/js/domain/room-availability.js";
import { StayPricing } from "../sites/stays/js/domain/stay-pricing.js";
import { StayService } from "../sites/stays/js/services/stay-service.js";

await pinClock([Calendar]);

function makeService() {
  const listings = new Repository(dataset("sites/stays/data/homestays.json").items);
  const requests = ledger("HS", RequestLedger);
  const availability = new RoomAvailability(listings, () => requests.holding().map((r) => r.item));
  return { service: new StayService({ listings, availability, ledger: requests }), requests };
}
// Fri 11 → Sun 13 Dec: two weekend nights.
const WEEKEND = { checkIn: "2026-12-11", checkOut: "2026-12-13", guests: 2 };

test("search finds listings with a free room, cheapest first when sorted by price", () => {
  const { service } = makeService();
  const result = service.search({ ...WEEKEND, sort: "price" });
  assert.ok(result.ok);
  assert.equal(result.nights, 2);
  assert.ok(result.items.length >= 8);
  const prices = result.items.map((i) => i.price);
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
});

test("search respects area, amenities and budget", () => {
  const { service } = makeService();
  const west = service.search({ ...WEEKEND, area: "West Lake" }).items;
  assert.ok(west.length > 0 && west.every((i) => i.listing.area === "West Lake"));
  const lake = service.search({ ...WEEKEND, amenities: ["lake-view", "lift"] }).items;
  assert.deepEqual(lake.map((i) => i.id), ["lakeview-tube-house"]);
  const cheap = service.search({ ...WEEKEND, maxNightly: 500000 }).items;
  assert.ok(cheap.every((i) => i.listing.rooms.some((r) => r.nightlyRate <= 500000)));
});

test("search refuses bad dates and only shows rooms that fit", () => {
  const { service } = makeService();
  assert.ok(service.search({ checkIn: "2026-12-01", checkOut: "2026-12-03", guests: 2 }).errors.checkIn);
  assert.ok(service.search({ checkIn: "2026-12-12", checkOut: "2026-12-12", guests: 2 }).errors.checkOut);
  const four = service.search({ ...WEEKEND, guests: 4 }).items;
  assert.ok(four.every((i) => i.listing.rooms.some((r) => r.maxGuests >= 4)));
});

test("weekend nights use the weekend rate", () => {
  const room = { nightlyRate: 500000, weekendRate: 600000 };
  const quote = StayPricing.quote(room, { checkIn: "2026-12-10", checkOut: "2026-12-13" });
  assert.equal(quote.nights, 3);
  assert.equal(quote.total, 500000 + 600000 * 2);
});

test("rooms other guests hold are not offered", () => {
  const { service } = makeService();
  // Lantern Lane's balcony is taken from tomorrow for 2 nights.
  const quote = service.quote({ listingId: "lantern-lane", roomId: "balcony", ...WEEKEND });
  assert.equal(quote.ok, false);
  assert.match(quote.errors.roomId, /taken/);
});

test("a request holds the room, and cancelling frees it", () => {
  const { service } = makeService();
  const stay = { listingId: "silk-street-loft", roomId: "studio", ...WEEKEND };
  const sent = service.request(stay, GUEST);
  assert.ok(sent.ok);
  assert.match(sent.request.code, /^HS-[A-Z2-9]{4}$/);
  assert.equal(sent.request.status, STATUS.PENDING);
  assert.equal(sent.request.item.total, 950000 * 2);
  assert.equal(service.quote(stay).ok, false, "the same room can't be requested twice");
  assert.ok(service.cancel(sent.request.code, "clarke").ok);
  assert.ok(service.quote(stay).ok, "free again after cancelling");
  assert.equal(service.cancel(sent.request.code, "Clarke").ok, false, "can't cancel twice");
});

test("requests need valid contact details and keep only those details", () => {
  const { service } = makeService();
  const stay = { listingId: "frangipani-villa", roomId: "garden", ...WEEKEND };
  const bad = service.request(stay, { ...GUEST, email: "nope", firstName: "" });
  assert.deepEqual(Object.keys(bad.errors).sort(), ["email", "firstName"]);
  const good = service.request(stay, { ...GUEST, roomId: "garden", extra: "x" });
  assert.deepEqual(Object.keys(good.request.contact).sort(), ["email", "firstName", "lastName", "message", "phone"]);
});

test("look up needs the right last name", () => {
  const { service } = makeService();
  const { request } = service.request({ listingId: "frangipani-villa", roomId: "family", ...WEEKEND }, GUEST);
  assert.ok(service.lookUp(request.code.toLowerCase(), " CLARKE ").ok);
  assert.equal(service.lookUp(request.code, "Smith").ok, false);
});
