import { Calendar, WEEKDAYS } from "../shared/core/calendar.js";

/** When tours run. A tour lists the weekdays it runs (0 = Sunday) and a start time. */
export class TourSchedule {
  static runsOn(tour, date) {
    return tour.days.includes(Calendar.weekday(date));
  }

  /** "every day" or "Tue, Thu, Sun" (Monday first). */
  static describeDays(tour) {
    if (tour.days.length === 7) return "every day";
    return [1, 2, 3, 4, 5, 6, 0].filter((d) => tour.days.includes(d)).map((d) => WEEKDAYS[d]).join(", ");
  }

  /** The dates a tour runs from `from` to `until`, inclusive. */
  static dates(tour, from, until) {
    const dates = [];
    for (let day = from; day <= until; day = Calendar.addDays(day, 1)) {
      if (TourSchedule.runsOn(tour, day)) dates.push(day);
    }
    return dates;
  }

  /** Has today's departure already left? Tours can't be requested after they start. */
  static hasStarted(tour, date) {
    return date === Calendar.today() && Calendar.nowMinutes() >= Calendar.toMinutes(tour.start);
  }
}
