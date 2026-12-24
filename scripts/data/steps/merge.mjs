/**
 * One place, one entry. Two records are the same place when their names match once diacritics
 * and generic words ("Nhà hàng", "Restaurant", "Café") are dropped, and they lie under 100 m
 * apart. This joins Wikivoyage listings to their OSM entry and OSM's own doubles (a node and
 * the building outline for one café).
 */
import { fold } from "../lib/text.mjs";
import { metres } from "../lib/geo.mjs";

export const MAX_METRES = 100;
/** Chains repeat their name on purpose: two of their pins count as one only this close. */
export const CHAIN_METRES = 30;
/** A name on this many OSM places (or a brand tag) marks a chain. */
export const CHAIN_COUNT = 3;
const GENERIC = new Set(["nha", "hang", "quan", "an", "restaurant", "cafe", "coffee", "ca", "phe", "the", "and", "&", "shop", "cua"]);
/** Dish words: "Bún Chả" alone names a dish, not a place, so it may not stand for "Bún Chả Đắc Kim". */
const DISH = new Set(["pho", "bun", "cha", "banh", "mi", "my", "com", "xoi", "lau", "nuong", "chay", "bia", "hoi", "che", "kem", "mien", "chao", "cuon", "bo", "ga", "ngan", "dau", "tea", "tra", "sua"]);

/** "Nhà Hàng Little Hanoi" → "little hanoi" */
export function nameKey(name) {
  const words = fold(name).replace(/[^a-z0-9& ]+/g, " ").split(/\s+/).filter(Boolean);
  const kept = words.filter((w) => !GENERIC.has(w));
  return (kept.length ? kept : words).join(" ");
}

/** "4B" → "4", "Ngõ 38" → "38": the number part, which sources agree on more than the letters. */
const houseDigits = (n) => n?.match(/\d+/)?.[0] ?? null;

/** "Phố Hoàng Cầu" → "hoang cau": streets compared without diacritics or "Phố"/"Đường". */
const streetKey = (s) => fold(s).replace(/^(pho|duong|ngo|ngach)\s+/, "").replace(/\s+/g, " ").trim();
/** Last 9 digits: "+84 97 766 88 95" and "0977668895" are one number. */
const phoneKey = (p) => p?.replace(/\D/g, "").slice(-9) || null;

/**
 * Two records that each give a value for the same thing, and the values differ, describe two
 * places. A double mapped by two people fills in what the other left out; it does not disagree.
 */
export function conflicts(a, b) {
  const both = (x, y) => x && y && x !== y;
  if (both(houseDigits(a.houseNumber), houseDigits(b.houseNumber))) return true;
  // Street, phone and branch only between two OSM entries: Wikivoyage's are free text, often years old
  if (a.source !== "osm" || b.source !== "osm") return false;
  return Boolean(
    both(a.street && streetKey(a.street), b.street && streetKey(b.street)) ||
    both(phoneKey(a.phone), phoneKey(b.phone)) ||
    both(a.branch && fold(a.branch), b.branch && fold(b.branch)),
  );
}

/** Name keys that belong to chains: a brand tag, or the same name on CHAIN_COUNT+ OSM places. */
export function chainKeys(records) {
  const counts = new Map();
  const chains = new Set();
  for (const r of records) {
    if (r.source !== "osm" || !r.name) continue;
    const key = nameKey(r.name);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (r.brand) chains.add(key);
  }
  for (const [key, n] of counts) if (n >= CHAIN_COUNT) chains.add(key);
  return chains;
}

/** True when one character added, removed or changed turns a into b. */
export function oneEditApart(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}

/** Words that say which place it is: not generic, not a dish, not a number. */
const distinctWords = (key) => key.split(" ").filter((w) => !DISH.has(w) && !/^\d+$/.test(w));

/**
 * Same place? Names must agree and the points lie under 100 m apart, and:
 *  - one typo is forgiven in longer names ("pho 10 ly quo su" = "pho 10 ly quoc su"), never in
 *    a number ("74 Train Street" and "76 Train Street" are two cafés);
 *  - two OSM entries of different kinds were mapped apart on purpose (Nhà hàng Thủy Tạ, a
 *    restaurant, and Kem Thủy Tạ, an ice-cream shop, at one address);
 *  - "contains" only counts when the shorter name keeps two words of its own ("little hanoi")
 *    or both give the same house number ("Quán Ăn Ngon" and "Quán Ăn Ngon - Phan Bội Châu", 18),
 *    so "The Coffee House" (→ "house") never swallows "Gogi House";
 *  - an extra number is a branch: "Hoa Sen" and "Hoa Sen 2" are two places;
 *  - values that disagree mean two places: house number (6B vs 2D; 4 and 4B agree), street,
 *    phone, branch. A double only fills in what the other left out (see conflicts());
 *  - chains (a brand tag, or a name on 3+ OSM places) must be under 30 m: two Pizza Huts 33 m
 *    apart may be two branches, while a double drawn by two mappers lands within a few metres;
 *    the same house number on both lifts that limit back to 100 m (two "Cà Phê Vân" at 104D);
 *  - a name made only of dish words ("Bún Chả") must be within 30 m.
 */
export function samePlace(a, b, chains = new Set()) {
  if (!a.location || !b.location) return false;
  const ka = nameKey(a.name), kb = nameKey(b.name);
  if (!ka || !kb) return false;
  const [short, long] = ka.length <= kb.length ? [ka, kb] : [kb, ka];
  if (a.source === "osm" && b.source === "osm" && a.kind !== b.kind) return false;
  if (conflicts(a, b)) return false;
  const na = houseDigits(a.houseNumber), nb = houseDigits(b.houseNumber);
  const digits = (k) => k.replace(/\D/g, "");
  let named = ka === kb || (short.length >= 10 && digits(ka) === digits(kb) && oneEditApart(ka, kb));
  if (!named && ` ${long} `.includes(` ${short} `)) {
    const extra = ` ${long} `.replace(` ${short} `, " ").trim().split(" ");
    named = (distinctWords(short).length >= 2 || (na && na === nb)) && !extra.some((w) => /\d/.test(w));
  }
  if (!named) return false;
  const isChain = chains.has(ka) || chains.has(kb) || Boolean(a.brand || b.brand);
  const sameAddress = Boolean(na && na === nb); // the strongest sign of one place: it lifts the chain limit
  const limit = !distinctWords(short).length || (isChain && !sameAddress) ? CHAIN_METRES : MAX_METRES;
  return metres(a.location, b.location) < limit;
}

const rank = (r) => (r.source === "osm" ? 1000 : 0) + (r.tagCount ?? 0);
const first = (records, field) => records.map((r) => r[field]).find((v) => v != null && !(Array.isArray(v) && v.length === 0)) ?? null;
const prefer = (records, source, field) => first(records.filter((r) => r.source === source), field) ?? first(records, field);

/** Folds a group of records for one place into one. OSM leads; Wikivoyage brings words and prices. */
export function combine(records) {
  const ordered = [...records].sort((a, b) => rank(b) - rank(a));
  const lead = ordered[0];
  const wv = ordered.find((r) => r.source === "wikivoyage");
  return {
    ...lead,
    nameEn: lead.nameEn ?? (wv && wv.name !== lead.name ? wv.name : null),
    cuisineTags: [...new Set(ordered.flatMap((r) => r.cuisineTags))],
    address: prefer(ordered, "osm", "address"),
    hoursText: prefer(ordered, "osm", "hoursText"),
    hoursSource: ordered.find((r) => r.hoursText)?.source ?? null,
    phone: prefer(ordered, "osm", "phone"),
    website: prefer(ordered, "osm", "website"),
    vegetarian: prefer(ordered, "osm", "vegetarian"),
    setting: prefer(ordered, "osm", "setting"),
    priceText: prefer(ordered, "wikivoyage", "priceText"),
    summary: prefer(ordered, "wikivoyage", "summary"),
    headings: wv?.headings ?? [],
    provenance: ordered.map((r) => r.provenance),
    mergedFrom: ordered.length,
  };
}

/**
 * Groups records for the same place (union-find over a ~100 m grid, closest pairs first) and
 * combines each group. Two Wikivoyage listings join one group only when they give the same house
 * number: the guide lists Little Hanoi twice (16 Hàng Bè, under two headings), but two listings
 * that merely resemble one OSM entry stay two places.
 */
export function dedupe(records) {
  const parent = records.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const cell = (r) => `${Math.floor(r.location.lat * 1000)}:${Math.floor(r.location.lng * 1000)}`; // ~110 m
  const grid = new Map();
  records.forEach((r, i) => {
    const key = cell(r);
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(i);
  });
  const chains = chainKeys(records);
  const pairs = [];
  records.forEach((r, i) => {
    const [y, x] = cell(r).split(":").map(Number);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      for (const j of grid.get(`${y + dy}:${x + dx}`) ?? []) {
        if (j > i && samePlace(r, records[j], chains)) pairs.push([metres(r.location, records[j].location), i, j]);
      }
    }
  });
  // per group: the house numbers its Wikivoyage listings give (null when a listing gives none)
  const listings = records.map((r) => (r.source === "wikivoyage" ? [houseDigits(r.houseNumber)] : []));
  const sameListing = (x, y) => x.length === 0 || y.length === 0 || [...x, ...y].every((n) => n && n === x[0]);
  for (const [, i, j] of pairs.sort((a, b) => a[0] - b[0])) {
    const a = find(i), b = find(j);
    if (a === b || !sameListing(listings[a], listings[b])) continue;
    parent[b] = a;
    listings[a] = [...listings[a], ...listings[b]];
  }
  const groups = new Map();
  records.forEach((r, i) => {
    const root = find(i);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(r);
  });
  return [...groups.values()].map((group) => (group.length === 1 ? { ...group[0], provenance: [group[0].provenance], mergedFrom: 1 } : combine(group)));
}
