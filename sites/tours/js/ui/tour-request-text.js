import { Calendar } from "../shared/core/calendar.js";
import { Money } from "../shared/core/money.js";

/** How a tour request reads in "My requests". */
export function describeTourRequest(record) {
  const { item } = record;
  return {
    title: item.tourName,
    lines: [
      `${Calendar.short(item.date)} at ${item.start} · ${item.people} ${item.people > 1 ? "people" : "person"} · ${item.diet}`,
      `By ${item.operator} · meet at ${item.meetingPoint}`,
      `${Money.both(item.total)}, paid to your guide`,
    ],
  };
}
