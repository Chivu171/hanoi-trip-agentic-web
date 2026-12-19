/**
 * Date and time helpers. Dates are "YYYY-MM-DD", times "HH:MM" (24-hour, Hà Nội time).
 * Day math runs in UTC so daylight saving never adds or drops a day.
 *
 * today() and nowMinutes() are the only places the sites read the clock. Tests pin
 * them with Calendar.fixedToday = "2026-12-10" and Calendar.fixedNow = "09:30".
 */
export class Calendar {
  static fixedToday = null;
  static fixedNow = null;

  /** The sites' time zone: a visitor planning from abroad still sees Hà Nội's day and hour. */
  static ZONE = "Asia/Ho_Chi_Minh";

  /** {date: "YYYY-MM-DD", time: "HH:MM"} in Hà Nội at `instant`. */
  static inHanoi(instant = new Date()) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
      timeZone: Calendar.ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(instant).map((p) => [p.type, p.value]));
    return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
  }

  static today() {
    if (Calendar.fixedToday) return Calendar.fixedToday;
    return Calendar.inHanoi().date;
  }

  static nowMinutes() {
    if (Calendar.fixedNow) return Calendar.toMinutes(Calendar.fixedNow);
    return Calendar.toMinutes(Calendar.inHanoi().time);
  }

  static isDate(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(value)) && Calendar.addDays(value, 0) === value;
  }

  static isTime(value) {
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value));
  }

  static toDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }

  static addDays(iso, days) {
    const date = Calendar.toDate(iso);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }

  static daysBetween(from, to) {
    return Math.round((Calendar.toDate(to) - Calendar.toDate(from)) / 86400000);
  }

  /** 0 = Sunday … 6 = Saturday. */
  static weekday(iso) {
    return Calendar.toDate(iso).getUTCDay();
  }

  /** The first date on or after `from` that falls on `weekday`. */
  static nextWeekday(weekday, from = Calendar.today()) {
    return Calendar.addDays(from, (weekday - Calendar.weekday(from) + 7) % 7);
  }

  static toMinutes(time) {
    return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  }

  static toTime(minutes) {
    return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  }

  /** "Sat 12 Dec" */
  static short(iso) {
    return Calendar.toDate(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  }

  /** "Sat, 12 Dec 2026" */
  static format(iso) {
    return Calendar.toDate(iso).toLocaleDateString("en-GB", {
      weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
    });
  }
}

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
