import { test } from "node:test";
import assert from "node:assert/strict";
import { pinClock, dataset } from "./helpers.mjs";
import { Calendar } from "../sites/eats/js/shared/core/calendar.js";
import { Repository } from "../sites/eats/js/shared/core/repository.js";
import { MemoryStorage } from "../sites/eats/js/shared/core/storage.js";
import { TripPlan } from "../sites/eats/js/domain/trip-plan.js";
import { EateryFilter, fold } from "../sites/eats/js/domain/eatery-filter.js";
import { EateryLinks } from "../sites/eats/js/domain/eatery-links.js";
import { EatsService } from "../sites/eats/js/services/eats-service.js";

await pinClock([Calendar]); // Thursday 10 Dec 2026, 09:30

const REAL = dataset("sites/eats/data/eateries.json");
const DAILY = (...windows) => Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, windows]));

/** A place in the pipeline's shape; anything not given is null, as in the real file. */
function place(id, fields) {
  return {
    id, name: id, nameEn: null, kind: "Restaurant", cuisine: "Vietnamese", cuisineTags: [], area: "Old Quarter", district: "Hoàn Kiếm",
    address: null, nearStreet: null, location: { lat: 21.0287, lng: 105.8524 }, hours: null, hoursText: null, priceLevel: null, priceText: null,
    summary: null, phone: null, website: null, vegetarian: null,
    sources: [{ name: "OpenStreetMap", ref: `node/${id.length}`, url: "https://www.openstreetmap.org/node/1", license: "ODbL-1.0" }],
    ...fields,
  };
}

const PLACES = [
  place("pho-early", { name: "Phở Sớm", cuisine: "Phở", address: "10 Phố Lý Quốc Sư", hours: DAILY(["06:00", "10:00"]), priceLevel: 1, location: { lat: 21.0305, lng: 105.8488 } }),
  place("bar-late", { name: "Late Bar", kind: "Bar", cuisine: "Bars", hours: DAILY(["18:00", "02:00"]), priceLevel: 3, location: { lat: 21.0368, lng: 105.8482 } }),
  place("guide-pick", { name: "Nhà hàng Tầm Vị", nameEn: "Tầm Vị", summary: "Northern cooking in an old villa.", hours: DAILY(["11:00", "14:30"], ["17:00", "21:30"]), priceLevel: 2, location: { lat: 21.0288, lng: 105.8395 } }),
  place("veg-mapped", { name: "Cơm Chay", cuisine: "Vegetarian", location: { lat: 21.0300, lng: 105.8500 } }),
  place("veg-tagged", { name: "Quán Rau", vegetarian: true, location: { lat: 21.0250, lng: 105.8600 } }),
  place("unknown-hours", { name: "Cà Phê Không Giờ", cuisine: "Coffee", hoursText: "17:00+", location: { lat: 21.0287, lng: 105.8525 } }),
];

function makeService(items = PLACES) {
  const plan = new TripPlan({ storage: new MemoryStorage(), now: () => "2026-12-10T09:30:00Z" });
  return new EatsService({ eateries: new Repository(items), plan });
}
const ids = (result) => result.items.map((i) => i.id);

test("the site serves the real places from the pipeline, with credit to both sources", () => {
  assert.equal(REAL.source.sample, false);
  assert.deepEqual(REAL.source.attribution.map((a) => a.license), ["ODbL-1.0", "CC-BY-SA-4.0"]);
  assert.ok(REAL.items.length > 2000, `${REAL.items.length} places`);
  assert.equal(new Set(REAL.items.map((e) => e.id)).size, REAL.items.length, "ids are unique");
  for (const e of REAL.items) {
    assert.ok(e.name && e.cuisine && e.area && e.sources.length, e.id);
    assert.ok(Math.abs(e.location.lat - 21.03) < 0.2 && Math.abs(e.location.lng - 105.85) < 0.2, `${e.id} is in Hà Nội`);
    assert.ok(e.priceLevel === null || [1, 2, 3, 4].includes(e.priceLevel), e.id);
  }
});

test("search by name or street, without accents", () => {
  const service = makeService();
  assert.deepEqual(ids(service.search({ query: "pho" })), ["pho-early"]);
  assert.deepEqual(ids(service.search({ query: "ly quoc su" })), ["pho-early"]);
  assert.deepEqual(ids(service.search({ query: "tam vi" })), ["guide-pick"], "finds the English name too");
  assert.equal(fold("  Đắc   Kim "), "dac kim");
});

test("filters: kind of food, price level, vegetarian", () => {
  const service = makeService();
  assert.deepEqual(ids(service.search({ cuisine: "Phở" })), ["pho-early"]);
  assert.deepEqual(ids(service.search({ priceLevels: [2, 3] })).sort(), ["bar-late", "guide-pick"]);
  assert.deepEqual(ids(service.search({ vegetarian: true })).sort(), ["veg-mapped", "veg-tagged"], "a vegetarian place or a diet:vegetarian tag");
});

test("open now and open at a time: unknown hours are never counted as open", () => {
  const service = makeService();
  // Thursday 09:30: the breakfast phở is open, the bar is not, nobody knows about the café.
  assert.deepEqual(ids(service.search({ open: true })), ["pho-early"]);
  const cafe = service.search({}).items.find((i) => i.id === "unknown-hours");
  assert.equal(cafe.openNow, null);
  assert.equal(cafe.openThen, null);
  const at = (date, time) => ids(service.search({ open: true, at: { date, time } })).sort();
  assert.deepEqual(at("2026-12-12", "12:00"), ["guide-pick"]);
  assert.deepEqual(at("2026-12-13", "01:30"), ["bar-late"], "Saturday's bar runs past midnight into Sunday");
  assert.deepEqual(at("2026-12-12", ""), ["bar-late", "guide-pick", "pho-early"], "a day with no time: open at some point that day");
});

test("sorting: nearest, guide picks first, cheapest with unknown prices last", () => {
  const service = makeService();
  const lake = { lat: 21.0287, lng: 105.8524 };
  const near = service.search({ sort: "near", near: lake }).items;
  assert.equal(near[0].id, "unknown-hours");
  assert.deepEqual(near.map((i) => i.km), [...near.map((i) => i.km)].sort((a, b) => a - b));
  assert.equal(service.search({ sort: "picks", near: lake }).items[0].id, "guide-pick");
  const cheap = ids(service.search({ sort: "price", near: lake }));
  assert.deepEqual(cheap.slice(0, 3), ["pho-early", "guide-pick", "bar-late"]);
  assert.equal(service.search({ limit: 2 }).items.length, 2);
  assert.equal(service.search({ limit: 2 }).total, PLACES.length);
});

test("kinds of food: most places first, Other last", () => {
  const list = EateryFilter.cuisines([...PLACES, place("x", { cuisine: "Other" }), place("y", { cuisine: "Other" }), place("z", { cuisine: "Other" })]);
  assert.equal(list.at(-1).cuisine, "Other");
  assert.deepEqual(list[0], { cuisine: "Vietnamese", count: 2 });
  assert.equal(list.find((c) => c.cuisine === "Other").count, 3, "Other is last even with more places");
  assert.equal(EateryFilter.priceSymbol(4), "₫₫₫₫");
  assert.equal(EateryFilter.priceSymbol(null), "");
});

test("trip plan: save a place for a day, change its time, remove it", () => {
  const service = makeService();
  const saved = service.savePlace({ eateryId: "guide-pick", date: "2026-12-12", time: "19:00" });
  assert.ok(saved.ok);
  assert.equal(saved.changed, false);
  assert.equal(saved.entry.name, "Nhà hàng Tầm Vị");
  service.savePlace({ eateryId: "pho-early", date: "2026-12-12" });
  service.savePlace({ eateryId: "pho-early", date: "2026-12-11", time: "07:00" });
  assert.equal(service.savePlace({ eateryId: "guide-pick", date: "2026-12-12", time: "12:00" }).changed, true);
  const plan = service.savedPlaces().entries;
  assert.deepEqual(plan.map((e) => [e.date, e.time, e.eateryId]), [
    ["2026-12-11", "07:00", "pho-early"], ["2026-12-12", "", "pho-early"], ["2026-12-12", "12:00", "guide-pick"],
  ]);
  assert.deepEqual(service.savedDays("pho-early"), ["2026-12-11", "2026-12-12"]);
  assert.ok(service.removePlace({ eateryId: "pho-early", date: "2026-12-11" }).ok);
  assert.equal(service.removePlace({ eateryId: "pho-early", date: "2026-12-11" }).ok, false);
  assert.equal(service.savedPlaces().entries.length, 2);
});

test("trip plan refuses unknown places, past days and bad times; past days drop off", () => {
  const service = makeService();
  assert.ok(service.savePlace({ eateryId: "nowhere", date: "2026-12-12" }).errors.eateryId);
  assert.match(service.savePlace({ eateryId: "pho-early", date: "2026-12-09" }).errors.date, /passed/);
  assert.ok(service.savePlace({ eateryId: "pho-early", date: "2026-12-12", time: "7pm" }).errors.time);
  const storage = new MemoryStorage();
  storage.save("plan", [{ eateryId: "a", date: "2026-12-01", time: "" }, { eateryId: "b", date: "2026-12-10", time: "" }]);
  const plan = new TripPlan({ storage });
  plan.dropPast();
  assert.deepEqual(plan.all().map((e) => e.eateryId), ["b"]);
});

test("links out: Google Maps by name and address or by point, and where to fix a place", () => {
  const [pho, , , , , cafe] = PLACES;
  assert.equal(EateryLinks.googleMaps(pho), `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("Phở Sớm, 10 Phố Lý Quốc Sư, Hà Nội")}`);
  assert.equal(EateryLinks.googleMaps(cafe), "https://www.google.com/maps/search/?api=1&query=21.0287%2C105.8525");
  const onLane = place("lane", { name: "Phở Bò", district: "Đống Đa", nearStreet: "Phố Chùa Láng" });
  assert.equal(EateryLinks.googleMaps(onLane), `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("Phở Bò, Phố Chùa Láng, Đống Đa, Hà Nội")}`);
  assert.equal(EateryLinks.where(pho), "10 Phố Lý Quốc Sư");
  assert.equal(EateryLinks.where(onLane), "Near Phố Chùa Láng");
  assert.equal(EateryLinks.where(cafe), null);
  assert.equal(EateryLinks.fixOnOsm(place("n", { sources: [{ name: "OpenStreetMap", ref: "way/42" }] })), "https://www.openstreetmap.org/edit?way=42");
  assert.equal(EateryLinks.fixOnOsm(place("w", { sources: [{ name: "Wikivoyage", ref: "Hanoi#Eat/Gia" }] })), null);
});

test("the real data: no bare point untouched for years, addresses tidy, and most places say where they are", () => {
  const items = REAL.items;
  assert.equal(items.some((e) => e.address && /,\s*(Hà Nội|Hanoi|Việt Nam|Vietnam)\b/i.test(e.address)), false);
  assert.equal(items.some((e) => e.address && /\s(St\.?|Street)(,|$)/.test(e.address)), false);
  assert.equal(items.some((e) => e.address && e.nearStreet), false);
  const said = items.filter((e) => e.address || e.nearStreet).length;
  assert.ok(said / items.length > 0.9, `only ${said} of ${items.length} say where they are`);
  // the Grab 2018 import's bare, never-checked points are gone (Phở Cồ by Chùa Láng was one)
  assert.equal(items.some((e) => e.id === "osm-node-5485723847"), false);
});

test("the real data reads: a guide pick with hours, price and two sources", () => {
  const service = new EatsService({ eateries: new Repository(REAL.items), plan: new TripPlan({ storage: new MemoryStorage() }) });
  const picks = service.search({ sort: "picks", limit: 30 }).items;
  assert.ok(picks.every((i) => i.eatery.summary), "picks first: every one has the guide's words");
  const tamVi = REAL.items.find((e) => e.nameEn === "Tầm Vị");
  assert.ok(tamVi, "Tầm Vị is listed");
  assert.deepEqual(tamVi.sources.map((s) => s.name), ["OpenStreetMap", "Wikivoyage"]);
  assert.equal(EateryFilter.isOpen(tamVi, { date: "2026-12-12", time: "12:00" }), true);
  assert.equal(EateryFilter.isOpen(tamVi, { date: "2026-12-12", time: "15:30" }), false);
  assert.ok(service.search({ query: "bun cha" }).items.length >= 20);
});

test("search by name: the place asked for comes first, not the nearest place that happens to match", () => {
  const service = new EatsService({ eateries: new Repository(REAL.items), plan: new TripPlan({ storage: new MemoryStorage() }) });
  const names = (query) => service.search({ query, limit: 6 }).items.map((i) => i.eatery.name);
  // "phê la" once put "Cà Phê La Place" by the lake first: "phe" is in every "Cà Phê", "la" in "Lake".
  const pheLa = names("phê la");
  assert.ok(pheLa.slice(0, 4).every((n) => n.startsWith("Phê La")), pheLa.join(", "));
  assert.deepEqual(names("phe la"), pheLa, "accents optional");
  // A street: places on it first, not "Trúc Bạch" for "Bạc".
  assert.ok(service.search({ query: "Hàng Bạc", limit: 6 }).items.every((i) => /Hàng Bạc/.test(`${i.eatery.address} ${i.eatery.nearStreet}`)));
  // Each word starts a word: "la" no longer matches inside "Lake" on its own.
  const lakeOnly = place("lake-only", { name: "Cà Phê Hồ", area: "Hoàn Kiếm Lake" });
  assert.equal(EateryFilter.mentions(lakeOnly, "phe la"), true, "\"la\" still starts \"lake\"");
  assert.equal(EateryFilter.relevance(lakeOnly, "phe la"), 0, "but it ranks last");
  assert.equal(EateryFilter.mentions(place("cafe", { name: "Cafe Giảng" }), "phe"), false, "\"phe\" inside \"cafe\" is not a word");
});

test("search bar: where you'll be, and how a time is said", async () => {
  const { EatsSearchBar } = await import("../sites/eats/js/ui/eats-search-bar.js");
  const { LANDMARKS, landmark } = await import("../sites/eats/js/domain/landmarks.js");
  assert.deepEqual(EatsSearchBar.parseNear("21.0275,105.8355"), { lat: 21.0275, lng: 105.8355 });
  assert.equal(EatsSearchBar.parseNear("48.85,2.35"), null, "not in Hà Nội");
  assert.equal(EatsSearchBar.describeWhen(null), "now");
  assert.equal(EatsSearchBar.describeWhen({ date: "2026-12-10", time: "19:00" }), "at 19:00");
  assert.equal(EatsSearchBar.describeWhen({ date: "2026-12-12", time: "19:00" }), "at 19:00 on Sat 12 Dec");
  assert.equal(EatsSearchBar.describeWhen({ date: "2026-12-12", time: "" }), "on Sat 12 Dec");
  assert.equal(EatsSearchBar.describeWhen({ date: "2026-12-12", time: "19:00" }, { brief: true }), "at 19:00");
  assert.equal(landmark("nowhere").id, "lake");
  assert.ok(LANDMARKS.every((l) => Math.abs(l.lat - 21.03) < 0.05 && Math.abs(l.lng - 105.845) < 0.05));
});

test("every dish photo is free to reuse, credited, on disk, and matches a kind of food", async () => {
  const fs = await import("node:fs");
  const { cuisineSlug } = await import("../sites/eats/js/ui/eatery-art.js");
  const { SIGNATURE_DISHES } = await import("../sites/eats/js/domain/signature-dishes.js");
  const photos = dataset("sites/eats/data/photos.json");
  const cuisines = new Set(REAL.items.map((e) => e.cuisine));
  const slugs = new Set([...cuisines].map(cuisineSlug));
  assert.ok(SIGNATURE_DISHES.every((d) => cuisines.has(d.cuisine)), "each signature dish is a kind of food we list");
  for (const photo of photos.items) {
    assert.ok(slugs.has(photo.id), `${photo.id} is a kind of food`);
    assert.match(photo.license, /^(CC0|CC BY(-SA)?( \d\.\d)?|Public domain)$/i, photo.id);
    assert.ok(photo.artist && photo.page.startsWith("https://commons.wikimedia.org/"), `${photo.id} has a credit`);
    assert.ok(fs.existsSync(new URL(`../sites/eats/${photo.src}`, import.meta.url)), `${photo.src} exists`);
  }
});
