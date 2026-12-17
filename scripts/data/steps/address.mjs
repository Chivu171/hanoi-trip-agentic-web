/**
 * Addresses a visitor can read and Google Maps can find.
 *
 * OSM mappers write addresses many ways: "9 Hang Voi St. (2nd Floor)", "12 Hàng Gà, Hoàn Kiếm,
 * Hà Nội, Việt Nam", "54 P. Lieu Giai", a phone number typed into the house number. tidyAddress()
 * brings them to one plain Vietnamese form ("9 Hàng Vôi (2nd Floor)", "12 Hàng Gà", "54 Phố Liễu
 * Giai") without inventing anything: words are only dropped (city, country, district, "Street")
 * or given back the spelling of a real street that OSM has nearby.
 *
 * A place with no address at all gets nearestStreet(): the named street or lane within 40 m,
 * shown as "near …". It says where to look, never a house number.
 */
import { clean, fold } from "../lib/text.mjs";

const PREFIX = /^(Phố|Đường|Ngõ|Ngách|Hẻm|Đại lộ|Phố cổ)\s+/iu;
// after a comma, or as the last words; never inside a name such as "Keangnam Hanoi Landmark Tower"
const CITY_NAMES = "Thành phố Hà Nội|TP\\.?\\s*Hà Nội|Hà Nội|Ha Noi|Hanoi|Việt Nam|Viet Nam|Vietnam|VN";
const CITY = new RegExp(`(?:,\\s*(?:${CITY_NAMES})(?=$|[\\s,\\d]).*$)|(?:\\s+(?:${CITY_NAMES})\\s*$)`, "iu");
const PHONE = /\+?\d[\d .-]{8,}\d/g;
const ENGLISH_STREET = /\s+(?:Street|St\.?)(?=$|[\s,(])/giu;
const ABBREVIATIONS = [
  [/(^|[\s,])P\.\s*/gu, "$1Phố "],
  [/(^|[\s,])Đ\.\s*/gu, "$1Đường "],
  [/(^|[\s,])Lane\s+(?=\d)/giu, "$1Ngõ "],
  [/(^|[\s,])Alley\s+(?=\d)/giu, "$1Ngách "],
  [/(^|[\s,])ngo\s+(?=\d)/giu, "$1Ngõ "],
  [/(^|[\s,])ngach\s+(?=\d)/giu, "$1Ngách "],
  [/^so\s+(?=\d)/iu, "Số "],
  [/(^|[\s,])(ngõ|ngách|hẻm|phố|đường)(?=\s)/gu, (m, lead, word) => lead + word[0].toUpperCase() + word.slice(1)],
  [/^số(?=\s)/u, "Số"],
];

/** A street's name without "Phố"/"Đường"/"Ngõ": "Phố Hàng Vôi" → "Hàng Vôi". */
const core = (name) => clean(name)?.replace(PREFIX, "") ?? null;

/**
 * Folded street name → its one real spelling, from the streets OSM has near the places.
 * Names with digits (lanes: "Ngõ 295 Thụy Khuê") and folds with two spellings are left out.
 * @param {{ name: string }[]} streets  from sources/osm-streets.mjs
 */
export function streetSpellings(streets) {
  const spellings = new Map();
  for (const { name } of streets) {
    const c = core(name);
    if (!c || /\d/.test(c) || c.split(" ").length < 2) continue;
    const key = fold(c);
    if (!spellings.has(key)) spellings.set(key, new Set());
    spellings.get(key).add(c);
  }
  return new Map([...spellings].filter(([, set]) => set.size === 1).map(([key, set]) => [key, [...set][0]]));
}

/** The streets with a point within `within` metres of `point` (spellings are looked up locally). */
export function streetsNear(point, streets, within = 150) {
  return streets.filter((street) => {
    const box = street.box ?? (street.box = boxOf(street.line));
    const pad = within / 100000;
    if (point.lat < box[0] - pad || point.lat > box[2] + pad || point.lng < box[1] - pad || point.lng > box[3] + pad) return false;
    return street.line.some((p, i) => i > 0 && toSegment(point, street.line[i - 1], p) <= within);
  });
}

/** A word typed without accents or capitals, which a real street's spelling may fix. */
const needsSpelling = (word) => /^[A-Za-z]+$/.test(word) || /^\p{Ll}/u.test(word);

/** Give runs of 2–5 words that fold to a known street the street's real spelling. */
function respell(text, spellings) {
  const words = text.split(" ");
  /** The longest run from word i that is a known street spelled loosely → { n, text } or null. */
  const matchAt = (i) => {
    for (let n = Math.min(5, words.length - i); n >= 2; n--) {
      const run = words.slice(i, i + n);
      const tail = run[n - 1].match(/[,.;)]+$/)?.[0] ?? "";
      const bare = [...run.slice(0, -1), run[n - 1].slice(0, run[n - 1].length - tail.length)];
      if (!bare.every((w) => /^\p{L}+$/u.test(w)) || !bare.some(needsSpelling)) continue;
      const spelling = spellings.get(fold(bare.join(" ")));
      // words that already carry accents must stay as they are: only bare or lower-case words change
      if (spelling && spelling.split(" ").every((w, k) => needsSpelling(bare[k]) || w.toLowerCase() === bare[k].toLowerCase())) {
        return { n, text: spelling + tail };
      }
    }
    return null;
  };
  const out = [];
  for (let i = 0; i < words.length; ) {
    // "Đường Thanh Niên": the street is "Thanh Niên", not "Đường Thành" (which is also a street)
    const match = PREFIX.test(`${words[i]} `) && matchAt(i + 1) ? null : matchAt(i);
    if (match) {
      out.push(match.text);
      i += match.n;
    } else out.push(words[i++]);
  }
  return out.join(" ");
}

/**
 * One address in plain Vietnamese form, or null.
 * @param {string|null} text
 * @param {{ spellings?: Map<string,string>, districts?: string[] }} options
 */
export function tidyAddress(text, { spellings = new Map(), districts = [] } = {}) {
  let s = clean(text);
  if (!s) return null;
  s = s.replace(PHONE, " ");
  s = s.replace(CITY, "");
  const districtNames = districts.filter(Boolean).map(fold);
  // drop trailing ", Hoàn Kiếm" / ", Quận Cầu Giấy": the district is shown beside the address
  for (let again = true; again; ) {
    const m = s.match(/,\s*(?:Quận\s+|Q\.\s*)?([^,]+)$/u);
    again = Boolean(m && districtNames.includes(fold(m[1].trim())));
    if (again) s = s.slice(0, m.index);
  }
  s = s.replace(ENGLISH_STREET, "");
  for (const [pattern, replacement] of ABBREVIATIONS) s = s.replace(pattern, replacement);
  s = clean(s.replace(/\s+,/g, ",").replace(/,(\s*,)+/g, ",").replace(/\s{2,}/g, " "))?.replace(/^[,\s]+|[,\s]+$/g, "") ?? null;
  if (!s) return null;
  return respell(s, spellings);
}

/** Metres from point p to the segment a–b, on a flat local projection (fine at street scale). */
function toSegment(p, a, b) {
  const k = Math.cos((p.lat * Math.PI) / 180) * 111320;
  const ax = (a[1] - p.lng) * k, ay = (a[0] - p.lat) * 110540;
  const bx = (b[1] - p.lng) * k, by = (b[0] - p.lat) * 110540;
  const dx = bx - ax, dy = by - ay;
  const t = dx || dy ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}

/**
 * The name of the nearest named street or lane within `within` metres, or null.
 * @param {{ lat: number, lng: number }} point
 * @param {{ name: string, line: number[][] }[]} streets
 */
export function nearestStreet(point, streets, within = 40) {
  const pad = within / 100000; // about 1 m per 1e-5 degrees, generous
  let best = null;
  for (const street of streets) {
    const box = street.box ?? (street.box = boxOf(street.line));
    if (point.lat < box[0] - pad || point.lat > box[2] + pad || point.lng < box[1] - pad || point.lng > box[3] + pad) continue;
    // a service road or footpath ("Đường nội khu …") counts as 15 m further: a visitor looks for the street
    const minor = MINOR.has(street.highway) ? 15 : 0;
    for (let i = 1; i < street.line.length; i++) {
      const d = toSegment(point, street.line[i - 1], street.line[i]);
      if (d <= within && (!best || d + minor < best.d)) best = { d: d + minor, name: street.name };
    }
  }
  return best?.name ?? null;
}

const MINOR = new Set(["service", "footway", "path", "pedestrian", "steps", "track", "cycleway"]);

function boxOf(line) {
  const lats = line.map((p) => p[0]), lngs = line.map((p) => p[1]);
  return [Math.min(...lats), Math.min(...lngs), Math.max(...lats), Math.max(...lngs)];
}
