import { Calendar } from "../shared/core/calendar.js";
import { OpeningHours } from "../shared/core/opening-hours.js";

/** The reservation times a restaurant offers on a date: every 30 minutes, last seating an hour before closing. */
export class TableSlots {
  static STEP_MINUTES = 30;
  static LAST_SEATING_BEFORE_CLOSE = 60;
  static SEATING_MINUTES = 90;
  /** Same-day requests need this much notice. */
  static NOTICE_MINUTES = 60;

  static times(eatery, date) {
    const times = [];
    for (const [open, close] of OpeningHours.windows(eatery.hours, date)) {
      const last = Math.min(Calendar.toMinutes(close), 1440) - TableSlots.LAST_SEATING_BEFORE_CLOSE;
      for (let t = Calendar.toMinutes(open); t <= last; t += TableSlots.STEP_MINUTES) times.push(Calendar.toTime(t));
    }
    const soonest = date === Calendar.today() ? Calendar.nowMinutes() + TableSlots.NOTICE_MINUTES : 0;
    return times.filter((time) => Calendar.toMinutes(time) >= soonest);
  }

  /** Do two seatings starting at these times overlap? */
  static overlap(timeA, timeB) {
    return Math.abs(Calendar.toMinutes(timeA) - Calendar.toMinutes(timeB)) < TableSlots.SEATING_MINUTES;
  }
}
