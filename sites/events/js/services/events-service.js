import { Calendar } from "../shared/core/calendar.js";
import { dayOf, spanOf, words, todayLine } from "../shared/core/day-words.js";
import { Geo } from "../shared/core/geo.js";
import { streetPointIn } from "../shared/core/street-points.js";
import { sightPlaceIn } from "../shared/core/sight-places.js";
import { stayPlaceIn } from "../shared/core/stay-places.js";

/**
 * What is on in Hà Nội during a stay: the records of data/events.json, by date, place and kind,
 * and what a date holds (holidays, what closes, events). Reads only. The page, its assistant and
 * the bridge other sites call all use this one service, so the rules live here.
 */

/** Days visitors name by their festival, folded. "Giao thừa" alone is two days: see GIAO_THUA. */
const FESTIVAL_DAYS = new Map([
  ["tet", "2027-02-06"], ["tet nguyen dan", "2027-02-06"], ["tet am lich", "2027-02-06"], ["mung 1 tet", "2027-02-06"], ["lunar new year", "2027-02-06"],
  ["giao thua am lich", "2027-02-05"], ["giao thua tet", "2027-02-05"], ["lunar new year s eve", "2027-02-05"], ["lunar new year eve", "2027-02-05"],
  ["ong cong ong tao", "2027-01-30"], ["kitchen gods day", "2027-01-30"], ["ram thang gieng", "2027-02-20"],
]);
/** "Giao thừa" with no year words: New Year's Eve (31/12) or Lunar New Year's Eve (5/2). */
export const GIAO_THUA = [
  { date: "2026-12-31", what: "New Year's Eve (Tết Dương lịch): countdown and fireworks at midnight" },
  { date: "2027-02-05", what: "Lunar New Year's Eve (Tết Đinh Mùi)" },
];
const FILLERS = new Set(["dem", "toi", "ngay", "night", "evening", "day", "on", "the", "this", "le"]);

/** A date the visitor named → {date} or {dates, ambiguous} for "giao thừa", or {date: text} unchanged. */
export function readDay(text) {
  const key = words(text).filter((w) => !FILLERS.has(w)).join(" ");
  if (key === "giao thua") return { dates: GIAO_THUA.map((g) => g.date), ambiguous: GIAO_THUA };
  if (FESTIVAL_DAYS.has(key)) return { date: FESTIVAL_DAYS.get(key) };
  return { date: dayOf(text) };
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
/** Words around a month that change nothing: "in January", "lễ hội tháng 1", "the whole of December". */
const MONTH_FILLERS = new Set(["in", "during", "the", "whole", "of", "month", "trong", "ca", "su", "kien", "le", "hoi", "festival", "festivals", "events"]);

/**
 * A month the visitor named ("January", "Jan", "tháng 1", "tháng 12 năm nay") → {from, to}, the
 * year that falls in `range` (24 Dec 2026 – 21 Feb 2027), cut to the range; anything else → null.
 * Live D12 (24/12): "Lễ hội tháng 1 ở Hà Nội có gì?" was refused as no date.
 */
export function monthSpan(text, range) {
  const said = words(text).filter((w) => !MONTH_FILLERS.has(w) && !["nam", "nay", "2026", "2027"].includes(w));
  let month = null;
  if (said.length === 2 && said[0] === "thang" && /^\d{1,2}$/.test(said[1])) month = Number(said[1]);
  else if (said.length === 1) {
    const i = MONTHS.findIndex((m) => m === said[0] || m.slice(0, 3) === said[0]);
    if (i >= 0) month = i + 1;
  }
  if (!month || month > 12) return null;
  for (const year of [range.from.slice(0, 4), range.to.slice(0, 4)]) {
    const first = `${year}-${String(month).padStart(2, "0")}-01`;
    const last = Calendar.addDays(`${month === 12 ? Number(year) + 1 : year}-${String(month === 12 ? 1 : month + 1).padStart(2, "0")}-01`, -1);
    if (first <= range.to && last >= range.from) return { from: first < range.from ? range.from : first, to: last > range.to ? range.to : last };
  }
  return null;
}

/** Where a visitor means: a homestay, a sight or a street → {name, point}, or null. */
/**
 * Parts of a district that visitors name as an area or a place. The records' area is the district
 * ("Hoàn Kiếm"), so "night market in the Old Quarter" found nothing (live 25/12, D16).
 */
export const NEIGHBOURHOODS = [
  { name: "Old Quarter", names: ["old quarter", "pho co", "36 streets"], district: "Hoàn Kiếm", point: { lat: 21.0345, lng: 105.8505 } },
  { name: "French Quarter", names: ["french quarter", "khu pho phap"], district: "Hoàn Kiếm", point: { lat: 21.0245, lng: 105.8555 } },
  { name: "Hoàn Kiếm Lake", names: ["hoan kiem lake", "ho hoan kiem", "ho guom", "sword lake"], district: "Hoàn Kiếm", point: { lat: 21.0287, lng: 105.8524 } },
];

/** The neighbourhood a text names, or null. */
export function neighbourhoodIn(text) {
  const asked = ` ${words(text ?? "").join(" ")} `;
  return NEIGHBOURHOODS.find((n) => n.names.some((name) => asked.includes(` ${name} `))) ?? null;
}

/** The district to match records' area against: a neighbourhood's district, else the text itself. */
export function districtOf(area) {
  return neighbourhoodIn(area)?.district ?? area;
}

export function placeOf(text) {
  if (!text) return null;
  const point = /^\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)\s*$/.exec(text);
  if (point) return { name: text.trim(), point: { lat: Number(point[1]), lng: Number(point[2]) } };
  const stay = stayPlaceIn(text);
  if (stay) return { name: `${stay.name} (${stay.street})`, point: stay.point };
  const sight = sightPlaceIn(text);
  if (sight) return { name: sight.name, point: sight.point };
  const street = streetPointIn(text);
  if (street) return { name: street.street, point: street.point };
  const part = neighbourhoodIn(text);
  return part ? { name: part.name, point: part.point } : null;
}

export const KINDS = ["holiday", "countdown", "religious", "weekly", "market", "tradition", "day-note"];
export const LIMIT = 10;

export class EventsService {
  /** @param {{items: object[], range: {from: string, to: string}}} data  data/events.json */
  constructor(data) {
    this.items = data.items;
    this.range = data.range;
  }

  /** Records that overlap from..to. */
  between(from, to) {
    return this.items.filter((e) => e.start <= to && e.end >= from);
  }

  /** A short record for a result: what, when, where, how sure, from where. */
  brief(item, near = null) {
    const when = item.start === item.end ? Calendar.format(item.start) : `${Calendar.format(item.start)} – ${Calendar.format(item.end)}`;
    const out = {
      id: item.id, name: item.name, nameVi: item.nameVi, kind: item.kind, when, time: item.time ?? "not announced",
      where: item.venue ? `${item.venue.name}, ${item.venue.street}` : item.area, status: item.status, summary: item.summary,
    };
    if (item.timeNote) out.timeNote = item.timeNote;
    if (item.places) out.places = item.places;
    if (item.closes) out.closes = item.closes;
    if (near && item.location) out.walk = Geo.howFar(item.location, near.point, near.name);
    if (item.status !== "confirmed") out.check = item.status === "planned" ? "Planned by the city; check before going." : "No notice for this year: check before going.";
    out.source = item.sources.map((s) => `${s.title} (seen ${s.seen}) ${s.url}`).join("; ");
    return out;
  }

  /** The from..to a visitor named: a span ("this weekend"), one day, "giao thừa" or a range. */
  span({ from, to }) {
    if (from && !to) {
      const named = spanOf(from);
      if (named) return { from: named.from, to: named.until };
      const month = monthSpan(from, this.range);
      if (month) return month;
      const day = readDay(from);
      if (day.ambiguous) return { from: day.dates[0], to: day.dates[1], ambiguous: day.ambiguous };
      return { from: day.date, to: day.date };
    }
    return { from: from ? readDay(from).date : Calendar.today(), to: to ? readDay(to).date : null };
  }

  /**
   * Events in a date range, near a place, in an area, of a kind or matching words.
   * @param {{from?: string, to?: string, near?: string, area?: string, kind?: string, query?: string}} args
   */
  findEvents(args = {}) {
    const today = `${Calendar.today()} (${Calendar.format(Calendar.today())})`;
    const span = this.span(args);
    let { from, to } = span;
    if (!to) to = Calendar.addDays(from, 13);
    for (const [label, day] of [["from", from], ["to", to]]) {
      if (!Calendar.isDate(day)) return { ok: false, reason: `"${args[label] ?? day}" is not a date I can read. ${todayLine()}`, today };
    }
    if (to < from) [from, to] = [to, from];
    if (to < this.range.from || from > this.range.to) {
      return { ok: false, reason: `Hanoi Events covers ${Calendar.format(this.range.from)} to ${Calendar.format(this.range.to)} only.`, today };
    }
    const near = args.near ? placeOf(args.near) : null;
    if (args.near && !near) return { ok: false, reason: `I cannot place "${args.near}". Give a street, a sight, a homestay or "lat,lng".`, today };
    // "Giao thừa": the two nights, not the weeks between them.
    let found = span.ambiguous ? [...this.between(from, from), ...this.between(to, to).filter((e) => !(e.start <= from && e.end >= from))] : this.between(from, to);
    if (args.kind) found = found.filter((e) => e.kind === args.kind);
    if (args.area) found = found.filter((e) => words(e.area ?? "").join(" ").includes(words(districtOf(args.area)).join(" ")) || e.area === "all Hà Nội");
    if (args.query) {
      const asked = words(args.query).filter((w) => w.length > 2);
      found = found.filter((e) => asked.some((w) => words(`${e.name} ${e.nameVi} ${e.summary} ${e.kind}`).includes(w)));
    }
    if (near) found = [...found].sort((a, b) => (a.location ? Geo.distanceKm(a.location, near.point) : 99) - (b.location ? Geo.distanceKm(b.location, near.point) : 99) || a.start.localeCompare(b.start));
    const result = {
      ok: true, today, from: Calendar.format(from), to: Calendar.format(to), count: found.length,
      events: found.slice(0, LIMIT).map((e) => this.brief(e, near)),
    };
    if (near) result.near = near.name;
    if (found.length > LIMIT) result.note = `Showing ${LIMIT} of ${found.length}: ask for fewer days or a kind.`;
    if (!found.length) result.note = "Nothing listed for that: say so; never invent an event.";
    if (span.ambiguous) result.giaoThua = { note: "Giao thừa can mean either night: both are listed. Ask which one if it matters.", choices: span.ambiguous };
    return result;
  }

  /** What a date holds: public holidays and what closes, notes, and that day's events. */
  dayInfo({ date } = {}) {
    const today = `${Calendar.today()} (${Calendar.format(Calendar.today())})`;
    const day = readDay(date ?? "today");
    if (day.ambiguous) {
      return { ok: true, giaoThua: { note: "Giao thừa can mean either night: both are given. Ask which one if it matters.", choices: day.ambiguous }, days: day.dates.map((d) => this.dayInfo({ date: d })) };
    }
    if (!Calendar.isDate(day.date)) return { ok: false, reason: `"${date}" is not a date I can read. ${todayLine()}`, today };
    if (day.date < this.range.from || day.date > this.range.to) {
      return { ok: false, reason: `Hanoi Events covers ${Calendar.format(this.range.from)} to ${Calendar.format(this.range.to)} only.`, today };
    }
    const all = this.between(day.date, day.date);
    const holidays = all.filter((e) => e.kind === "holiday");
    const notes = all.filter((e) => e.kind === "day-note");
    const events = all.filter((e) => e.kind !== "holiday" && e.kind !== "day-note");
    return {
      ok: true, today, date: Calendar.format(day.date),
      publicHoliday: holidays.length > 0,
      holidays: holidays.map((e) => ({ name: e.name, nameVi: e.nameVi, days: `${Calendar.format(e.start)} – ${Calendar.format(e.end)}`, closes: e.closes, source: this.brief(e).source })),
      notes: notes.map((e) => this.brief(e)),
      events: events.map((e) => this.brief(e)),
      closesNote: holidays.length ? "Only what the source says closes is listed; anything else sets its own hours." : "Not a public holiday: offices and banks keep normal hours.",
    };
  }
}
