#!/usr/bin/env node
/**
 * Hanoi Footsteps sights: the 15 places of scripts/data/sights/seed.json, with their facts from
 * open sources.
 *
 *   npm run data:sights                 use raw copies under 7 days old, fetch the rest
 *   npm run data:sights -- --fresh      fetch everything again
 *   npm run data:sights -- --offline    never fetch
 *
 * Each fact comes from the first source that has it:
 *   hours      the sight's own website (seed "official") → OpenStreetMap → open all day for a
 *              public lake, bridge or street → Wikivoyage → hand-written (unverified)
 *   ticket     own website → free for a public place → Wikivoyage ("free", "40,000 dong") →
 *              hand-written (unverified)
 *   location   Wikidata → OpenStreetMap → hand-written
 *   website    own website → Wikidata → OpenStreetMap
 * Names, category, visit length, summary and tips are our own writing, kept from the seed.
 * See docs/data-pipeline-footsteps.md.
 */
import { readFile, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";

import * as wikidata from "./sources/wikidata.mjs";
import * as osmSights from "./sources/osm-sights.mjs";
import * as wikivoyage from "./sources/wikivoyage-sights.mjs";
import { parseOpeningHours, fromEnglish } from "./steps/opening-hours.mjs";
import { raw, ROOT, today } from "./lib/raw.mjs";

const SEED = join(ROOT, "scripts/data/sights/seed.json");
const OUT = join(ROOT, "sites/tours/data/places.json");
const ALL_DAY = "Mo-Su 00:00-24:00";
/** Hà Nội, roughly: a sight outside this is a wrong coordinate. */
const HANOI = { south: 20.9, west: 105.7, north: 21.15, east: 106.0 };

/** "Free" → 0; "Adult 40,000 dong; …" → 40000; anything else → null. */
export function ticketFrom(text) {
  if (!text) return null;
  if (/^\s*(free|no charge|no fee)\b/i.test(text)) return 0;
  // "Camera passes are an extra 20,000 dong" is not the ticket: skip clauses about extras.
  for (const clause of text.split(/[;,.]\s/)) {
    if (/\b(camera|extra|parking|guide|audio|locker)\b/i.test(clause)) continue;
    // \b does not work after "đ" (not an ASCII letter): end on anything but a letter.
    const m = clause.match(/(\d{1,3}(?:[.,]\d{3})+|\d{4,})\s*(?:dong|đồng|đ|₫|vnd)(?!\p{L})/iu);
    if (m) return Number(m[1].replace(/[.,]/g, ""));
  }
  return null;
}

const hoursOf = (text, { english = false } = {}) => (text ? parseOpeningHours(english ? fromEnglish(text) : text, { additive: english }) : null);

/** The licence of the page a sight's setting was checked on. */
const SETTING_LICENSES = { Wikipedia: "CC-BY-SA-4.0", Wikidata: "CC0-1.0", Wikivoyage: "CC-BY-SA-4.0" };

/**
 * One sight from the seed and what the sources say about it.
 * → { item, checked: { hours, ticket, location } } where each checked value names the source.
 */
export function buildSight(seed, { wikidata: wd, osm, wikivoyage: wv }) {
  const official = seed.official ?? null;
  const data = seed.wikidata ? wd.get(seed.wikidata) ?? null : null;
  const elements = osmSights.elementsFor(osm, seed);
  const listing = wikivoyage.listingFor(wv.listings, seed);
  const sources = [];
  const use = (name, url, license, field) => {
    const known = sources.find((s) => s.url === url);
    if (known) { if (!known.fields.includes(field)) known.fields.push(field); } else sources.push({ name, url, license, fields: [field] });
  };

  // hours
  let hours = null, hoursText = null, hoursFrom = "hand-written";
  // The seed can set aside a source it found wrong, with its reason ("skip": {"osm-hours": "…"}).
  const skip = seed.skip ?? {};
  const osmHours = skip["osm-hours"] ? null : elements.find((e) => e.openingHours);
  if (official?.hours) {
    hours = hoursOf(official.hours); hoursText = official.hours; hoursFrom = "official";
    use("Official website", official.url, "facts", "hours");
  } else if (osmHours && hoursOf(osmHours.openingHours)) {
    hours = hoursOf(osmHours.openingHours); hoursText = osmHours.openingHours; hoursFrom = "OpenStreetMap";
    use("OpenStreetMap", osmHours.url, osmSights.LICENSE, "hours");
  } else if (seed.openSpace) {
    // Before Wikivoyage: its listing for a lake may give the hours of the temple on it.
    hours = hoursOf(ALL_DAY); hoursText = "Open all day (a public place)"; hoursFrom = "public place";
  } else if (listing?.hoursText && hoursOf(listing.hoursText, { english: true })) {
    hours = hoursOf(listing.hoursText, { english: true }); hoursText = listing.hoursText; hoursFrom = "Wikivoyage";
    use("Wikivoyage", wv.url, wikivoyage.LICENSE, "hours");
  } else {
    hours = seed.handWritten.hours;
  }

  // ticket
  let ticket = null, ticketText = null, ticketFrom_ = "hand-written";
  const wvTicket = ticketFrom(listing?.priceText);
  if (official && official.ticket != null) {
    ticket = official.ticket; ticketText = official.ticketText ?? null; ticketFrom_ = "official";
    use("Official website", official.url, "facts", "ticket");
  } else if (seed.openSpace) {
    ticket = 0; ticketFrom_ = "public place";
  } else if (wvTicket != null) {
    ticket = wvTicket; ticketText = listing.priceText; ticketFrom_ = "Wikivoyage";
    use("Wikivoyage", wv.url, wikivoyage.LICENSE, "ticket");
  } else {
    ticket = seed.handWritten.ticket;
  }

  // location and website
  let location = seed.handWritten.location, locationFrom = "hand-written";
  const osmPlace = elements.find((e) => e.location);
  if (data?.location) {
    location = data.location; locationFrom = "Wikidata";
    use("Wikidata", data.url, wikidata.LICENSE, "location");
  } else if (osmPlace) {
    location = osmPlace.location; locationFrom = "OpenStreetMap";
    use("OpenStreetMap", osmPlace.url, osmSights.LICENSE, "location");
  }
  const website = official?.url ?? data?.website ?? elements.find((e) => e.website)?.website ?? null;

  // setting: typed by hand in the seed, with the page it was checked on.
  if (seed.settingSource) use(seed.settingSource.name, seed.settingSource.url, SETTING_LICENSES[seed.settingSource.name] ?? "facts", "setting");

  const checked = { hours: hoursFrom, ticket: ticketFrom_, location: locationFrom };
  const item = {
    id: seed.id,
    name: seed.name,
    nameVi: seed.nameVi,
    category: seed.category,
    location,
    address: seed.address,
    summary: seed.summary,
    hours,
    hoursText,
    ticket,
    ticketText,
    minutes: seed.minutes,
    setting: seed.setting ?? null,
    ...(seed.settingNote ? { settingNote: seed.settingNote } : {}),
    tips: seed.tips,
    website,
    wikidata: seed.wikidata ?? null,
    verified: hoursFrom !== "hand-written" && ticketFrom_ !== "hand-written" && locationFrom !== "hand-written",
    checked,
    checkedAt: official?.checkedAt ?? null,
    sources,
  };
  return { item, checked };
}

/** Problems that stop the build: a wrong shape or a place outside Hà Nội. */
export function problems(item) {
  const out = [];
  const { lat, lng } = item.location ?? {};
  if (!(lat > HANOI.south && lat < HANOI.north && lng > HANOI.west && lng < HANOI.east)) out.push("location outside Hà Nội");
  if (!item.hours || typeof item.hours !== "object") out.push("no hours");
  if (!Number.isInteger(item.ticket) || item.ticket < 0) out.push("ticket is not a whole number of đồng");
  if (!["indoor", "outdoor"].includes(item.setting)) out.push("setting is not indoor or outdoor");
  for (const window of Object.values(item.hours ?? {}).flatMap((v) => (Array.isArray(v) ? v : Object.values(v ?? {}).flat()))) {
    if (!Array.isArray(window) || !/^\d\d:\d\d$/.test(window[0]) || !/^\d\d:\d\d$/.test(window[1])) { out.push("hours window is not [HH:MM, HH:MM]"); break; }
  }
  return out;
}

async function main() {
  const argv = process.argv.slice(2);
  const opts = { fresh: argv.includes("--fresh"), offline: argv.includes("--offline"), log: console.log };
  const { sights } = JSON.parse(await readFile(SEED, "utf8"));
  const ids = sights.map((s) => s.wikidata).filter(Boolean);
  const osmRefs = sights.flatMap((s) => s.osm ?? []);

  const wd = await raw({ name: wikidata.name, fetch: wikidata.fetcher(ids) }, opts);
  const os = await raw({ name: osmSights.name, fetch: osmSights.fetcher(ids, osmRefs) }, opts);
  const wv = await raw({ name: wikivoyage.name, fetch: wikivoyage.fetch }, opts);
  const sources = { wikidata: wikidata.parse(wd.text), osm: osmSights.parse(os.text), wikivoyage: wikivoyage.parse(wv.text) };

  const built = sights.map((seed) => buildSight(seed, sources));
  const bad = built.flatMap(({ item }) => problems(item).map((p) => `${item.id}: ${p}`));
  if (bad.length) throw new Error(`not written:\n  ${bad.join("\n  ")}`);

  const output = {
    source: {
      name: "Wikidata, OpenStreetMap, Wikivoyage and the sights' own websites",
      sample: false,
      license: "ODbL-1.0",
      fetchedAt: [wd.date, os.date, wv.date].sort()[0],
      attribution: [
        { name: "Wikidata", text: "Wikidata", license: wikidata.LICENSE, url: "https://www.wikidata.org", fetchedAt: wd.date },
        { name: "OpenStreetMap", text: "© OpenStreetMap contributors", license: osmSights.LICENSE, url: "https://www.openstreetmap.org/copyright", fetchedAt: os.date },
        { name: "Wikivoyage", text: "Wikivoyage contributors, Hanoi (See, Do)", license: wikivoyage.LICENSE, url: sources.wikivoyage.url, fetchedAt: wv.date },
      ],
      note: "Real places, built by scripts/data/sights.mjs. Hours and tickets read on a sight's own website say so in 'checked' with the day we read them; 'verified: false' means part of it is still our own note. Hours change: check before you go.",
    },
    items: built.map(({ item }) => item),
  };
  await writeFile(OUT, `${JSON.stringify(output, null, 1)}\n`);

  const count = (field) => Object.entries(built.reduce((n, { checked }) => ({ ...n, [checked[field]]: (n[checked[field]] ?? 0) + 1 }), {})).map(([k, v]) => `${k} ${v}`).join(" · ");
  console.log("\n── report ──────────────────────────────────────────");
  console.log(`written     ${built.length} sights → ${relative(ROOT, OUT)} (${today()})`);
  console.log(`hours       ${count("hours")}`);
  console.log(`ticket      ${count("ticket")}`);
  console.log(`location    ${count("location")}`);
  console.log(`verified    ${built.filter(({ item }) => item.verified).length}/${built.length}; not yet: ${built.filter(({ item }) => !item.verified).map(({ item, checked }) => `${item.id} (${Object.entries(checked).filter(([, v]) => v === "hand-written").map(([k]) => k).join(", ")})`).join(", ") || "none"}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(`\n✗ ${error.message}`);
    process.exit(1);
  });
}
