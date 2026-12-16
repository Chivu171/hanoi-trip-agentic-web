import { test } from "node:test";
import assert from "node:assert/strict";
import { parseOpeningHours, fromEnglish } from "../scripts/data/steps/opening-hours.mjs";
import { amounts, priceLevel } from "../scripts/data/steps/price.mjs";
import { cuisineGroup } from "../scripts/data/steps/cuisine.mjs";
import { areaLocator } from "../scripts/data/steps/area.mjs";
import { filter } from "../scripts/data/steps/filter.mjs";
import { validate } from "../scripts/data/steps/validate.mjs";
import { insideLines } from "../scripts/data/lib/geo.mjs";
import { fold } from "../scripts/data/lib/text.mjs";

const every = (spans) => ({ mon: spans, tue: spans, wed: spans, thu: spans, fri: spans, sat: spans, sun: spans });

test("opening hours: common OSM forms become hours per day", () => {
  assert.deepEqual(parseOpeningHours("Mo-Su 07:00-23:00"), every([["07:00", "23:00"]]));
  assert.deepEqual(parseOpeningHours("24/7"), every([["00:00", "24:00"]]));
  assert.deepEqual(parseOpeningHours("10:00-14:00, 17:00-22:00"), every([["10:00", "14:00"], ["17:00", "22:00"]]));
  assert.deepEqual(parseOpeningHours("09:00 - 23:30"), every([["09:00", "23:30"]]));
  const split = parseOpeningHours("Mo-Sa 07:00-19:00, Su 07:00-17:00");
  assert.deepEqual(split.sat, [["07:00", "19:00"]]);
  assert.deepEqual(split.sun, [["07:00", "17:00"]]);
});

test("opening hours: days off, days left out, wrapping ranges and midnight", () => {
  const h = parseOpeningHours("Mo off; Tu-Su 10:00-14:00,18:00-21:00");
  assert.deepEqual(h.mon, []);
  assert.deepEqual(h.tue, [["10:00", "14:00"], ["18:00", "21:00"]]);
  assert.deepEqual(parseOpeningHours("Mo-Fr 07:00-17:00").sat, []);
  const late = parseOpeningHours("Su-Th 17:00-0:00;Fr-Sa 17:00-2:00");
  assert.deepEqual(late.sun, [["17:00", "24:00"]], "Su-Th wraps from Sunday; 0:00 as an end is midnight");
  assert.deepEqual(late.fri, [["17:00", "02:00"]], "an end before the start runs past midnight");
  assert.deepEqual(parseOpeningHours("Mo-Su,PH 07:00-22:00"), every([["07:00", "22:00"]]), "public holidays are not modelled");
});

test("opening hours: anything unclear is null, never a guess", () => {
  for (const text of ["24/7 08:30-22:30", "17:00+", "-23:00", "We 00:31:18:31", "From 9 A.M to 11 P.M everyday", "sunrise-sunset", "", null]) {
    assert.equal(parseOpeningHours(text), null, JSON.stringify(text));
  }
});

test("opening hours: Wikivoyage English, with lunch and dinner added together", () => {
  assert.equal(fromEnglish("Daily, 07:00-20:30"), "Mo-Su 07:00-20:30");
  const h = parseOpeningHours(fromEnglish("Lunch: Fri Sat 11:30–14:30; dinner: Tue-Sat 18:00–23:00"), { additive: true });
  assert.deepEqual(h.mon, []);
  assert.deepEqual(h.tue, [["18:00", "23:00"]]);
  assert.deepEqual(h.fri, [["11:30", "14:30"], ["18:00", "23:00"]]);
  assert.deepEqual(parseOpeningHours(fromEnglish("Mon-Sat 11:30-13:45, 17:30-22:00"), { additive: true }).sun, []);
});

test("price: amounts in dong, ranges with k, years and course counts ignored", () => {
  assert.deepEqual(amounts("Mains from 195K to 490K dong (Aug 2021)"), [195000, 490000]);
  assert.deepEqual(amounts("Ramen bowls from 180-200k dong"), [180000, 200000]);
  assert.deepEqual(amounts("from 80,000 dong"), [80000]);
  assert.deepEqual(amounts("20-course tasting menu 1,390K-1,790K dong"), [1390000, 1790000]);
  assert.equal(priceLevel("from 80,000 dong"), 1);
  assert.equal(priceLevel("Mains from 195K to 490K dong (Aug 2021)"), 2);
  assert.equal(priceLevel("Mains 380K-680K"), 3);
  assert.equal(priceLevel("Mains from 900K dong"), 4);
});

test("price: without a price, the Wikivoyage section grades it; otherwise null", () => {
  assert.equal(priceLevel(null, ["Eat", "Budget", "Around the Beer Street"]), 1);
  assert.equal(priceLevel(null, ["Eat", "Splurge"]), 3);
  assert.equal(priceLevel(null, ["Eat", "Sweet"]), null);
  assert.equal(priceLevel(null), null);
});

test("cuisine: name words beat broad tags, diacritics matter, kind is the fallback", () => {
  assert.equal(cuisineGroup({ name: "Phở Thìn", cuisineTags: ["vietnamese"] }), "Phở");
  assert.equal(cuisineGroup({ name: "Pho 10 Ly Quoc Su" }), "Phở");
  assert.equal(cuisineGroup({ name: "Phố Cổ Restaurant" }), "Other", "phố (street) is not phở");
  assert.equal(cuisineGroup({ name: "Bún Chả Hương Liên" }), "Bún chả", "more specific than Noodles");
  assert.equal(cuisineGroup({ name: "Nhà Hàng Highway 4", cuisineTags: ["vietnamese"] }), "Vietnamese");
  assert.equal(cuisineGroup({ name: "KFC", cuisineTags: ["chicken"], kind: "fast_food" }), "Western");
  assert.equal(cuisineGroup({ name: "Polite & Co", kind: "bar" }), "Bars");
  assert.equal(cuisineGroup({ name: "Somewhere", kind: "restaurant", vegetarian: "only" }), "Vegetarian");
  assert.equal(cuisineGroup({ name: "Somewhere", kind: "restaurant" }), "Other");
});

test("area: near a landmark → its tourist area, else the district it falls in", () => {
  const square = { name: "Cầu Giấy", lines: [[[21.02, 105.78], [21.02, 105.80]], [[21.02, 105.80], [21.04, 105.80], [21.04, 105.78]], [[21.04, 105.78], [21.02, 105.78]]] };
  assert.equal(insideLines({ lat: 21.03, lng: 105.79 }, square.lines), true, "loose, unordered pieces still close the ring");
  assert.equal(insideLines({ lat: 21.05, lng: 105.79 }, square.lines), false);
  const locate = areaLocator([square]);
  assert.deepEqual(locate({ lat: 21.03, lng: 105.79 }), { district: "Cầu Giấy", area: "Cầu Giấy" });
  assert.equal(locate({ lat: 21.0368, lng: 105.8482 }).area, "Old Quarter");
  assert.deepEqual(locate({ lat: 21.06, lng: 105.86 }), { district: null, area: null });
});

test("filter: keeps every place with a name and coordinates, counts the rest", () => {
  const { kept, dropped } = filter([
    { source: "osm", name: "A", location: { lat: 21, lng: 105.8 } },
    { source: "osm", name: null, location: { lat: 21, lng: 105.8 } },
    { source: "wikivoyage", name: "B", location: null },
    { source: "osm", name: "C", location: { lat: 21, lng: 105.8 }, closed: true },
  ]);
  assert.deepEqual(kept.map((r) => r.name), ["A"]);
  assert.deepEqual(dropped, { "osm: no name": 1, "wikivoyage: no coordinates": 1, "osm: marked closed": 1 });
});

test("validate: reports type, enum, pattern, required and unexpected fields", () => {
  const schema = {
    type: "object", additionalProperties: false, required: ["id", "level"],
    properties: { id: { type: "string", pattern: "^osm-" }, level: { type: ["integer", "null"], minimum: 1 }, kind: { enum: ["Bar"] } },
  };
  assert.deepEqual(validate({ id: "osm-1", level: null }, schema), []);
  const errors = validate({ id: "x", level: 0.5, kind: "Pub", extra: 1 }, schema);
  assert.equal(errors.length, 4, errors.join("\n"));
});

test("fold: no diacritics, đ → d", () => {
  assert.equal(fold("Bánh Mì Đức"), "banh mi duc");
});

test("opening hours: a closed rule clears the day even when rules add up", () => {
  const h = parseOpeningHours(fromEnglish("Daily 10:00-22:00; Mon closed"), { additive: true });
  assert.deepEqual(h.mon, []);
  assert.deepEqual(h.tue, [["10:00", "22:00"]]);
});

test("price: \",000\" on the second number of a range applies to both", () => {
  assert.deepEqual(amounts("a bowl goes for 40-60,000 dong (June 2024)"), [40000, 60000]);
  assert.equal(priceLevel("100-150,000 dong"), 2);
  assert.deepEqual(amounts("from 80,000 dong"), [80000]);
});
