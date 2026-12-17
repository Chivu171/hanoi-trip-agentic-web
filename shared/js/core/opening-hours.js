import { Calendar, WEEKDAYS } from "./calendar.js";

/** Day keys of the data pipeline's format, by weekday number (0 = Sunday). */
const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/**
 * Opening hours come in two shapes:
 *   hand-written: {"default": [["08:00", "17:00"]], "byWeekday": {"1": []}}
 *     "default" applies every day unless "byWeekday" (0 = Sunday) overrides it.
 *   data pipeline: {"mon": [["07:00", "23:00"]], …, "sun": []}
 * An empty list means closed that day. A window that ends after midnight either ends past
 * "24:00" ("25:30") or ends before it starts (["17:00", "02:00"]); both mean the same.
 * `null` hours mean nobody knows: never open, never closed, see `known`.
 */
export class OpeningHours {
  static known(hours) {
    return Boolean(hours);
  }

  static windows(hours, date) {
    if (!hours) return [];
    const weekday = Calendar.weekday(date);
    if (DAY_KEYS[weekday] in hours) return hours[DAY_KEYS[weekday]] || [];
    const special = hours.byWeekday && hours.byWeekday[String(weekday)];
    return special || hours.default || [];
  }

  /** [open, close] in minutes from that day's midnight; close > open, past 1440 after midnight. */
  static span([open, close]) {
    const start = Calendar.toMinutes(open);
    let end = Calendar.toMinutes(close);
    if (end <= start) end += 1440;
    return [start, end];
  }

  /** Does this window run past midnight? */
  static overnight(window) {
    return OpeningHours.span(window)[1] > 1440;
  }

  static isOpenOn(hours, date) {
    return OpeningHours.windows(hours, date).length > 0;
  }

  /** Is it open at a time on a date? Counts the previous evening's window if it runs past midnight. */
  static isOpenAt(hours, date, time) {
    const minutes = Calendar.toMinutes(time);
    const within = (windows, at) => windows.some((window) => {
      const [start, end] = OpeningHours.span(window);
      return at >= start && at < end;
    });
    return within(OpeningHours.windows(hours, date), minutes)
      || within(OpeningHours.windows(hours, Calendar.addDays(date, -1)), minutes + 1440);
  }

  /** Open right now (by the clock Calendar reads)? */
  static isOpenNow(hours) {
    return OpeningHours.isOpenAt(hours, Calendar.today(), Calendar.toTime(Calendar.nowMinutes()));
  }

  /**
   * "08:00–17:00" or "07:00–10:30, 17:00–22:00" or "Closed". With {nextDay: true} a window
   * past midnight reads "17:00–02:00 (next day)"; open all day reads "Open 24 hours".
   */
  static describeDay(hours, date, { nextDay = false } = {}) {
    const windows = OpeningHours.windows(hours, date);
    if (!windows.length) return "Closed";
    if (nextDay && windows.length === 1 && OpeningHours.span(windows[0]).join() === "0,1440") return "Open 24 hours";
    return windows.map((w) => {
      const late = nextDay && OpeningHours.overnight(w) && OpeningHours.span(w)[1] !== 1440;
      return `${w[0]}–${OpeningHours.clock(w[1])}${late ? " (next day)" : ""}`;
    }).join(", ");
  }

  /** One line per weekday, Monday first: [{day: "Mon", text: "08:00–17:00"}] */
  static week(hours, options = {}) {
    const monday = Calendar.nextWeekday(1, "2026-01-05");
    return [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const date = Calendar.addDays(monday, i);
      return { day: WEEKDAYS[Calendar.weekday(date)], weekday: Calendar.weekday(date), text: OpeningHours.describeDay(hours, date, options) };
    });
  }

  static clock(time) {
    const minutes = Calendar.toMinutes(time);
    return minutes >= 1440 ? Calendar.toTime(minutes - 1440) : time;
  }
}
