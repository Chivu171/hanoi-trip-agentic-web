import { Calendar } from "../shared/core/calendar.js";
import { Money } from "../shared/core/money.js";

/**
 * Prices a stay in a room, night by night: Friday and Saturday nights use the weekend
 * rate. The stay must already follow StayRules.
 */
export class StayPricing {
  static isWeekendNight(date) {
    return Calendar.weekday(date) >= 5;
  }

  static quote(room, { checkIn, checkOut }) {
    let weeknights = 0;
    let weekendNights = 0;
    for (let night = checkIn; night < checkOut; night = Calendar.addDays(night, 1)) {
      if (StayPricing.isWeekendNight(night)) weekendNights += 1;
      else weeknights += 1;
    }
    const lines = [];
    if (weeknights) lines.push({ label: "Sun–Thu nights", detail: `${weeknights} × ${Money.vnd(room.nightlyRate)}`, amount: weeknights * room.nightlyRate });
    if (weekendNights) lines.push({ label: "Fri–Sat nights", detail: `${weekendNights} × ${Money.vnd(room.weekendRate)}`, amount: weekendNights * room.weekendRate });
    const total = lines.reduce((sum, line) => sum + line.amount, 0);
    const nights = weeknights + weekendNights;
    return { nights, lines, total, perNight: Math.round(total / nights) };
  }

  /** The cheapest weeknight rate in a listing, for "from" prices. */
  static fromRate(listing) {
    return Math.min(...listing.rooms.map((room) => room.nightlyRate));
  }
}
