import { Geo } from "../shared/core/geo.js";
import { OpeningHours } from "../shared/core/opening-hours.js";

/**
 * Which places to eat match the guest's filters, and in what order.
 * Filters: {cuisine, priceLevels: [1, 2, 3], vegetarian, open, at, reservable, near: {lat, lng}, sort}
 * `open` keeps places open at `at` ({date, time}; no time: any time that day; no `at`: now).
 * `openNow` is the older name for `open` and still works.
 */
export class EateryFilter {
  static matches(eatery, { cuisine = "", priceLevels = [], vegetarian = false, open = false, openNow = false, at = null, reservable = false }) {
    if (cuisine && eatery.cuisine !== cuisine) return false;
    if (priceLevels.length && !priceLevels.includes(eatery.priceLevel)) return false;
    if (vegetarian && !eatery.vegetarianFriendly) return false;
    if ((open || openNow) && !EateryFilter.isOpen(eatery, at)) return false;
    if (reservable && !eatery.reservations) return false;
    return true;
  }

  /** Open at {date, time}, on {date} at all, or (no `at`) right now. */
  static isOpen(eatery, at = null) {
    if (at?.time) return OpeningHours.isOpenAt(eatery.hours, at.date, at.time);
    if (at?.date) return OpeningHours.isOpenOn(eatery.hours, at.date);
    return OpeningHours.isOpenNow(eatery.hours);
  }

  /** "near" sorts by distance from a point (the lake if none); "price" by average spend. */
  static sort(items, sort = "near", near = Geo.LAKE) {
    const sorted = [...items];
    if (sort === "near") sorted.sort((a, b) => Geo.distanceKm(a.location, near) - Geo.distanceKm(b.location, near));
    if (sort === "price") sorted.sort((a, b) => a.eatery.avgSpend - b.eatery.avgSpend);
    return sorted;
  }

  static cuisines(eateries) {
    return [...new Set(eateries.map((e) => e.cuisine))];
  }

  /** "₫", "₫₫" or "₫₫₫" */
  static priceSymbol(level) {
    return "₫".repeat(level);
  }
}
