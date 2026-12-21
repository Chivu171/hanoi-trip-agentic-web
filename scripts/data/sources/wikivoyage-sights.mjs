/**
 * Wikivoyage (English) "Hanoi" page, See and Do sections (CC BY-SA 4.0): hours, price and a
 * description for each sight. Listings are matched to a sight by their wikidata= field, or by
 * a name the seed gives.
 */
import { fetchText, isJson } from "../lib/http.mjs";
import { clean, fold } from "../lib/text.mjs";
import { templates, fields, plain, PAGE } from "./wikivoyage.mjs";

export const name = "wikivoyage-sights";
export const SECTIONS = ["See", "Do"];
export const LICENSE = "CC-BY-SA-4.0";
const API = "https://en.wikivoyage.org/w/api.php";

async function api(params, options) {
  const url = `${API}?${new URLSearchParams({ format: "json", formatversion: "2", ...params })}`;
  return JSON.parse(await fetchText(url, { accept: isJson, ...options }));
}

export async function fetch(options = {}) {
  const { parse: info } = await api({ action: "parse", page: PAGE, prop: "sections|revid" }, options);
  const sections = {};
  for (const title of SECTIONS) {
    const section = info.sections.find((s) => s.level === "2" && s.line === title);
    if (!section) throw new Error(`Wikivoyage ${PAGE}: no "${title}" section`);
    const { parse: part } = await api({ action: "parse", page: PAGE, prop: "wikitext", section: section.index }, options);
    sections[title] = part.wikitext;
  }
  return JSON.stringify({ page: PAGE, revid: info.revid, sections });
}

/** raw → { revid, url, listings: [{ name, alt, wikidata, hoursText, priceText, summary, location, lastedit, ref }] } */
export function parse(raw) {
  const data = typeof raw === "string" ? JSON.parse(raw) : raw;
  const url = `https://en.wikivoyage.org/w/index.php?title=${encodeURIComponent(data.page)}&oldid=${data.revid}`;
  const listings = [];
  for (const [section, wikitext] of Object.entries(data.sections)) {
    for (const t of templates(wikitext, ["see", "do", "listing"])) {
      const f = fields(t.body);
      const listingName = plain(f.name);
      if (!listingName) continue;
      const lat = Number(f.lat), lng = Number(f.long);
      listings.push({
        name: listingName,
        alt: plain(f.alt),
        wikidata: clean(f.wikidata) || null,
        hoursText: plain(f.hours),
        priceText: plain(f.price),
        summary: plain(f.content),
        location: f.lat && f.long && !Number.isNaN(lat) && !Number.isNaN(lng) ? { lat, lng } : null,
        lastedit: clean(f.lastedit) || null,
        ref: `${data.page}#${section}/${listingName}`,
      });
    }
  }
  return { revid: data.revid, url, listings };
}

/** The listing for a sight: by Q id, else by the seed's Wikivoyage name. */
export function listingFor(listings, { wikidata, wikivoyage }) {
  if (wikidata) {
    const byId = listings.find((l) => l.wikidata === wikidata);
    if (byId) return byId;
  }
  if (!wikivoyage) return null;
  const wanted = fold(wikivoyage);
  return listings.find((l) => fold(l.name) === wanted || (l.alt && fold(l.alt) === wanted)) ?? null;
}
