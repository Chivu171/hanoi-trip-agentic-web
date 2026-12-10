import { Geo } from "../shared/core/geo.js";
import { OpeningHours } from "../shared/core/opening-hours.js";

/**
 * Which places to eat match the guest's filters, and in what order.
 * Filters: {cuisine, priceLevels: [1, 2, 3], vegetarian, openNow, reservable, near: {lat, lng}, sort}
 */
export class EateryFilter {
  static matches(eatery, { cuisine = "", priceLevels = [], vegetarian = false, openNow = false, reservable = false }) {
    if (cuisine && eatery.cuisine !== cuisine) return false;
    if (priceLevels.length && !priceLevels.includes(eatery.priceLevel)) return false;
    if (vegetarian && !eatery.vegetarianFriendly) return false;
    if (openNow && !OpeningHours.isOpenNow(eatery.hours)) return false;
    if (reservable && !eatery.reservations) return false;
    return true;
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
