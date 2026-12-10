import { Calendar, WEEKDAYS } from "./calendar.js";

/**
 * Opening hours in the data look like:
 *   {"default": [["08:00", "17:00"]], "byWeekday": {"1": []}}
 * "default" applies every day unless "byWeekday" (0 = Sunday) overrides it; an empty
 * list means closed. Windows that end after midnight use times past "24:00", e.g. "25:30".
 */
export class OpeningHours {
  static windows(hours, date) {
    const special = hours.byWeekday && hours.byWeekday[String(Calendar.weekday(date))];
    return special || hours.default || [];
  }

  static isOpenOn(hours, date) {
    return OpeningHours.windows(hours, date).length > 0;
  }

  /** Is it open at a time on a date? Counts the previous evening's window if it runs past midnight. */
  static isOpenAt(hours, date, time) {
    const minutes = Calendar.toMinutes(time);
    const within = (windows, at) => windows.some(([open, close]) => at >= Calendar.toMinutes(open) && at < Calendar.toMinutes(close));
    return within(OpeningHours.windows(hours, date), minutes)
      || within(OpeningHours.windows(hours, Calendar.addDays(date, -1)), minutes + 1440);
  }

  /** Open right now (by the clock Calendar reads)? */
  static isOpenNow(hours) {
    return OpeningHours.isOpenAt(hours, Calendar.today(), Calendar.toTime(Calendar.nowMinutes()));
  }

  /** "08:00–17:00" or "07:00–10:30, 17:00–22:00" or "Closed" */
  static describeDay(hours, date) {
    const windows = OpeningHours.windows(hours, date);
    return windows.length ? windows.map(([a, b]) => `${a}–${OpeningHours.clock(b)}`).join(", ") : "Closed";
  }

  /** One line per weekday, Monday first: [{day: "Mon", text: "08:00–17:00"}] */
  static week(hours) {
    const monday = Calendar.nextWeekday(1, "2026-01-05");
    return [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const date = Calendar.addDays(monday, i);
      return { day: WEEKDAYS[Calendar.weekday(date)], weekday: Calendar.weekday(date), text: OpeningHours.describeDay(hours, date) };
    });
  }

  static clock(time) {
    const minutes = Calendar.toMinutes(time);
    return minutes >= 1440 ? Calendar.toTime(minutes - 1440) : time;
  }
}
