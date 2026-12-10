import { Calendar } from "../shared/core/calendar.js";

/**
 * The rules for a stay's dates and guests. Returns messages by field; empty means fine.
 * A stay: {checkIn, checkOut, guests}.
 */
export class StayRules {
  static MAX_NIGHTS = 30;
  static MAX_DAYS_AHEAD = 365;

  static checkDates({ checkIn, checkOut }) {
    const errors = {};
    const today = Calendar.today();
    if (!Calendar.isDate(checkIn)) errors.checkIn = "Choose a check-in date.";
    else if (checkIn < today) errors.checkIn = "Check-in can't be in the past.";
    else if (Calendar.daysBetween(today, checkIn) > StayRules.MAX_DAYS_AHEAD) errors.checkIn = "We take requests up to a year ahead.";
    if (!Calendar.isDate(checkOut)) errors.checkOut = "Choose a check-out date.";
    else if (!errors.checkIn) {
      const nights = Calendar.daysBetween(checkIn, checkOut);
      if (nights < 1) errors.checkOut = "Check-out must be after check-in.";
      else if (nights > StayRules.MAX_NIGHTS) errors.checkOut = `Stays can be up to ${StayRules.MAX_NIGHTS} nights.`;
    }
    return errors;
  }

  static checkGuests(guests, maxGuests) {
    if (!Number.isInteger(guests) || guests < 1) return { guests: "Choose at least 1 guest." };
    if (maxGuests !== undefined && guests > maxGuests) return { guests: `This room sleeps up to ${maxGuests}.` };
    return {};
  }

  static check(stay, room) {
    return { ...StayRules.checkDates(stay), ...StayRules.checkGuests(stay.guests, room?.maxGuests) };
  }

  static nights({ checkIn, checkOut }) {
    return Calendar.daysBetween(checkIn, checkOut);
  }
}
