import { Geo } from "../shared/core/geo.js";
import { StayPricing } from "./stay-pricing.js";

/**
 * Which listings match the guest's filters, and in what order.
 * Filters: {area, amenities: [], maxNightly, sort: "recommended" | "price" | "lake"}
 */
export class ListingFilter {
  static matches(listing, { area = "", amenities = [], maxNightly = 0 }) {
    if (area && listing.area !== area) return false;
    if (amenities.some((id) => !listing.amenities.includes(id))) return false;
    if (maxNightly && StayPricing.fromRate(listing) > maxNightly) return false;
    return true;
  }

  static sort(items, sort = "recommended") {
    const sorted = [...items];
    if (sort === "price") sorted.sort((a, b) => a.price - b.price);
    if (sort === "lake") sorted.sort((a, b) => Geo.distanceKm(a.location, Geo.LAKE) - Geo.distanceKm(b.location, Geo.LAKE));
    return sorted;
  }

  /** Every area in the data, for the area filter. */
  static areas(listings) {
    return [...new Set(listings.map((l) => l.area))];
  }
}
