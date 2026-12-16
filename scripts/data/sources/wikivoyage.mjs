/**
 * Wikivoyage (English) "Hanoi" page, Eat and Drink sections (CC BY-SA 4.0).
 * fetch() returns { page, revid, sections: { Eat, Drink } } as JSON text; parse(raw) turns each
 * {{eat …}} / {{drink …}} listing into a source record.
 */
import { fetchText, isJson } from "../lib/http.mjs";
import { clean, slug } from "../lib/text.mjs";

export const name = "wikivoyage";
export const PAGE = "Hanoi";
export const SECTIONS = ["Eat", "Drink"];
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

/** Finds each {{name …}} template, honouring nested {{ }} and [[ ]]. → [{ type, body, start }] */
export function templates(wikitext, names = ["eat", "drink"]) {
  const found = [];
  const opener = new RegExp(`\\{\\{\\s*(${names.join("|")})\\s*(?=\\||\\}\\})`, "gi");
  for (const match of wikitext.matchAll(opener)) {
    let depth = 0;
    for (let i = match.index; i < wikitext.length - 1; i++) {
      const pair = wikitext.slice(i, i + 2);
      if (pair === "{{") { depth++; i++; } else if (pair === "}}") {
        depth--; i++;
        if (depth === 0) { found.push({ type: match[1].toLowerCase(), body: wikitext.slice(match.index + 2, i - 1), start: match.index }); break; }
      }
    }
  }
  return found;
}

/** "eat | name=X | lat=1" → { name: "X", lat: "1" }, splitting only on top-level pipes. */
export function fields(body) {
  const parts = [];
  let depth = 0, current = "";
  for (let i = 0; i < body.length; i++) {
    const pair = body.slice(i, i + 2);
    if (pair === "{{" || pair === "[[") { depth++; current += pair; i++; continue; }
    if ((pair === "}}" || pair === "]]") && depth > 0) { depth--; current += pair; i++; continue; }
    if (body[i] === "|" && depth === 0) { parts.push(current); current = ""; continue; }
    current += body[i];
  }
  parts.push(current);
  const out = {};
  for (const part of parts.slice(1)) {
    const eq = part.indexOf("=");
    if (eq > 0) out[part.slice(0, eq).trim().toLowerCase()] = part.slice(eq + 1).trim();
  }
  return out;
}

/** Wiki markup → plain text: links keep their label, templates, refs, tags and quotes go. */
export function plain(wikitext) {
  if (!wikitext) return null;
  let s = wikitext
    .replace(/<ref[^>]*\/>/gi, "")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/\[https?:\/\/\S+\s+([^\]]*)\]/g, "$1")
    .replace(/\[https?:\/\/[^\]]*\]/g, "")
    .replace(/'{2,}/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
  while (/\{\{[^{}]*\}\}/.test(s)) s = s.replace(/\{\{[^{}]*\}\}/g, "");
  return clean(s);
}

/** The heading path above each character offset: ["Eat", "Budget", "Around the Hoan Kiem Lake"]. */
function headingAt(wikitext, offset, top) {
  const path = [top];
  for (const m of wikitext.slice(0, offset).matchAll(/^(={2,6})\s*(.*?)\s*\1\s*$/gm)) {
    const level = m[1].length; // == is 2
    path.length = Math.max(1, level - 1);
    path[level - 2] = m[2];
  }
  return path.filter(Boolean);
}

const number = (s) => (s == null || s === "" || Number.isNaN(Number(s)) ? null : Number(s));

export function parse(raw) {
  const data = typeof raw === "string" ? JSON.parse(raw) : raw;
  const pageUrl = `https://en.wikivoyage.org/w/index.php?title=${encodeURIComponent(data.page)}&oldid=${data.revid}`;
  const records = [];
  for (const [section, wikitext] of Object.entries(data.sections)) {
    for (const t of templates(wikitext)) {
      const f = fields(t.body);
      const listingName = plain(f.name);
      if (!listingName) continue;
      const lat = number(f.lat?.trim());
      const lng = number(f.long?.trim());
      const ref = `${data.page}#${section}/${listingName}`;
      records.push({
        source: "wikivoyage",
        ref,
        id: `wv-${slug(listingName)}`,
        name: listingName,
        nameEn: null,
        kind: t.type === "drink" ? "drink" : "eat",
        cuisineTags: [],
        location: lat == null || lng == null ? null : { lat, lng },
        address: plain(f.address),
        houseNumber: plain(f.address)?.match(/^(\d+[A-Za-z]?)\b/)?.[1] ?? null,
        hoursText: plain(f.hours),
        priceText: plain(f.price),
        summary: plain(f.content),
        phone: plain(f.phone),
        website: clean(f.url),
        vegetarian: null,
        closed: false,
        headings: headingAt(wikitext, t.start, section),
        tagCount: Object.values(f).filter(Boolean).length,
        provenance: { name: "Wikivoyage", ref, url: pageUrl, license: LICENSE, lastedit: clean(f.lastedit) },
      });
    }
  }
  return records;
}
