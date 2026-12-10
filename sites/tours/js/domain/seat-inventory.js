import { Calendar } from "../shared/core/calendar.js";
import { stableNumber } from "../shared/core/seed.js";

/**
 * Seats left on a departure. Seats are held by other guests (sample data: `fill` on the
 * tour's next departure on a weekday, otherwise a steady made-up number) and by this
 * guest's own pending or confirmed requests.
 */
export class SeatInventory {
  /**
   * :param heldSeats: a function returning this guest's holding requests,
   *   [{tourId, date, people}]
   */
  constructor(heldSeats) {
    this.heldSeats = heldSeats;
  }

  othersSeats(tour, date) {
    const fill = (tour.fill || []).find((f) => Calendar.nextWeekday(f.weekday) === date);
    if (fill) return fill.seats;
    return stableNumber(`${tour.id}|${date}`) % Math.max(1, tour.capacity - 2);
  }

  seatsLeft(tour, date) {
    const mine = this.heldSeats().filter((s) => s.tourId === tour.id && s.date === date).reduce((sum, s) => sum + s.people, 0);
    return Math.max(0, tour.capacity - this.othersSeats(tour, date) - mine);
  }
}
