// The Footsteps sights pipeline: each fact from the first source that has it, with offline fixtures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildSight, problems, ticketFrom } from "../scripts/data/sights.mjs";
import * as wikidata from "../scripts/data/sources/wikidata.mjs";
import * as osmSights from "../scripts/data/sources/osm-sights.mjs";
import * as wikivoyage from "../scripts/data/sources/wikivoyage-sights.mjs";

const WIKIDATA = wikidata.parse({ entities: {
  Q1: { labels: { en: { value: "Temple" }, vi: { value: "Đền" } }, claims: {
    P625: [{ rank: "normal", mainsnak: { datavalue: { value: { latitude: 21.028612, longitude: 105.835561 } } } }],
    P856: [{ rank: "normal", mainsnak: { datavalue: { value: "https://temple.example" } } }] }, sitelinks: { enwiki: { title: "Temple" } } },
  Q2: { labels: { en: { value: "Lake" } }, claims: {} },
  Q9: { id: "Q9", missing: "" },
} });

const OSM = osmSights.parse({ elements: [
  { type: "way", id: 1, center: { lat: 21.03, lon: 105.84 }, tags: { wikidata: "Q1", name: "Đền", opening_hours: "Tu-Su 08:00-17:00" }, timestamp: "2025-03-01T00:00:00Z", user: "x" },
  { type: "way", id: 2, center: { lat: 21.031, lon: 105.841 }, tags: { wikidata: "Q1", name: "Đền (gate)" } },
  { type: "way", id: 3, center: { lat: 21.04, lon: 105.85 }, tags: { wikidata: "Q3", opening_hours: "Mo-Fr 07:00-18:00" } },
] });

const WIKIVOYAGE = wikivoyage.parse({ page: "Hanoi", revid: 7, sections: {
  See: "{{see | name=Temple | wikidata=Q1 | hours=Daily 08:00-18:00 | price=Adult 30,000 dong; students half | content=Old.}}\n"
     + "{{see | name=Water Puppet Theatre | price=Camera passes are an extra 20,000 dong }}\n"
     + "{{see | name=Museum | wikidata=Q4 | hours=Tue-Sun 08:30-17:30 | price=40,000 dong for foreigners, extra 50,000 dong for a camera }}",
  Do: "{{do | name=Mausoleum | wikidata=Q5 | price=Free }}",
} });

const SOURCES = { wikidata: WIKIDATA, osm: OSM, wikivoyage: WIKIVOYAGE };
const seed = (extra) => ({
  id: "x", name: "X", nameVi: "X", category: "History", address: "Hoàn Kiếm", minutes: 30, setting: "outdoor", summary: "s", tips: [],
  handWritten: { hours: { default: [["09:00", "10:00"]] }, ticket: 1000, location: { lat: 21.0, lng: 105.8 } },
  ...extra,
});

test("data sights: the sources are read into plain records", () => {
  assert.deepEqual(WIKIDATA.get("Q1").location, { lat: 21.02861, lng: 105.83556 });
  assert.equal(WIKIDATA.get("Q1").website, "https://temple.example");
  assert.equal(WIKIDATA.get("Q1").wikipedia.en, "Temple");
  assert.equal(WIKIDATA.get("Q2").location, null);
  assert.equal(WIKIDATA.has("Q9"), false, "a missing entity is left out");
  assert.equal(OSM[0].openingHours, "Tu-Su 08:00-17:00");
  assert.equal(OSM[0].lastedit, "2025-03-01");
  assert.equal(OSM[0].url, "https://www.openstreetmap.org/way/1");
  assert.equal(WIKIVOYAGE.listings.length, 4);
  assert.equal(wikivoyage.listingFor(WIKIVOYAGE.listings, { wikidata: "Q1" }).name, "Temple");
  assert.equal(wikivoyage.listingFor(WIKIVOYAGE.listings, { wikidata: "Q404", wikivoyage: "water puppet theatre" }).name, "Water Puppet Theatre");
  assert.equal(osmSights.elementsFor(OSM, { wikidata: "Q1" })[0].ref, "way/1", "the element with hours comes first");
  assert.match(osmSights.query(["Q1", "Q2"], ["node/5"]), /"wikidata"~"\^\(Q1\|Q2\)\$"[\s\S]*node\(5\);/);
});

test("data sights: a ticket is read from a price, never from an extra", () => {
  assert.equal(ticketFrom("Free"), 0);
  assert.equal(ticketFrom("Adult 30,000 dong; student 15,000 dong"), 30000);
  assert.equal(ticketFrom("70.000 đ"), 70000);
  assert.equal(ticketFrom("Camera passes are an extra 20,000 dong"), null);
  assert.equal(ticketFrom("40,000 dong for foreigners, extra 50,000 dong for a camera"), 40000);
  assert.equal(ticketFrom("Park is free; 30,000 dong admission to the temple"), 30000, "only the start says free");
  assert.equal(ticketFrom(null), null);
});

test("data sights: the sight's own website wins, then OpenStreetMap, then Wikivoyage", () => {
  const official = { hours: "Mo-Su 08:00-17:00", ticket: 70000, ticketText: "70,000 ₫", url: "https://temple.example/ve", checkedAt: "2026-12-21" };
  const own = buildSight(seed({ wikidata: "Q1", official }), SOURCES).item;
  assert.deepEqual(own.checked, { hours: "official", ticket: "official", location: "Wikidata" });
  assert.equal(own.ticket, 70000);
  assert.deepEqual(own.hours.mon, [["08:00", "17:00"]]);
  assert.equal(own.verified, true);
  assert.equal(own.checkedAt, "2026-12-21");
  assert.equal(own.website, "https://temple.example/ve");
  assert.deepEqual(own.sources.find((s) => s.name === "Official website").fields, ["hours", "ticket"]);

  const open = buildSight(seed({ wikidata: "Q1" }), SOURCES).item;
  assert.deepEqual(open.checked, { hours: "OpenStreetMap", ticket: "Wikivoyage", location: "Wikidata" });
  assert.deepEqual(open.hours.mon, [], "OSM says closed on Mondays");
  assert.equal(open.ticket, 30000);
  assert.equal(open.website, "https://temple.example", "from Wikidata");

  const museum = buildSight(seed({ wikidata: "Q4" }), SOURCES).item;
  assert.equal(museum.checked.hours, "Wikivoyage");
  assert.deepEqual(museum.hours.mon, []);
  assert.deepEqual(museum.hours.tue, [["08:30", "17:30"]]);
  assert.equal(museum.ticket, 40000);
});

test("data sights: a public place is open all day and free; anything else unknown stays ours, unverified", () => {
  const lake = buildSight(seed({ wikidata: "Q2", openSpace: true, wikivoyage: "Temple" }), SOURCES).item;
  assert.deepEqual(lake.checked, { hours: "public place", ticket: "public place", location: "hand-written" });
  assert.equal(lake.ticket, 0, "a lake is free even when a listing names a temple's price");
  assert.deepEqual(lake.hours.sun, [["00:00", "24:00"]]);
  assert.equal(lake.verified, false, "its location is still ours");

  const nothing = buildSight(seed({}), SOURCES).item;
  assert.deepEqual(nothing.checked, { hours: "hand-written", ticket: "hand-written", location: "hand-written" });
  assert.deepEqual(nothing.hours, { default: [["09:00", "10:00"]] });
  assert.equal(nothing.ticket, 1000);
  assert.equal(nothing.verified, false);
  assert.deepEqual(nothing.sources, []);
});

test("data sights: the seed can set aside a source it found wrong", () => {
  const kept = buildSight(seed({ wikidata: "Q3" }), SOURCES).item;
  assert.equal(kept.checked.hours, "OpenStreetMap");
  const skipped = buildSight(seed({ wikidata: "Q3", skip: { "osm-hours": "weekends missing" } }), SOURCES).item;
  assert.equal(skipped.checked.hours, "hand-written");
});

test("data sights: a sight outside Hà Nội or with a bad shape is not written", () => {
  const good = buildSight(seed({ wikidata: "Q1" }), SOURCES).item;
  assert.deepEqual(problems(good), []);
  assert.deepEqual(problems({ ...good, location: { lat: 10.77, lng: 106.7 } }), ["location outside Hà Nội"]);
  assert.ok(problems({ ...good, ticket: 1.5 }).includes("ticket is not a whole number of đồng"));
  assert.ok(problems({ ...good, hours: { mon: [["8", "17"]] } }).includes("hours window is not [HH:MM, HH:MM]"));
  assert.ok(problems({ ...good, setting: null }).includes("setting is not indoor or outdoor"));
});

test("data sights: the built places.json says where each fact came from", async () => {
  const { source, items } = JSON.parse(await readFile(new URL("../sites/tours/data/places.json", import.meta.url), "utf8"));
  assert.equal(items.length, 15);
  assert.equal(source.sample, false);
  assert.deepEqual(source.attribution.map((a) => a.name), ["Wikidata", "OpenStreetMap", "Wikivoyage"]);
  for (const item of items) {
    assert.deepEqual(problems(item), [], item.id);
    assert.equal(item.verified, Object.values(item.checked).every((from) => from !== "hand-written"), item.id);
    if (Object.values(item.checked).includes("official")) assert.match(item.checkedAt, /^\d{4}-\d{2}-\d{2}$/, item.id);
    for (const [field, from] of Object.entries(item.checked)) {
      if (["official", "OpenStreetMap", "Wikivoyage", "Wikidata"].includes(from)) {
        assert.ok(item.sources.some((s) => s.fields.includes(field)), `${item.id}: ${field} names its source`);
      }
    }
  }
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  assert.equal(byId["imperial-citadel"].ticket, 100000, "the citadel's own price page, from 1 Jan 2025");
  assert.equal(byId["temple-of-literature"].ticket, 70000);
  assert.equal(byId["hoa-lo-prison"].ticket, 50000);
});
