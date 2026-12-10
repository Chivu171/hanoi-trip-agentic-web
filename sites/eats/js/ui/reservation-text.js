import { Calendar } from "../shared/core/calendar.js";

/** How a table request reads in "My requests". */
export function describeReservation(record) {
  const { item } = record;
  return {
    title: item.eateryName,
    lines: [`Table for ${item.people} · ${Calendar.short(item.date)} at ${item.time}`, item.address],
  };
}
