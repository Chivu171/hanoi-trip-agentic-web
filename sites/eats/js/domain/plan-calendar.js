import { EateryLinks } from "./eatery-links.js";
import { OpeningHours } from "../shared/core/opening-hours.js";

/** Hà Nội is UTC+7 all year (no daylight saving), so a local time becomes UTC by taking 7 hours off. */
const HANOI_OFFSET_HOURS = 7;
/** How long an event lasts in the guest's calendar when they saved a time. */
const EVENT_MINUTES = 60;

/**
 * The trip plan as an iCalendar file (RFC 5545), for Google, Apple or Outlook Calendar.
 * One event per saved place: at its time for an hour, or all day when no time was saved.
 * No DOM: the page turns the text into a download.
 */
export class PlanCalendar {
  /**
   * @param entries Plan entries: {eateryId, name, address, area, date, time}.
   * @param eateryOf id → the eatery, for its hours and Google Maps link (may return null).
   * @param now For DTSTAMP, so a test can pin it.
   */
  static ics(entries, eateryOf = () => null, now = new Date()) {
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Hanoi Trip//Hanoi Eats plan//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "X-WR-CALNAME:Hanoi Eats plan",
    ];
    for (const entry of entries) lines.push(...PlanCalendar.event(entry, eateryOf(entry.eateryId), now));
    lines.push("END:VCALENDAR");
    return `${lines.map(fold).join("\r\n")}\r\n`;
  }

  static event(entry, eatery, now) {
    const where = [entry.address ?? entry.area, "Hà Nội"].filter(Boolean).join(", ");
    const notes = [
      eatery && OpeningHours.known(eatery.hours) ? `Hours that day: ${OpeningHours.describeDay(eatery.hours, entry.date, { nextDay: true })}` : "Opening hours not listed: check before going.",
      eatery ? `Map: ${EateryLinks.googleMaps(eatery)}` : "",
      "Saved from Hanoi Eats. Nothing is booked.",
    ].filter(Boolean).join("\n");
    const when = entry.time
      ? [`DTSTART:${utc(entry.date, entry.time, 0)}`, `DTEND:${utc(entry.date, entry.time, EVENT_MINUTES)}`]
      : [`DTSTART;VALUE=DATE:${compact(entry.date)}`, `DTEND;VALUE=DATE:${compact(nextDay(entry.date))}`];
    return [
      "BEGIN:VEVENT",
      `UID:${entry.eateryId}-${entry.date}@hanoi-eats`,
      `DTSTAMP:${stamp(now)}`,
      ...when,
      `SUMMARY:${text(entry.name)}`,
      `LOCATION:${text(where)}`,
      `DESCRIPTION:${text(notes)}`,
      "END:VEVENT",
    ];
  }

  /** "hanoi-eats-plan-2026-12-19.ics", or the whole plan's file name. */
  static fileName(date = "") {
    return date ? `hanoi-eats-plan-${date}.ics` : "hanoi-eats-plan.ics";
  }
}

/** "2026-12-19", "19:00" in Hà Nội → "20261219T120000Z". */
function utc(date, time, plusMinutes) {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return stamp(new Date(Date.UTC(y, m - 1, d, hh - HANOI_OFFSET_HOURS, mm + plusMinutes)));
}

function stamp(instant) {
  return instant.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

const compact = (date) => date.replaceAll("-", "");

function nextDay(date) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** Escape a TEXT value: backslash, semicolon, comma and new lines. */
function text(value) {
  return String(value ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Lines longer than 75 bytes continue on the next line after a space (RFC 5545, 3.1). */
function fold(line) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const parts = [];
  let part = "";
  let size = 0;
  for (const char of line) {
    const width = new TextEncoder().encode(char).length;
    if (size + width > (parts.length ? 74 : 75)) {
      parts.push(part);
      part = "";
      size = 0;
    }
    part += char;
    size += width;
  }
  parts.push(part);
  return parts.join("\r\n ");
}
