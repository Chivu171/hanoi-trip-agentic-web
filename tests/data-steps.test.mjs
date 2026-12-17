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
  // 17/12: words that shrank "Other" (483 places) without catching look-alikes.
  assert.equal(cuisineGroup({ name: "Pepperoni's Pizza" }), "Western");
  assert.equal(cuisineGroup({ name: "My vằn thắn sủi cảo" }), "Chinese");
  assert.equal(cuisineGroup({ name: "Đặc sản Bánh cuốn Cao Bằng" }), "Vietnamese");
  assert.equal(cuisineGroup({ name: "Ốc Lan Béo Hải Phòng" }), "Seafood");
  assert.equal(cuisineGroup({ name: "Bún Ốc Phong" }), "Noodles", "bún ốc is a noodle soup");
  assert.equal(cuisineGroup({ name: "Cơm tấm Ốc Sài Gòn" }), "Home cooking");
  assert.equal(cuisineGroup({ name: "Indoor Coffee & Bistro", kind: "cafe" }), "Coffee", "bistro says nothing about the food");
  assert.equal(cuisineGroup({ name: "Hanoi Bami" }), "Bánh mì");
  assert.equal(cuisineGroup({ name: "Nhà hàng của Bà", kind: "restaurant" }), "Other", "của (of) is not a dish");
  assert.equal(cuisineGroup({ name: "Quán Thái Hà", kind: "restaurant" }), "Other", "Thái as a place name is not Thai food");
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

test("address: one plain Vietnamese form, nothing invented", async () => {
  const { tidyAddress, streetSpellings, nearestStreet } = await import("../scripts/data/steps/address.mjs");
  const streets = [
    { name: "Phố Hàng Vôi", line: [[21.0300, 105.8550], [21.0310, 105.8550]] },
    { name: "Phố Liễu Giai", line: [[21.0400, 105.8200], [21.0410, 105.8200]] },
    { name: "Phố Bảo Khánh", line: [[21.0310, 105.8500], [21.0310, 105.8510]] },
    { name: "Ngõ 295 Thụy Khuê", line: [[21.0450, 105.8150], [21.0460, 105.8150]] },
  ];
  const opts = { spellings: streetSpellings(streets), districts: ["Hoàn Kiếm", "Cầu Giấy", "Nam Từ Liêm", "Tây Hồ"] };
  const t = (s) => tidyAddress(s, opts);
  assert.equal(t("9 Hang Voi St. (2nd Floor)"), "9 Hàng Vôi (2nd Floor)");
  assert.equal(t("54 P. Lieu Giai"), "54 Phố Liễu Giai");
  assert.equal(t("12 Hàng Gà, Hoàn Kiếm, Hà Nội, Việt Nam"), "12 Hàng Gà");
  assert.equal(t("35 Van Mieu, Hà Nội, VN 10000"), "35 Van Mieu"); // no street "Văn Miếu" nearby: left as written
  assert.equal(t("201 Vệ Hồ St., Tây Hồ"), "201 Vệ Hồ");
  assert.equal(t("+84824381983 Phố Hoàng Đạo Thúy"), "Phố Hoàng Đạo Thúy");
  assert.equal(t("62nd Floor, Keangnam Hanoi Landmark Tower, Mễ Trì, Nam Từ Liêm"), "62nd Floor, Keangnam Hanoi Landmark Tower, Mễ Trì");
  assert.equal(t("10, ngõ 68 Ngọc Thụy"), "10, Ngõ 68 Ngọc Thụy");
  assert.equal(t("20 Bao Khanh"), "20 Bảo Khánh");
  assert.equal(t("79 Phố Hàng Gà"), "79 Phố Hàng Gà");
  assert.equal(t(""), null);
  assert.equal(t(null), null);
  // a lane name with a number is never used to respell
  assert.equal(opts.spellings.has("295 thuy khue"), false);

  assert.equal(nearestStreet({ lat: 21.0305, lng: 105.85520 }, streets), "Phố Hàng Vôi"); // ~20 m away
  assert.equal(nearestStreet({ lat: 21.0305, lng: 105.85600 }, streets), null); // ~100 m: too far to say
});

test("unconfirmed: a bare, long-untouched OSM point is left out; any detail or a guide keeps it", async () => {
  const { unconfirmed, confirmed } = await import("../scripts/data/steps/filter.mjs");
  const osm = (lastedit, extra = {}) => ({ name: "Phở Cồ", cuisineTags: [], provenance: [{ name: "OpenStreetMap", lastedit }], ...extra });
  assert.equal(unconfirmed(osm("2018-03-18")), true); // Grab 2018 import, name and kind only
  assert.equal(unconfirmed(osm("2022-06-01")), true); // touched only by a bulk clean-up
  assert.equal(unconfirmed(osm(null)), true);
  assert.equal(unconfirmed(osm("2024-10-01")), false); // added or edited lately
  assert.equal(unconfirmed(osm("2018-03-18", { address: "79 Phố Hàng Gà" })), false);
  assert.equal(unconfirmed(osm("2018-03-18", { hoursText: "Mo-Su 07:00-22:00" })), false);
  assert.equal(unconfirmed(osm("2018-03-18", { cuisineTags: ["noodle"] })), false);
  assert.equal(unconfirmed(osm("2018-03-18", { checkDate: "2024-05-01" })), false);
  assert.equal(unconfirmed(osm("2018-03-18", { checkDate: "2019-05-01" })), true);
  assert.equal(unconfirmed({ ...osm("2018-03-18"), provenance: [{ name: "OpenStreetMap", lastedit: "2018-03-18" }, { name: "Wikivoyage" }] }), false);
  assert.deepEqual(confirmed([osm("2018-01-01"), osm("2025-01-01")]).dropped, 1);
});

test("address: a street named like a prefix ('Phố Đường Thành') does not swallow 'Đường Thanh Niên'", async () => {
  const { tidyAddress, streetSpellings } = await import("../scripts/data/steps/address.mjs");
  const spellings = streetSpellings([{ name: "Phố Đường Thành" }, { name: "Đường Thanh Niên" }]);
  assert.equal(tidyAddress("Đường Thanh Niên", { spellings }), "Đường Thanh Niên");
  assert.equal(tidyAddress("12 P. Đường Thành", { spellings }), "12 Phố Đường Thành");
});
