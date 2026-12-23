#!/usr/bin/env node
/**
 * Hanoi Events: what is on in Hà Nội during a stay, from scripts/data/events/seed.json.
 *
 *   npm run data:events                 use a raw Wikidata copy under 7 days old, fetch the rest
 *   npm run data:events -- --fresh      fetch again
 *   npm run data:events -- --offline    never fetch
 *
 * The facts (dates, times, what closes) are typed into the seed by hand from official and
 * state-media pages, each with its link and the day it was seen: nothing is scraped. A time
 * nobody announced stays null. Venues get their point from Wikidata (CC0) when they have a Q id,
 * else the seed's hand-placed point, which says where it came from. The weekly rules (walking
 * street, night market) become one dated record per weekend in range. Writes
 * sites/events/data/events.json. See docs/agent-directory.md.
 */
import { readFile, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";

import * as wikidata from "./sources/wikidata.mjs";
import { raw, ROOT, today } from "./lib/raw.mjs";

const SEED = join(ROOT, "scripts/data/events/seed.json");
export const OUT = join(ROOT, "sites/events/data/events.json");
const DAYS = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
export const STATUSES = ["confirmed", "planned", "annual", "tradition", "recurring"];

const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const weekday = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay();

/** One record per weekend: each `from` weekday in range, ending on the next `to` weekday. */
export function expandWeekly(rule, range) {
  const out = [];
  let day = range.from;
  while (weekday(day) !== DAYS[rule.from]) day = addDays(day, 1);
  const span = (DAYS[rule.to] - DAYS[rule.from] + 7) % 7;
  for (; day <= range.to; day = addDays(day, 7)) {
    const end = addDays(day, span);
    if (end > range.to) break;
    const { from, to, startTime, endTime, ...rest } = rule;
    out.push({ ...rest, id: `${rule.id}-${day}`, start: day, end, time: startTime && endTime ? `${startTime}–${endTime}` : null });
  }
  return out;
}

/** A venue with its point: Wikidata's when it has one, else the seed's, with the source named. */
export function placeVenue(id, venue, places) {
  const found = venue.wikidata ? places.get(venue.wikidata) : null;
  if (found?.location) return { id, ...venue, location: found.location, locationSource: `Wikidata ${venue.wikidata} (CC0)` };
  return { id, ...venue, location: venue.location ?? null, locationSource: venue.location ? venue.locationSource : null };
}

/**
 * The published records from the seed and the Wikidata places (Map Q id → {location}).
 * Pure: the tests call it with a fixture.
 */
export function buildEvents(seed, { places = new Map() } = {}) {
  const venues = Object.fromEntries(Object.entries(seed.venues).map(([id, v]) => [id, placeVenue(id, v, places)]));
  const records = [...seed.events, ...seed.weekly.flatMap((rule) => expandWeekly(rule, seed.range))];
  const items = records.map((record) => {
    const venue = record.venue ? venues[record.venue] : null;
    if (record.venue && !venue) throw new Error(`${record.id}: unknown venue ${record.venue}`);
    const sources = record.sources.map((key) => {
      if (!seed.sources[key]) throw new Error(`${record.id}: unknown source ${key}`);
      return seed.sources[key];
    });
    return {
      id: record.id,
      kind: record.kind,
      name: record.name,
      nameVi: record.nameVi,
      start: record.start,
      end: record.end,
      time: record.time ?? null,
      timeNote: record.timeNote ?? null,
      venue: venue ? { id: venue.id, name: venue.name, nameVi: venue.nameVi, street: venue.street } : null,
      area: venue?.area ?? record.area ?? null,
      location: venue?.location ?? null,
      places: record.places ?? null,
      status: record.status,
      summary: record.summary,
      closes: record.closes ?? null,
      sources,
    };
  });
  items.sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
  return { range: seed.range, venues: Object.values(venues), items };
}

/** Everything wrong with built records, as sentences. Empty when fine. */
export function check(built) {
  const out = [];
  const ids = new Set();
  for (const item of built.items) {
    if (ids.has(item.id)) out.push(`${item.id}: id used twice`);
    ids.add(item.id);
    if (!STATUSES.includes(item.status)) out.push(`${item.id}: status ${item.status}`);
    if (!(item.start >= built.range.from && item.end <= built.range.to && item.start <= item.end)) out.push(`${item.id}: dates ${item.start}–${item.end} outside ${built.range.from}–${built.range.to}`);
    if (!item.sources.length || item.sources.some((s) => !/^https:\/\//.test(s.url) || !/^\d{4}-\d{2}-\d{2}$/.test(s.seen))) out.push(`${item.id}: every source needs an https url and the day it was seen`);
    if (item.time === null && !item.timeNote && item.kind !== "holiday" && item.kind !== "day-note" && item.kind !== "tradition") out.push(`${item.id}: no time and no note saying why`);
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const options = { fresh: args.includes("--fresh"), offline: args.includes("--offline"), log: (line) => console.log(line) };
  const seed = JSON.parse(await readFile(SEED, "utf8"));
  const ids = Object.values(seed.venues).map((v) => v.wikidata).filter(Boolean);
  let places = new Map();
  let placesDate = null;
  try {
    const got = await raw({ name: "wikidata-events", fetch: wikidata.fetcher(ids) }, options);
    places = wikidata.parse(got.text);
    placesDate = got.date;
  } catch (error) {
    console.log(`· Wikidata: ${error.message.split("\n")[0]}; venues keep the seed's points.`);
  }
  const built = buildEvents(seed, { places });
  const wrong = check(built);
  if (wrong.length) {
    console.error(`Refusing to write:\n- ${wrong.join("\n- ")}`);
    process.exit(1);
  }
  const out = {
    about: "What is on in Hà Nội during a stay, for Hanoi Events. Built by scripts/data/events.mjs from scripts/data/events/seed.json: do not edit by hand.",
    built: today(),
    licenses: { facts: "typed by hand from the linked pages (dates and times are facts)", venues: placesDate ? `points from Wikidata (CC0), fetched ${placesDate}` : "points from the seed" },
    ...built,
  };
  await writeFile(OUT, `${JSON.stringify(out, null, 2)}\n`);
  console.log(`Wrote ${relative(ROOT, OUT)}: ${built.items.length} records, ${built.range.from} to ${built.range.to}.`);
}
