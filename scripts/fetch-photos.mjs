#!/usr/bin/env node
// Fetches freely licensed photos from Wikimedia Commons for one site, as listed in
// scripts/photo-sources.mjs: the lead image of a Wikipedia article (or a named file), kept
// only under a free licence. Writes sites/<site>/<dir>/<id>.jpg and sites/<site>/data/photos.json
// with each photo's credit. On macOS it also shrinks them with sips.
//
//   node scripts/fetch-photos.mjs tours            fetch what's missing
//   node scripts/fetch-photos.mjs eats --force     fetch everything again
//   node scripts/fetch-photos.mjs eats --only=a,b  fetch these ids again
import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { PHOTO_SOURCES } from "./photo-sources.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE_KEY = process.argv[2];
const CONFIG = PHOTO_SOURCES[SITE_KEY];
if (!CONFIG) {
  console.error(`Usage: node scripts/fetch-photos.mjs <${Object.keys(PHOTO_SOURCES).join("|")}> [--force] [--only=id,id]`);
  process.exit(1);
}
const SITE = path.join(ROOT, "sites", SITE_KEY);
const OUT_DIR = path.join(SITE, CONFIG.dir);
const OUT_JSON = path.join(SITE, "data/photos.json");
const ARTICLES = CONFIG.articles;
const FILES = CONFIG.files;
const WIDTH = 1280;
const HEADERS = { "User-Agent": "HanoiTripPhotoFetcher/0.1 (static travel demo; one request at a time)" };
const FREE = /^(cc0|cc by(-sa)?( \d\.\d)?|public domain|pd)/i;

/** Smaller files for phones: JPEG, longest side 1100 px. Skipped where sips isn't there. */
function shrink(file) {
  try {
    execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "55", "-Z", "1100", file, "--out", file], { stdio: "ignore" });
  } catch {
    // not macOS: keep the original size
  }
}

/** GET with polite retries: Wikimedia answers 429 when asked too fast. */
async function get(url, tries = 5) {
  for (let attempt = 1; ; attempt += 1) {
    const response = await fetch(url, { headers: HEADERS });
    if (response.status !== 429 || attempt >= tries) return response;
    const seconds = Number(response.headers.get("retry-after")) || 5 * attempt;
    await wait(seconds * 1000);
  }
}

const api = async (host, params) => {
  const url = `https://${host}/w/api.php?${new URLSearchParams({ format: "json", formatversion: "2", maxlag: "5", ...params })}`;
  const response = await get(url);
  if (!response.ok) throw new Error(`${host} answered ${response.status}`);
  return response.json();
};
const text = (html = "") => html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function leadImage(title) {
  const data = await api("en.wikipedia.org", { action: "query", prop: "pageimages", piprop: "name", titles: title, redirects: "1" });
  return data.query?.pages?.[0]?.pageimage ?? null;
}

async function fileInfo(name) {
  const data = await api("commons.wikimedia.org", { action: "query", prop: "imageinfo", titles: `File:${name}`, iiprop: "url|extmetadata|size", iiurlwidth: String(WIDTH) });
  const info = data.query?.pages?.[0]?.imageinfo?.[0];
  if (!info) return null;
  const meta = info.extmetadata ?? {};
  return {
    thumb: info.thumburl, page: info.descriptionurl,
    width: info.thumbwidth, height: info.thumbheight,
    title: text(meta.ObjectName?.value) || name.replace(/\.[a-z]+$/i, "").replace(/_/g, " "),
    artist: text(meta.Artist?.value) || "Unknown",
    license: text(meta.LicenseShortName?.value),
    licenseUrl: meta.LicenseUrl?.value ?? "",
  };
}

async function main() {
  const force = process.argv.includes("--force");
  const only = (process.argv.find((a) => a.startsWith("--only="))?.slice(7) ?? "").split(",").filter(Boolean);
  await fs.mkdir(OUT_DIR, { recursive: true });
  const previous = await fs.readFile(OUT_JSON, "utf8").then(JSON.parse).catch(() => ({ items: [] }));
  const items = [];
  for (const [id, article] of Object.entries(ARTICLES)) {
    const file = `${CONFIG.dir}/${id}.jpg`;
    const kept = previous.items.find((p) => p.id === id);
    if (kept && !force && !only.includes(id) && await fs.stat(path.join(SITE, file)).catch(() => null)) { items.push(kept); continue; }
    try {
      const name = FILES[id] ?? await leadImage(article);
      if (!name) { console.log(`- ${id}: no lead image on "${article}"`); continue; }
      const info = await fileInfo(name);
      if (!info?.thumb) { console.log(`- ${id}: no file info for ${name}`); continue; }
      if (!FREE.test(info.license)) { console.log(`- ${id}: skipped, licence "${info.license}"`); continue; }
      const image = await get(info.thumb);
      if (!image.ok) { console.log(`- ${id}: download failed (${image.status})`); continue; }
      await fs.writeFile(path.join(SITE, file), Buffer.from(await image.arrayBuffer()));
      shrink(path.join(SITE, file));
      items.push({ id, src: file, width: info.width, height: info.height, title: info.title, artist: info.artist, license: info.license, licenseUrl: info.licenseUrl, page: info.page });
      console.log(`+ ${id}: ${info.license} · ${info.artist}`);
    } catch (error) {
      console.log(`- ${id}: ${error.message}`);
    }
    await wait(1500);
  }
  const dataset = {
    source: {
      name: "Wikimedia Commons", url: "https://commons.wikimedia.org/", license: "Per photo (see items)",
      fetchedAt: new Date().toISOString().slice(0, 10), sample: false,
      note: CONFIG.note,
    },
    items,
  };
  await fs.writeFile(OUT_JSON, `${JSON.stringify(dataset, null, 2)}\n`);
  console.log(`${items.length}/${Object.keys(ARTICLES).length} photos → ${path.relative(ROOT, OUT_JSON)}`);
}

main();
