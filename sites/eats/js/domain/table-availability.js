import { Calendar } from "../shared/core/calendar.js";
import { stableNumber } from "../shared/core/seed.js";
import { TableSlots } from "./table-slots.js";

/**
 * Which tables are free. Tables are held by other diners (sample data: the restaurant's
 * `busy` windows on the next matching weekday, plus a steady made-up fill) and by this
 * guest's own pending or confirmed requests.
 */
export class TableAvailability {
  /**
   * :param heldTables: a function returning this guest's holding requests,
   *   [{eateryId, table, date, time}]
   */
  constructor(heldTables) {
    this.heldTables = heldTables;
  }

  isBusyWindow(eatery, date, time) {
    const minutes = Calendar.toMinutes(time);
    return eatery.reservations.busy.some((b) => Calendar.nextWeekday(b.weekday) === date
      && minutes >= Calendar.toMinutes(b.from) && minutes <= Calendar.toMinutes(b.to));
  }

  /** Is table number `table` (its index) held at `time` on `date`? */
  isTaken(eatery, table, date, time) {
    if (this.isBusyWindow(eatery, date, time)) return true;
    const sampleFill = TableSlots.times(eatery, date).some((slot) => TableSlots.overlap(slot, time)
      && stableNumber(`${eatery.id}|${table}|${date}|${slot}`) % 9 === 0);
    if (sampleFill) return true;
    return this.heldTables().some((h) => h.eateryId === eatery.id && h.table === table && h.date === date && TableSlots.overlap(h.time, time));
  }

  /** The index of the smallest free table that seats the party, or -1. */
  freeTable(eatery, date, time, people) {
    const order = eatery.reservations.tables.map((seats, index) => ({ seats, index }))
      .filter((t) => t.seats >= people)
      .sort((a, b) => a.seats - b.seats);
    const found = order.find((t) => !this.isTaken(eatery, t.index, date, time));
    return found ? found.index : -1;
  }

  /** Every bookable time on a date, with whether a table fits the party. */
  times(eatery, date, people) {
    return TableSlots.times(eatery, date).map((time) => ({ time, free: this.freeTable(eatery, date, time, people) >= 0 }));
  }
}
