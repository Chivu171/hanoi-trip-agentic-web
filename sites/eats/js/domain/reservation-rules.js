import { Calendar, WEEKDAYS } from "../shared/core/calendar.js";
import { OpeningHours } from "../shared/core/opening-hours.js";

/** Rules for a table request: {eateryId, date, time, people}. Returns messages by field. */
export class ReservationRules {
  static MAX_DAYS_AHEAD = 60;

  static check(eatery, { date, people }) {
    const errors = {};
    const today = Calendar.today();
    if (!eatery.reservations) return { eateryId: `${eatery.name} doesn't take reservations: just walk in.` };
    if (!Calendar.isDate(date)) errors.date = "Choose a date.";
    else if (date < today) errors.date = "That date has passed.";
    else if (Calendar.daysBetween(today, date) > ReservationRules.MAX_DAYS_AHEAD) errors.date = `Reservations open ${ReservationRules.MAX_DAYS_AHEAD} days ahead.`;
    else if (!OpeningHours.isOpenOn(eatery.hours, date)) errors.date = `${eatery.name} is closed on ${WEEKDAYS[Calendar.weekday(date)]}days.`;
    if (!Number.isInteger(people) || people < 1) errors.people = "Choose at least 1 person.";
    else if (people > eatery.reservations.maxParty) errors.people = `For more than ${eatery.reservations.maxParty}, message the restaurant.`;
    return errors;
  }
}
