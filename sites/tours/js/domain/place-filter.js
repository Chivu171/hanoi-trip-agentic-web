import { OpeningHours } from "../shared/core/opening-hours.js";

/**
 * Which places match the guest's filters.
 * Filters: {category, openOn: "YYYY-MM-DD" or "", freeOnly}
 */
export class PlaceFilter {
  static matches(place, { category = "", openOn = "", freeOnly = false }) {
    if (category && place.category !== category) return false;
    if (openOn && !OpeningHours.isOpenOn(place.hours, openOn)) return false;
    if (freeOnly && place.ticket > 0) return false;
    return true;
  }

  static categories(places) {
    return [...new Set(places.map((p) => p.category))];
  }
}
