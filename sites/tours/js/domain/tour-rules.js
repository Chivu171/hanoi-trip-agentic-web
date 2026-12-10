import { Calendar } from "../shared/core/calendar.js";
import { TourSchedule } from "./tour-schedule.js";

/** Rules for a tour request: {tourId, date, people, diet}. Returns messages by field. */
export class TourRules {
  static MAX_DAYS_AHEAD = 90;
  static MAX_PEOPLE = 8;
  static MAX_RANGE_DAYS = 14;

  static checkDate(date, field = "date") {
    const today = Calendar.today();
    if (!Calendar.isDate(date)) return { [field]: "Choose a date." };
    if (date < today) return { [field]: "That date has passed." };
    if (Calendar.daysBetween(today, date) > TourRules.MAX_DAYS_AHEAD) return { [field]: `Tours can be requested up to ${TourRules.MAX_DAYS_AHEAD} days ahead.` };
    return {};
  }

  static checkRange(from, until) {
    const errors = { ...TourRules.checkDate(from, "from"), ...TourRules.checkDate(until, "until") };
    if (!errors.from && !errors.until) {
      if (until < from) errors.until = "The last day must be on or after the first.";
      else if (Calendar.daysBetween(from, until) >= TourRules.MAX_RANGE_DAYS) errors.until = `Look up to ${TourRules.MAX_RANGE_DAYS} days at a time.`;
    }
    return errors;
  }

  static checkPeople(people) {
    if (!Number.isInteger(people) || people < 1) return { people: "Choose at least 1 person." };
    if (people > TourRules.MAX_PEOPLE) return { people: `Groups over ${TourRules.MAX_PEOPLE}: please message the operator.` };
    return {};
  }

  static check(tour, request) {
    const errors = { ...TourRules.checkDate(request.date), ...TourRules.checkPeople(request.people) };
    if (!errors.date && !TourSchedule.runsOn(tour, request.date)) errors.date = `${tour.name} runs ${TourSchedule.describeDays(tour)}.`;
    else if (!errors.date && TourSchedule.hasStarted(tour, request.date)) errors.date = "Today's departure has already left.";
    if (request.diet && !tour.diets.includes(request.diet)) errors.diet = `Choose one of: ${tour.diets.join(", ")}.`;
    return errors;
  }
}
