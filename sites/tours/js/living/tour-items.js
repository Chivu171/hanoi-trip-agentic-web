import { Calendar } from "../shared/core/calendar.js";

/**
 * The visitor's tour requests still holding a seat, as items for the plan checks
 * (shared/core/plan-risk.js): from the start to the end of the tour, weather for outdoor tours.
 */
export function tourItems(ledger, tours) {
  return ledger.holding().map((record) => {
    const { item } = record;
    const tour = tours.byId(item.tourId);
    const end = Calendar.toMinutes(item.start) + Math.round((tour?.hours ?? 2) * 60);
    return {
      id: record.code, site: "tours", kind: "tour", name: item.tourName, where: item.meetingPoint, date: item.date,
      start: item.start, end: Calendar.toTime(end % 1440), weather: tour?.setting === "outdoor", closed: null,
    };
  });
}
