#!/usr/bin/env node
/**
 * Hanoi Eats data pipeline: real places to eat and drink from OpenStreetMap and Wikivoyage.
 *
 *   npm run data                       use raw copies under 7 days old, fetch the rest
 *   npm run data -- --fresh            fetch everything again
 *   npm run data -- --offline          never fetch; use whatever raw copies exist
 *   npm run data -- --only=osm         leave a source out (here: Wikivoyage)
 *   npm run data -- --out=data/build/eateries.json
 *
 * Steps: fetch → keep raw copy (data/raw/) → parse → filter → merge doubles → normalize →
 * validate → write { source, items } and print a report. See docs/data-pipeline.md.
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import * as osm from "./sources/osm.mjs";
import * as districts from "./sources/osm-districts.mjs";
import * as osmStreets from "./sources/osm-streets.mjs";
import * as wikivoyage from "./sources/wikivoyage.mjs";
import { filter, confirmed, CONFIRMED_SINCE } from "./steps/filter.mjs";
import { dedupe } from "./steps/merge.mjs";
import { areaLocator } from "./steps/area.mjs";
import { normalize } from "./steps/normalize.mjs";
import { validate } from "./steps/validate.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const RAW_DIR = join(ROOT, "data/raw");
const MAX_AGE_DAYS = 7;
const SOURCES = { osm, wikivoyage };

function options(argv) {
  const get = (name) => argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
  return {
    fresh: argv.includes("--fresh"),
    offline: argv.includes("--offline"),
    only: get("only")?.split(",") ?? Object.keys(SOURCES),
    out: resolve(ROOT, get("out") ?? "sites/eats/data/eateries.json"),
  };
}

const log = (...args) => console.log(...args);
const today = () => new Date().toISOString().slice(0, 10);

/** The newest data/raw/<name>-YYYY-MM-DD.json → { file, date, ageDays } or null. */
async function newestRaw(name) {
  if (!existsSync(RAW_DIR)) return null;
  const files = (await readdir(RAW_DIR)).filter((f) => new RegExp(`^${name}-\\d{4}-\\d{2}-\\d{2}\\.json$`).test(f)).sort();
  if (!files.length) return null;
  const file = files.at(-1);
  const date = file.slice(name.length + 1, -5);
  return { file: join(RAW_DIR, file), date, ageDays: (Date.now() - Date.parse(date)) / 86400000 };
}

/** Raw text for a source: a recent copy, else a fresh fetch (saved), else an old copy. */
async function raw(source, opts) {
  const cached = await newestRaw(source.name);
  if (cached && (opts.offline || (!opts.fresh && cached.ageDays < MAX_AGE_DAYS))) {
    log(`· ${source.name}: raw copy from ${cached.date}`);
    return { text: await readFile(cached.file, "utf8"), date: cached.date };
  }
  if (opts.offline) throw new Error(`${source.name}: no raw copy in data/raw and --offline was given`);
  log(`· ${source.name}: fetching…`);
  try {
    const text = await source.fetch({ log });
    await mkdir(RAW_DIR, { recursive: true });
    const file = join(RAW_DIR, `${source.name}-${today()}.json`);
    await writeFile(file, text);
    log(`  saved ${relative(ROOT, file)} (${(text.length / 1024).toFixed(0)} KB)`);
    return { text, date: today() };
  } catch (error) {
    if (!cached) throw error;
    log(`  fetch failed, using the copy from ${cached.date}: ${error.message.split("\n")[0]}`);
    return { text: await readFile(cached.file, "utf8"), date: cached.date };
  }
}

async function previousItems(file) {
  try {
    const data = JSON.parse(await readFile(file, "utf8"));
    return data.source?.sample ? null : data.items;
  } catch {
    return null;
  }
}

function count(items, key) {
  const counts = {};
  for (const item of items) counts[item[key] ?? "(none)"] = (counts[item[key] ?? "(none)"] ?? 0) + 1;
  return Object.entries(counts).sort((a, b) => b[1] - a[1]);
}

async function main() {
  const opts = options(process.argv.slice(2));
  const stats = { parsed: {}, dropped: {}, invalid: 0 };
  const fetched = {};

  // 1–3. fetch (or reuse) and parse every source
  let records = [];
  for (const key of opts.only) {
    const source = SOURCES[key];
    if (!source) throw new Error(`unknown source "${key}"; known: ${Object.keys(SOURCES).join(", ")}`);
    const { text, date } = await raw(source, opts);
    const parsed = source.parse(text);
    stats.parsed[key] = parsed.length;
    fetched[key] = { date, revid: key === "wikivoyage" ? JSON.parse(text).revid : undefined };
    records.push(...parsed);
  }

  let boundaries = [];
  try {
    const { text, date } = await raw(districts, opts);
    boundaries = districts.parse(text);
    fetched.districts = { date };
  } catch (error) {
    log(`  ! district boundaries unavailable, "district" stays null: ${error.message.split("\n")[0]}`);
  }

  let streets = [];
  if (opts.only.includes("osm")) {
    try {
      const { text, date } = await raw(osmStreets, opts);
      streets = osmStreets.parse(text);
      fetched.streets = { date };
    } catch (error) {
      log(`  ! street names unavailable, addresses keep their spelling and "nearStreet" stays null: ${error.message.split("\n")[0]}`);
    }
  }

  // 4. filter: everything with a name and coordinates that is not marked closed
  const { kept, dropped } = filter(records);
  stats.dropped = dropped;

  // 5. merge doubles, 6. normalize, 7. validate
  const { kept: merged, dropped: unchecked } = confirmed(dedupe(kept));
  if (unchecked) stats.dropped[`osm: bare and untouched since before ${CONFIRMED_SINCE}`] = unchecked;
  const locate = areaLocator(boundaries);
  const addresses = { streets, districts: boundaries.map((d) => d.name) };
  const schema = JSON.parse(await readFile(new URL("./schema/eatery.schema.json", import.meta.url), "utf8"));
  const items = [];
  const problems = [];
  for (const record of merged) {
    const item = normalize(record, { locate, addresses });
    const errors = validate(item, schema);
    if (errors.length) { stats.invalid++; problems.push(`${item.id}: ${errors.join("; ")}`); } else items.push(item);
  }
  items.sort((a, b) => a.id.localeCompare(b.id));

  // 8–9. write with provenance
  const previous = await previousItems(opts.out);
  const fetchedAt = Object.values(fetched).map((f) => f.date).sort()[0] ?? today();
  const output = {
    source: {
      name: "OpenStreetMap and Wikivoyage",
      sample: false,
      license: "ODbL-1.0",
      fetchedAt,
      attribution: [
        { name: "OpenStreetMap", text: "© OpenStreetMap contributors", license: "ODbL-1.0", url: "https://www.openstreetmap.org/copyright", fetchedAt: fetched.osm?.date ?? null },
        ...(fetched.wikivoyage ? [{ name: "Wikivoyage", text: "Wikivoyage contributors, Hanoi (Eat, Drink)", license: "CC-BY-SA-4.0", url: `https://en.wikivoyage.org/w/index.php?title=Hanoi&oldid=${fetched.wikivoyage.revid}`, fetchedAt: fetched.wikivoyage.date }] : []),
      ],
      note: "Real places, built by scripts/data/run.mjs. Values a source does not give are null, never guessed. Places close or change hours: check before you go.",
    },
    items,
  };
  await mkdir(dirname(opts.out), { recursive: true });
  // one place per line: small to download, and a data change shows as a one-line diff
  const body = `{"source":${JSON.stringify(output.source, null, 1)},\n"items":[\n${items.map((i) => JSON.stringify(i)).join(",\n")}\n]}\n`;
  await writeFile(opts.out, body);

  // report
  const wvJoined = merged.filter((r) => r.provenance.some((p) => p.name === "OpenStreetMap")).reduce((n, r) => n + r.provenance.filter((p) => p.name === "Wikivoyage").length, 0);
  const osmDoubles = merged.reduce((n, r) => n + Math.max(0, r.provenance.filter((p) => p.name === "OpenStreetMap").length - 1), 0);
  log("\n── report ──────────────────────────────────────────");
  log(`parsed      ${Object.entries(stats.parsed).map(([k, v]) => `${k} ${v}`).join(" · ")}`);
  log(`dropped     ${Object.entries(stats.dropped).map(([k, v]) => `${k} ${v}`).join(" · ") || "none"}`);
  log(`merged      Wikivoyage listings joined to OSM places ${wvJoined} · OSM doubles folded ${osmDoubles}`);
  log(`invalid     ${stats.invalid}${problems.length ? "\n  " + problems.slice(0, 10).join("\n  ") : ""}`);
  log(`written     ${items.length} places → ${relative(ROOT, opts.out)}`);
  log(`hours       read ${items.filter((i) => i.hours).length} · text kept but not read ${items.filter((i) => i.hoursText && !i.hours).length} · none ${items.filter((i) => !i.hoursText).length}`);
  log(`address     ${items.filter((i) => i.address).length} with one · near a named street ${items.filter((i) => i.nearStreet).length} · neither ${items.filter((i) => !i.address && !i.nearStreet).length}`);
  log(`price       ${items.filter((i) => i.priceLevel).length} with a level · summary ${items.filter((i) => i.summary).length}`);
  log(`cuisine     ${count(items, "cuisine").map(([k, v]) => `${k} ${v}`).join(" · ")}`);
  log(`area        ${count(items, "area").map(([k, v]) => `${k} ${v}`).join(" · ")}`);
  if (previous) {
    const before = new Map(previous.map((i) => [i.id, i]));
    const after = new Set(items.map((i) => i.id));
    const added = items.filter((i) => !before.has(i.id)).length;
    const gone = previous.filter((i) => !after.has(i.id)).length;
    const hoursChanged = items.filter((i) => before.has(i.id) && before.get(i.id).hoursText !== i.hoursText).length;
    log(`vs before   +${added} new · −${gone} gone · ${hoursChanged} changed hours`);
  }
}

main().catch((error) => {
  console.error(`\n✗ ${error.message}`);
  process.exit(1);
});
