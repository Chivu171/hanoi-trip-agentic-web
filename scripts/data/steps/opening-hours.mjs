/**
 * Opening hours text → hours for each day of the week.
 *
 * Reads the common part of the OSM opening_hours syntax ("Mo-Sa 07:00-19:00; Su off", "24/7",
 * "10:00-14:00, 17:00-22:00") and, through fromEnglish(), Wikivoyage's "Daily 10:00-22:00" /
 * "Lunch: Fri Sat 11:30–14:30; dinner: Tue-Sat 18:00–23:00". Anything else (holidays, "sunrise",
 * "17:00+", typos) gives null: the caller keeps the original text and nothing is guessed.
 *
 * Result: { mon: [["07:00","19:00"]], …, sun: [] }. [] means closed that day. An end time
 * earlier than the start ("18:00","02:00") runs past midnight; midnight as an end is "24:00".
 */

export const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const OSM_DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const DAY = "(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)";
const DAY_ITEM = `${DAY}(?:\\s*-\\s*${DAY})?`;
const DAY_LIST = new RegExp(`^(${DAY_ITEM}(?:\\s*,\\s*${DAY_ITEM})*)(?:\\s+|:\\s*|$)`);
const SPAN = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/;

function time(h, m, isEnd) {
  const hour = Number(h), minute = Number(m);
  if (hour > 24 || minute > 59 || (hour === 24 && minute > 0)) return null;
  if (isEnd && hour === 0 && minute === 0) return "24:00";
  return `${String(hour).padStart(2, "0")}:${m}`;
}

/** "Mo-Fr,Su" → [0,1,2,3,4,6]; "Su-Tu" wraps → [6,0,1]; "PH" (public holidays) is not modelled. */
function days(list) {
  const out = new Set();
  for (const item of list.split(",").map((s) => s.trim())) {
    const [from, to] = item.split("-").map((s) => s.trim());
    if (from === "PH" || to === "PH") continue;
    const a = OSM_DAYS.indexOf(from);
    const b = to ? OSM_DAYS.indexOf(to) : a;
    for (let i = a; ; i = (i + 1) % 7) { out.add(i); if (i === b) break; }
  }
  return [...out];
}

/** "Su-Fr 07:00-20:00, Sa 07:00-18:00" is two rules: split on commas that follow a time. */
function rules(text) {
  return text.split(";").flatMap((r) => r.split(new RegExp(`(?<=\\d)\\s*,\\s*(?=${DAY}\\b)`))).map((r) => r.trim()).filter(Boolean);
}

/**
 * @param {string|null} text
 * @param {{ additive?: boolean }} options  additive: later rules add to a day instead of
 *   replacing it (OSM replaces; Wikivoyage's "Lunch: …; dinner: …" adds).
 */
export function parseOpeningHours(text, { additive = false } = {}) {
  if (!text) return null;
  const s = text.normalize("NFC").replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
  if (s === "24/7") return Object.fromEntries(DAY_KEYS.map((k) => [k, [["00:00", "24:00"]]]));

  const week = new Array(7).fill(undefined);
  for (const rule of rules(s)) {
    const dayMatch = rule.match(DAY_LIST);
    const selected = dayMatch ? days(dayMatch[1]) : [0, 1, 2, 3, 4, 5, 6];
    const rest = (dayMatch ? rule.slice(dayMatch[0].length) : rule).trim();
    if (dayMatch && selected.length === 0) continue; // a rule only about public holidays
    let spans;
    if (/^(off|closed)$/i.test(rest)) spans = [];
    else {
      spans = [];
      for (const part of rest.split(",").map((p) => p.trim())) {
        const m = part.match(SPAN);
        if (!m) return null;
        const start = time(m[1], m[2], false);
        const end = time(m[3], m[4], true);
        if (!start || !end) return null;
        spans.push([start, end]);
      }
      if (spans.length === 0) return null;
    }
    for (const d of selected) week[d] = additive && week[d] && spans.length ? [...week[d], ...spans] : spans;
  }
  if (week.every((d) => d === undefined)) return null;
  const result = {};
  DAY_KEYS.forEach((key, i) => {
    result[key] = (week[i] ?? []).slice().sort((a, b) => a[0].localeCompare(b[0]));
  });
  return result;
}

const ENGLISH_DAYS = [
  [/\b(mon|monday|mondays)\b/gi, "Mo"], [/\b(tue|tues|tuesday|tuesdays)\b/gi, "Tu"],
  [/\b(wed|weds|wednesday|wednesdays)\b/gi, "We"], [/\b(thu|thur|thurs|thursday|thursdays)\b/gi, "Th"],
  [/\b(fri|friday|fridays)\b/gi, "Fr"], [/\b(sat|saturday|saturdays)\b/gi, "Sa"],
  [/\b(sun|sunday|sundays)\b/gi, "Su"],
];

/** Wikivoyage English hours → OSM-like text for parseOpeningHours(…, { additive: true }). */
export function fromEnglish(text) {
  if (!text) return null;
  let s = text.replace(/[–—]/g, "-").replace(/\b(daily|every ?day)\b/gi, "Mo-Su");
  for (const [re, short] of ENGLISH_DAYS) s = s.replace(re, short);
  s = s
    .replace(/\b(breakfast|lunch|dinner|brunch)\b\s*:?\s*/gi, "")
    .replace(new RegExp(`(${DAY})\\s+(?=${DAY}\\b)`, "g"), "$1,") // "Fr Sa" → "Fr,Sa"
    .replace(new RegExp(`(${DAY})\\s*[:,]\\s*(?=\\d)`, "g"), "$1 "); // "Mo-Su, 07:00" → "Mo-Su 07:00"
  return s.trim();
}
