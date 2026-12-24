import { Calendar } from "../shared/core/calendar.js";

/** A saved meal lasts an hour for the weather check (docs/living-itinerary.md 2.1). */
const MEAL_MINUTES = 60;

/**
 * The visitor's trip plan as items for the plan checks (shared/core/plan-risk.js). Weather
 * matters only at a place the data knows is outdoors (a street stall, seats outside only), and
 * only with a time saved; the place's hours say closed only when they are known.
 */
export function eatsItems(service) {
  return service.savedPlaces().entries.map((entry) => {
    const eatery = service.eateries.byId(entry.eateryId);
    const status = service.entryStatus(entry);
    const start = entry.time || null;
    return {
      id: entry.eateryId, site: "eats", kind: "meal", name: entry.name, area: entry.area, date: entry.date,
      start, end: start ? Calendar.toTime((Calendar.toMinutes(start) + MEAL_MINUTES) % 1440) : null,
      weather: eatery?.setting === "outdoor",
      closed: status.open === false ? { hours: status.hours ?? "Closed", source: hoursSource(eatery) } : null,
    };
  });
}

/** Where the place's hours came from: OpenStreetMap leads in the data pipeline. */
function hoursSource(eatery) {
  const names = (eatery?.sources ?? []).map((s) => s.name);
  return names.includes("OpenStreetMap") ? "OpenStreetMap" : names[0] ?? "the place's listing";
}
