import { test } from "node:test";
import assert from "node:assert/strict";
import { pinClock, dataset, ledger, GUEST } from "./helpers.mjs";
import { Calendar } from "../sites/tours/js/shared/core/calendar.js";
import { Repository } from "../sites/tours/js/shared/core/repository.js";
import { RequestLedger } from "../sites/tours/js/shared/core/request-ledger.js";
import { SeatInventory } from "../sites/tours/js/domain/seat-inventory.js";
import { PlaceService } from "../sites/tours/js/services/place-service.js";
import { TourService } from "../sites/tours/js/services/tour-service.js";

await pinClock([Calendar]);

function makeServices() {
  const places = new Repository(dataset("sites/tours/data/places.json").items);
  const tours = new Repository(dataset("sites/tours/data/tours.json").items);
  const requests = ledger("HF", RequestLedger);
  const seats = new SeatInventory(() => requests.holding().map((r) => r.item));
  return { places: new PlaceService({ places, tours }), tours: new TourService({ tours, places, seats, ledger: requests }) };
}

test("every tour visits places that exist", () => {
  const places = new Set(dataset("sites/tours/data/places.json").items.map((p) => p.id));
  for (const tour of dataset("sites/tours/data/tours.json").items) {
    for (const id of tour.placeIds) assert.ok(places.has(id), `${tour.id} visits unknown place ${id}`);
  }
});

test("places filter by category, opening day and price", () => {
  const { places } = makeServices();
  const monday = places.search({ openOn: "2026-12-14" }).items.map((i) => i.id);
  assert.ok(!monday.includes("ho-chi-minh-mausoleum"), "mausoleum closed Mondays");
  // The citadel's own website (read 21/12/2026): open every day, Mondays too.
  assert.ok(monday.includes("imperial-citadel"), "citadel open Mondays");
  assert.ok(monday.includes("temple-of-literature"));
  const free = places.search({ freeOnly: true }).items;
  assert.ok(free.length > 0 && free.every((i) => i.place.ticket === 0));
  const temples = places.search({ category: "Temples & pagodas" }).items;
  assert.ok(temples.every((i) => i.place.category === "Temples & pagodas"));
});

test("a place lists the tours that visit it", () => {
  const { places } = makeServices();
  const { tours } = places.place("hoan-kiem-lake");
  assert.ok(tours.some((t) => t.id === "dawn-lake-walk"));
});

test("tour search shows tours with room in the dates, soonest first", () => {
  const { tours } = makeServices();
  const result = tours.search({ from: "2026-12-11", until: "2026-12-17", people: 2 });
  assert.ok(result.ok && result.items.length >= 6);
  const nexts = result.items.map((i) => i.next.date + i.tour.start);
  assert.deepEqual(nexts, [...nexts].sort());
  assert.ok(tours.search({ from: "2026-12-11", until: "2026-12-30", people: 2 }).errors.until, "range over 14 days refused");
});

test("today's departures that already left are not offered", () => {
  const { tours } = makeServices();
  // 09:30 on Thursday: the 05:45 dawn walk has left, the 18:00 food night hasn't.
  assert.match(tours.quote({ tourId: "dawn-lake-walk", date: "2026-12-10", people: 1 }).errors.date, /already left/);
  assert.ok(tours.quote({ tourId: "street-food-night", date: "2026-12-10", people: 1 }).ok);
});

test("seats: Saturday's food night has 4 left, the Sunday ride is full", () => {
  const { tours } = makeServices();
  assert.equal(tours.quote({ tourId: "street-food-night", date: "2026-12-12", people: 4 }).seatsLeft, 4);
  assert.match(tours.quote({ tourId: "street-food-night", date: "2026-12-12", people: 5 }).errors.people, /Only 4/);
  assert.match(tours.quote({ tourId: "long-bien-sunset", date: "2026-12-13", people: 1 }).errors.people, /full/);
  assert.match(tours.quote({ tourId: "street-food-night", date: "2026-12-14", people: 1 }).errors.date, /Thu, Fri, Sat/);
});

test("a request holds seats until cancelled", () => {
  const { tours } = makeServices();
  const sent = tours.request({ tourId: "street-food-night", date: "2026-12-12", people: 3, diet: "Vegetarian" }, GUEST);
  assert.ok(sent.ok);
  assert.match(sent.request.code, /^HF-/);
  assert.equal(sent.request.item.total, 790000 * 3);
  assert.equal(tours.quote({ tourId: "street-food-night", date: "2026-12-12", people: 1 }).seatsLeft, 1);
  assert.ok(tours.cancel(sent.request.code, "Clarke").ok);
  assert.equal(tours.quote({ tourId: "street-food-night", date: "2026-12-12", people: 1 }).seatsLeft, 4);
});

test("diet must be one the tour offers", () => {
  const { tours } = makeServices();
  assert.ok(tours.quote({ tourId: "dawn-lake-walk", date: "2026-12-12", people: 1, diet: "Vegetarian" }).errors.diet);
});

test("every sight photo is free to reuse, credited, and on disk", async () => {
  const fs = await import("node:fs");
  const photos = dataset("sites/tours/data/photos.json");
  const placeIds = new Set(dataset("sites/tours/data/places.json").items.map((p) => p.id));
  assert.equal(photos.source.name, "Wikimedia Commons");
  for (const photo of photos.items) {
    assert.ok(placeIds.has(photo.id), `${photo.id} is a place`);
    assert.match(photo.license, /^(CC0|CC BY(-SA)?( \d\.\d)?|Public domain)$/i, photo.id);
    assert.ok(photo.artist && photo.page.startsWith("https://commons.wikimedia.org/"), `${photo.id} has a credit`);
    assert.ok(fs.existsSync(new URL(`../sites/tours/${photo.src}`, import.meta.url)), `${photo.src} exists`);
  }
});

test("a place open all day says so, not 00:00–00:00", async () => {
  const { Repository } = await import("../sites/tours/js/shared/core/repository.js");
  const { PlaceService } = await import("../sites/tours/js/services/place-service.js");
  const { dataset } = await import("./helpers.mjs");
  const service = new PlaceService({ places: new Repository(dataset("sites/tours/data/places.json").items) });
  const lake = service.search({}).items.find((i) => i.place.id === "hoan-kiem-lake");
  assert.equal(lake.hoursText, "Open 24 hours");
});
