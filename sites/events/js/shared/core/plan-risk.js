import { Calendar } from "./calendar.js";

/**
 * The living itinerary's checks (docs/living-itinerary.md): which of the visitor's saved items
 * in the next 48 hours are at risk from rain, air, a very cold day, the place's own hours or a
 * public holiday. Pure: the forecast and the holiday member's answers come in, reasons with their
 * numbers come out. It never changes, saves or cancels anything.
 *
 * Item (each site's living/*-items.js makes these):
 *   {id, site, kind, name, area, where, date, start: "19:00" | null, end: "20:00" | null,
 *    weather: true when rain, air and cold matter (an outdoor place, a Stays arrival),
 *    closed: {hours, source} when the site's own hours say closed then, else null}
 */

/** An hour is wet at this chance (%) and this much rain (mm in the hour), both. */
export const RAIN_CHANCE = 60;
export const RAIN_MM = 0.5;
/** Above this many mm in an hour, rain is "heavy" (AMS Glossary, "rain"). */
export const HEAVY_MM = 7.6;
/** US AQI above this is "Unhealthy" (US EPA, 151–200). */
export const AQI_LIMIT = 150;
/** A day whose mean temperature is this or lower is rét hại, a very cold day in Vietnam's forecasts. */
export const COLD_MEAN = 13;
/** How far ahead the checks look. */
export const WINDOW_HOURS = 48;
/** A day's mean needs most of its hours. */
const MIN_HOURS_FOR_MEAN = 20;

export class PlanRisk {
  /** Minutes from the start of `from` (a date) to `date` at `time`. */
  static minutes(from, date, time) {
    return Calendar.daysBetween(from, date) * 1440 + Calendar.toMinutes(time);
  }

  /**
   * Is the item inside the window? Timed: it starts after now and within 48 hours. Untimed: its
   * day is today or a day that starts within 48 hours.
   */
  static isDue(item, now) {
    const at = PlanRisk.minutes(now.date, now.date, now.time);
    const limit = at + WINDOW_HOURS * 60;
    if (!Calendar.isDate(item.date)) return false;
    if (!item.start) return item.date >= now.date && PlanRisk.minutes(now.date, item.date, "00:00") <= limit;
    const start = PlanRisk.minutes(now.date, item.date, item.start);
    return start > at && start <= limit;
  }

  /** The items in the window, soonest first. */
  static due(items, now) {
    return items.filter((item) => PlanRisk.isDue(item, now)).sort((a, b) => PlanRisk.order(a, now) - PlanRisk.order(b, now));
  }

  static order(item, now) {
    return PlanRisk.minutes(now.date, item.date, item.start ?? "00:00");
  }

  /**
   * The hourly stamps an item covers, "2026-12-24T19:00": from its start hour to its end hour,
   * rounded out. Each value is for the hour before its stamp, so 19:00 is getting there.
   */
  static stamps(item) {
    if (!item.start || !item.end) return [];
    const first = Math.floor(Calendar.toMinutes(item.start) / 60);
    let last = Math.ceil(Calendar.toMinutes(item.end) / 60);
    if (Calendar.toMinutes(item.end) <= Calendar.toMinutes(item.start)) last += 24; // ends after midnight
    const out = [];
    for (let h = first; h <= last; h++) {
      const date = Calendar.addDays(item.date, Math.floor(h / 24));
      out.push(`${date}T${String(h % 24).padStart(2, "0")}:00`);
    }
    return out;
  }

  /** The wettest wet hour an item covers → a rain reason, or null. */
  static rain(item, hours) {
    const covered = new Set(PlanRisk.stamps(item));
    const wet = hours.filter((h) => covered.has(h.time) && h.rainChance !== null && h.rainMm !== null && h.rainChance >= RAIN_CHANCE && h.rainMm >= RAIN_MM);
    if (!wet.length) return null;
    const worst = wet.reduce((a, b) => (b.rainMm > a.rainMm ? b : a));
    return { type: "rain", chance: worst.rainChance, mm: round1(worst.rainMm), at: worst.time.slice(11, 16), heavy: worst.rainMm > HEAVY_MM, source: "Open-Meteo" };
  }

  /** The worst hour above the AQI limit → an air reason, or null. */
  static air(item, hours) {
    const covered = new Set(PlanRisk.stamps(item));
    const bad = hours.filter((h) => covered.has(h.time) && typeof h.usAqi === "number" && h.usAqi > AQI_LIMIT);
    if (!bad.length) return null;
    const worst = bad.reduce((a, b) => (b.usAqi > a.usAqi ? b : a));
    return { type: "air", aqi: worst.usAqi, level: worst.level, pm25: worst.pm25, at: worst.time.slice(11, 16), source: "Open-Meteo, CAMS" };
  }

  /** The item's day is rét hại (mean ≤ 13 °C) → a cold reason, or null. */
  static cold(item, hours) {
    const temps = hours.filter((h) => h.time.slice(0, 10) === item.date && typeof h.temp === "number").map((h) => h.temp);
    if (temps.length < MIN_HOURS_FOR_MEAN) return null;
    const mean = temps.reduce((a, b) => a + b, 0) / temps.length;
    if (mean > COLD_MEAN) return null;
    return { type: "cold", mean: Math.round(mean), low: Math.round(Math.min(...temps)), source: "Open-Meteo" };
  }

  /**
   * A public holiday on the item's day, from the directory member's day_info (holiday-source.js).
   * "Closed" only when its record lists the place; otherwise "check before going", quoting what
   * it says closes. The source is the member's own name.
   */
  static holiday(item, day) {
    if (!day?.publicHoliday || !day.holidays?.length) return null;
    const names = [item.id, item.placeId, item.name].filter(Boolean).map(fold);
    const listing = day.holidays.find((h) => (h.places ?? []).some((p) => names.includes(fold(p))));
    const holiday = listing ?? day.holidays[0];
    return { type: "holiday", date: item.date, name: holiday.name.replace(/\s*\(public holiday\)$/i, ""), nameVi: holiday.nameVi ?? holiday.name, closes: holiday.closes ?? "", closedHere: Boolean(listing), source: day.from ?? "the Hanoi Trip Directory" };
  }

  /**
   * → {risks: [{item, reasons}], due, weatherChecked, airChecked}.
   * `hours`, `air`: the hourly forecasts, or null when the service could not be reached (no
   * weather reason is then given, never a guess). `days`: {date: day_info answer, from}; missing or
   * failed days give no holiday claim.
   */
  static check({ items, hours = null, air = null, days = {}, now }) {
    const due = PlanRisk.due(items, now);
    const risks = [];
    for (const item of due) {
      const reasons = [];
      if (item.weather && item.start) {
        if (hours) reasons.push(PlanRisk.rain(item, hours), PlanRisk.cold(item, hours));
        if (air) reasons.push(PlanRisk.air(item, air));
      }
      if (item.closed) reasons.push({ type: "closed", hours: item.closed.hours, untimed: !item.start, source: item.closed.source });
      reasons.push(PlanRisk.holiday(item, days[item.date]));
      const found = reasons.filter(Boolean);
      if (found.length) risks.push({ item, reasons: found });
    }
    return { risks, due, weatherChecked: hours !== null, airChecked: air !== null };
  }

  /** A short key for a risk: the same reasons with the same numbers give the same key ("Hide"). */
  static key(risk) {
    return `${risk.item.site}:${risk.item.id}:${risk.item.date}:${risk.item.start ?? ""}|${risk.reasons.map((r) => JSON.stringify(r)).join("|")}`;
  }
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function fold(text) {
  return String(text).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").trim();
}
