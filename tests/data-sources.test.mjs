import { test } from "node:test";
import assert from "node:assert/strict";
import * as osm from "../scripts/data/sources/osm.mjs";
import * as districts from "../scripts/data/sources/osm-districts.mjs";
import * as wikivoyage from "../scripts/data/sources/wikivoyage.mjs";
import { dedupe, nameKey, samePlace } from "../scripts/data/steps/merge.mjs";
import { normalize } from "../scripts/data/steps/normalize.mjs";
import { validate } from "../scripts/data/steps/validate.mjs";
import { fetchText, isJson, USER_AGENT } from "../scripts/data/lib/http.mjs";
import { readFileSync } from "node:fs";

const schema = JSON.parse(readFileSync(new URL("../scripts/data/schema/eatery.schema.json", import.meta.url), "utf8"));

const OSM_RAW = {
  elements: [
    { type: "node", id: 2175084765, lat: 21.0301, lon: 105.8135, tags: { name: "Nhà Hàng Highway 4", amenity: "restaurant", cuisine: "vietnamese", "addr:street": "Kim Mã", "addr:housenumber": "575", opening_hours: "Mo-Su 08:00-23:00", phone: "+84 24 3771 6372" } },
    { type: "way", id: 99, center: { lat: 21.0361, lon: 105.8486 }, tags: { name: "Bánh Mì 25", amenity: "fast_food", opening_hours: "Mo-Sa 07:00-19:00, Su 07:00-17:00", "addr:street": "Hàng Cá" } },
    { type: "node", id: 100, lat: 21.03615, lon: 105.84862, tags: { name: "Bánh mì 25", amenity: "fast_food" } },
    { type: "node", id: 1, lat: 21.0336, lon: 105.8539, tags: { name: "Little Hanoi", amenity: "restaurant" } },
    { type: "node", id: 2, lat: 21.0300, lon: 105.8500, tags: { name: "Little Hanoi", amenity: "cafe" } },
    { type: "node", id: 3, lat: 21.0700, lon: 105.8200, tags: { name: "Little Hanoi", amenity: "restaurant" } },
    { type: "node", id: 4, lat: 21.03, lon: 105.85, tags: { amenity: "cafe" } },
    { type: "node", id: 5, lat: 21.03, lon: 105.85, tags: { name: "Gone", amenity: "restaurant", "disused:amenity": "restaurant" } },
  ],
};

const WIKITEXT = `==Eat==
===Budget===
====Around the Beer Street====
* {{eat
| name=Bánh Mì 25 | alt= | url= | email=
| address=25 P. Hàng Cá | lat= 21.0361231 | long= 105.8486061 | directions=
| hours= | price=
 | lastedit=2022-08-01
| content=Vietnamese Sandwiches. A [[Street food|quick bite]] near {{marker|name=Dong Xuan}} Market.
}}
* {{eat
| name=Little Hanoi Restaurant | address= 16 P. Hàng Bè| lat= 21.0334463 | long= 105.8537653
| hours=Daily 10:00-22:00 | price=Mains from 195K to 490K dong (Aug 2021)
| content=Simple ''Vietnamese'' home-cooked food.
}}
* {{eat | name=Snake Restaurants | lat= | long= | content=Across the river. }}
===Splurge===
* {{eat | name=Press Club | lat=21.0250 | long=105.8560 | price= | content=Fine dining. }}`;

const WV_RAW = { page: "Hanoi", revid: 123, sections: { Eat: WIKITEXT } };

test("osm.parse: tags → common records, way centres, closed marks, addresses", () => {
  const records = osm.parse(OSM_RAW);
  assert.equal(records.length, 8);
  const highway = records[0];
  assert.equal(highway.id, "osm-node-2175084765");
  assert.equal(highway.address, "575 Kim Mã");
  assert.deepEqual(highway.cuisineTags, ["vietnamese"]);
  assert.equal(highway.provenance.url, "https://www.openstreetmap.org/node/2175084765");
  assert.deepEqual(records[1].location, { lat: 21.0361, lng: 105.8486 }, "ways use their centre");
  assert.equal(records[6].name, null);
  assert.equal(records[7].closed, true);
  assert.match(osm.query(), /out center tags/);
});

test("wikivoyage.parse: listings, section headings, plain text, provenance", () => {
  const records = wikivoyage.parse(WV_RAW);
  assert.deepEqual(records.map((r) => r.name), ["Bánh Mì 25", "Little Hanoi Restaurant", "Snake Restaurants", "Press Club"]);
  const [banhMi, little, snake, press] = records;
  assert.deepEqual(banhMi.headings, ["Eat", "Budget", "Around the Beer Street"]);
  assert.equal(banhMi.summary, "Vietnamese Sandwiches. A quick bite near Market.");
  assert.equal(banhMi.provenance.lastedit, "2022-08-01");
  assert.equal(banhMi.provenance.url, "https://en.wikivoyage.org/w/index.php?title=Hanoi&oldid=123");
  assert.equal(little.address, "16 P. Hàng Bè");
  assert.equal(little.summary, "Simple Vietnamese home-cooked food.");
  assert.equal(snake.location, null);
  assert.deepEqual(press.headings, ["Eat", "Splurge"]);
});

test("districts: names lose their Quận prefix", () => {
  assert.equal(districts.shortName("Quận Hoàn Kiếm"), "Hoàn Kiếm");
  const parsed = districts.parse({ elements: [{ type: "relation", id: 1, tags: { name: "Quận Ba Đình" }, members: [{ type: "way", role: "outer", geometry: [{ lat: 21, lon: 105.8 }, { lat: 21.1, lon: 105.8 }] }] }] });
  assert.deepEqual(parsed, [{ name: "Ba Đình", lines: [[[21, 105.8], [21.1, 105.8]]] }]);
});

test("merge: same name (after dropping generic words) and under 100 m", () => {
  assert.equal(nameKey("Nhà Hàng Little Hanoi"), "little hanoi");
  assert.equal(nameKey("Little Hanoi Restaurant"), "little hanoi");
  const [, , , l1, l2, l3] = osm.parse(OSM_RAW);
  const wvLittle = wikivoyage.parse(WV_RAW)[1];
  assert.equal(samePlace(wvLittle, l1), true, "Hàng Bè, ~20 m away");
  assert.equal(samePlace(wvLittle, l2), false, "same name, ~600 m away");
  assert.equal(samePlace(wvLittle, l3), false, "same name, across town");
});

test("merge: Bánh Mì 25 gets OSM hours and Wikivoyage words; OSM doubles fold", () => {
  const records = [...osm.parse(OSM_RAW), ...wikivoyage.parse(WV_RAW)].filter((r) => r.name && r.location && !r.closed);
  const merged = dedupe(records);
  const banhMi = merged.filter((r) => /b[aá]nh m[iì] 25/i.test(r.name));
  assert.equal(banhMi.length, 1, "way, node and Wikivoyage listing are one place");
  assert.equal(banhMi[0].id, "osm-way-99", "the OSM entry with the most tags leads");
  assert.equal(banhMi[0].hoursText, "Mo-Sa 07:00-19:00, Su 07:00-17:00");
  assert.match(banhMi[0].summary, /Vietnamese Sandwiches/);
  assert.deepEqual(banhMi[0].provenance.map((p) => p.name), ["OpenStreetMap", "OpenStreetMap", "Wikivoyage"]);
  assert.equal(merged.filter((r) => r.name === "Little Hanoi").length, 3, "only the Hàng Bè one took the listing");
  assert.equal(merged.find((r) => r.id === "osm-node-1").summary, "Simple Vietnamese home-cooked food.");
});

test("normalize: every merged record fits the schema; unknowns stay null", () => {
  const records = [...osm.parse(OSM_RAW), ...wikivoyage.parse(WV_RAW)].filter((r) => r.name && r.location && !r.closed);
  const locate = () => ({ district: "Hoàn Kiếm", area: "Old Quarter" });
  const items = dedupe(records).map((r) => normalize(r, { locate }));
  for (const item of items) assert.deepEqual(validate(item, schema), [], item.id);
  const highway = items.find((i) => i.id === "osm-node-2175084765");
  assert.equal(highway.cuisine, "Vietnamese");
  assert.equal(highway.kind, "Restaurant");
  assert.deepEqual(highway.hours.sun, [["08:00", "23:00"]]);
  assert.equal(highway.priceLevel, null);
  assert.equal(highway.summary, null);
  const little = items.find((i) => i.id === "osm-node-1");
  assert.equal(little.priceLevel, 2, "from the listing's price, not its Budget heading");
  assert.deepEqual(little.hours.sun, [["10:00", "22:00"]], "OSM has no hours here, so the listing's \"Daily 10:00-22:00\" is used");
  assert.equal(little.hoursText, "Daily 10:00-22:00");
  const press = items.find((i) => i.id === "wv-press-club");
  assert.equal(press.priceLevel, 3, "Splurge heading");
  assert.equal(press.sources[0].license, "CC-BY-SA-4.0");
});

test("http: retries busy servers and HTML error pages, gives up on 4xx", async () => {
  const replies = [
    new Response("busy", { status: 502 }),
    new Response("<html>Error: runtime error</html>", { status: 200 }),
    new Response('{"ok":true}', { status: 200 }),
  ];
  const seen = [];
  const fetchImpl = async (url, init) => { seen.push(init.headers["User-Agent"]); return replies.shift(); };
  assert.equal(await fetchText("https://x.test", { accept: isJson, waits: [0, 0, 0], fetchImpl }), '{"ok":true}');
  assert.deepEqual(seen, [USER_AGENT, USER_AGENT, USER_AGENT]);
  assert.doesNotMatch(USER_AGENT, /@/, "no contact details in the User-Agent");
  await assert.rejects(fetchText("https://x.test", { waits: [0, 0], fetchImpl: async () => new Response("no", { status: 404 }) }), /HTTP 404/);
});

test("merge: a bare dish name never stands for a named place; two listings share a place only at one address", () => {
  const at = (lat, lng) => ({ lat, lng });
  const rec = (source, name, location, extra = {}) => ({ source, name, location, id: `${source}-${name}`, cuisineTags: [], provenance: { name: source }, ...extra });
  assert.equal(samePlace(rec("osm", "Bún Chả", at(21.03, 105.85)), rec("wikivoyage", "Bún Chả Đắc Kim", at(21.0301, 105.85))), false);
  assert.equal(samePlace(rec("osm", "Phở 10", at(21.03, 105.85)), rec("wikivoyage", "Pho 10 Ly Quoc Su", at(21.0301, 105.85))), false);
  assert.equal(samePlace(rec("osm", "Phở 10 Lý Quố Sư", at(21.03, 105.85)), rec("wikivoyage", "Pho 10 Ly Quoc Su", at(21.0301, 105.85))), true, "one typo");
  assert.equal(samePlace(rec("osm", "Bún Chả Ta", at(21.03, 105.85), { houseNumber: "21" }), rec("wikivoyage", "Bun Cha Ta Hanoi", at(21.0301, 105.85), { houseNumber: "21" })), true, "same house number");
  assert.equal(samePlace(rec("osm", "Little Hanoi", at(21.03, 105.85)), rec("wikivoyage", "Little Hanoi Restaurant", at(21.0301, 105.85))), true);

  const sameAddress = dedupe([
    rec("osm", "Little Hanoi", at(21.03, 105.85), { houseNumber: "16" }),
    rec("wikivoyage", "Little Hanoi", at(21.0303, 105.85), { houseNumber: "16" }),
    rec("wikivoyage", "Little Hanoi Restaurant", at(21.0301, 105.85), { houseNumber: "16" }),
  ]);
  assert.equal(sameAddress.length, 1, "the guide lists 16 Hàng Bè twice: one place");

  const twoAddresses = dedupe([
    rec("osm", "Little Hanoi", at(21.03, 105.85)),
    rec("wikivoyage", "Little Hanoi", at(21.0303, 105.85), { houseNumber: "9" }),
    rec("wikivoyage", "Little Hanoi Restaurant", at(21.0301, 105.85), { houseNumber: "16" }),
  ]);
  assert.equal(twoAddresses.length, 2);
  const place = twoAddresses.find((r) => r.source === "osm");
  assert.equal(place.provenance.length, 2, "the OSM entry took one listing…");
  assert.equal(place.nameEn, "Little Hanoi Restaurant", "…the closer one; the other stays its own place");
});

test("merge: one leftover word, branch numbers and different house numbers keep places apart", () => {
  const at = (lat, lng) => ({ lat, lng });
  const rec = (name, houseNumber = null, lat = 21.03) => ({ source: "osm", name, houseNumber, location: at(lat, 105.85) });
  const near = (name, houseNumber = null) => rec(name, houseNumber, 21.0303); // ~33 m north
  assert.equal(samePlace(rec("The Coffee House"), near("Gogi House")), false, "\"house\" alone is not a name");
  assert.equal(samePlace(rec("The King Cafe"), near("Quán Pub King Pirates")), false);
  assert.equal(samePlace(rec("Nhà hàng Hoa Sen"), near("Nhà hàng Hoa Sen 2")), false, "branch 2");
  assert.equal(samePlace(rec("Chả Cá Thăng Long", "6B"), near("Chả Cá Thăng Long", "2D")), false, "different house numbers");
  assert.equal(samePlace(rec("Nhà hàng Tầm Vị", "4"), near("Tầm Vị", "4B")), true, "4 and 4B are the same number");
  assert.equal(samePlace(rec("Bún Chả"), near("Bún Chả")), false, "a bare dish name needs < 30 m");
  assert.equal(samePlace(rec("Bún Chả"), { ...rec("Bún Chả"), location: at(21.03015, 105.85) }), true);
});

test("overpass: a 200 answer with a runtime remark is incomplete", async () => {
  const { complete } = await import("../scripts/data/sources/overpass.mjs");
  assert.equal(complete('{"elements":[]}'), true);
  assert.equal(complete('{"elements":[],"remark":"runtime error: Query timed out in \\"query\\" at line 2 after 121 seconds."}'), false);
  assert.equal(complete("<html>Error</html>"), false);
});

test("merge: no typo allowance on numbers, and OSM entries of different kinds stay apart", () => {
  const at = (lat) => ({ lat, lng: 105.85 });
  assert.equal(samePlace({ source: "osm", kind: "cafe", name: "74 Train Street", location: at(21.03) }, { source: "osm", kind: "cafe", name: "76 Train Street", location: at(21.0301) }), false);
  assert.equal(samePlace({ source: "osm", kind: "restaurant", name: "Nhà hàng Thủy Tạ", location: at(21.03) }, { source: "osm", kind: "ice_cream", name: "Kem Thủy Tạ", location: at(21.0301) }), false);
  assert.equal(samePlace({ source: "osm", kind: "cafe", name: "Railways Tuan Café", location: at(21.03) }, { source: "osm", kind: "cafe", name: "Railway Tuan Cafe", location: at(21.0301) }), true, "a letter typo is still forgiven");
});

test("merge: doubles fill each other in; branches disagree, and chains must be within 30 m", async () => {
  const { conflicts, chainKeys, CHAIN_METRES } = await import("../scripts/data/steps/merge.mjs");
  const osmAt = (name, lat, extra = {}) => ({ source: "osm", kind: "cafe", name, location: { lat, lng: 105.85 }, ...extra });
  // a double: one side has the address, the other is bare
  assert.equal(conflicts(osmAt("Bánh Mì 25", 21.03, { phone: "+84977668895", street: "Hàng Cá" }), osmAt("Bánh Mì 25", 21.0301, { phone: "+84 97 766 88 95" })), false);
  assert.equal(conflicts(osmAt("X", 21.03, { street: "Phố Hoàng Cầu" }), osmAt("X", 21.0301, { street: "Hoàng Cầu" })), false, "Phố is not part of the name");
  // branches: values disagree
  assert.equal(conflicts(osmAt("X", 21.03, { street: "Tràng Tiền" }), osmAt("X", 21.0301, { street: "Hàng Bài" })), true);
  assert.equal(conflicts(osmAt("X", 21.03, { phone: "0911 111 111" }), osmAt("X", 21.0301, { phone: "0922 222 222" })), true);
  assert.equal(conflicts(osmAt("X", 21.03, { phone: "0911 111 111" }), { source: "wikivoyage", name: "X", phone: "0922 222 222" }), false, "Wikivoyage phones may be old");

  const chains = chainKeys([osmAt("Highlands Coffee", 21.0), osmAt("Highlands Coffee", 21.01), osmAt("Highlands Coffee", 21.02), osmAt("Pizza Hut", 21.0, { brand: "Pizza Hut" }), osmAt("Quán Nhỏ", 21.0)]);
  assert.deepEqual([...chains].sort(), ["highlands", "pizza hut"]);
  const metresNorth = (m) => 21.03 + m / 111320;
  assert.equal(CHAIN_METRES, 30);
  assert.equal(samePlace(osmAt("Pizza Hut", 21.03), osmAt("Pizza Hut", metresNorth(33)), chains), false, "33 m: may be two branches");
  assert.equal(samePlace(osmAt("Highlands Coffee", 21.03), osmAt("Highlands Coffee", metresNorth(22)), chains), true, "22 m: one shop drawn twice");
  assert.equal(samePlace(osmAt("Cà phê Tháng Năm", 21.03), osmAt("Cà phê Tháng Năm", metresNorth(60)), chains), true, "not a chain: 100 m still applies");
});

test("merge: the same house number lifts the chain limit", () => {
  const chains = new Set(["van"]);
  const a = { source: "osm", kind: "cafe", name: "Cà Phê Vân", houseNumber: "104D", location: { lat: 21.03, lng: 105.85 } };
  const b = { ...a, location: { lat: 21.03 + 67 / 111320, lng: 105.85 } };
  assert.equal(samePlace(a, b, chains), true, "same address, 67 m");
  assert.equal(samePlace(a, { ...b, houseNumber: null }, chains), false, "no shared address: chain limit applies");
});
