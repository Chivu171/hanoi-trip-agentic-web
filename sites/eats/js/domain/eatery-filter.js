import { Geo } from "../shared/core/geo.js";
import { OpeningHours } from "../shared/core/opening-hours.js";

/** "Phở Gà" → "pho ga": lower case, no accents, so "pho" finds "Phở". */
export const fold = (text) => String(text ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/\s+/g, " ").trim();

/** The group that holds what no other group fits; it goes last in any list of groups. */
export const OTHER = "Other";

/**
 * Which places to eat match the guest's filters, and in what order.
 * Filters: {query, cuisine, priceLevels: [1, 2, 3, 4], vegetarian, open, at, near: {lat, lng}, sort}
 * `open` keeps places known to be open at `at` ({date, time}; no time: any time that day;
 * no `at`: now). Places whose hours nobody knows are left out by `open`, never guessed.
 * `openNow` is the older name for `open` and still works.
 */
export class EateryFilter {
  static matches(eatery, { query = "", cuisine = "", priceLevels = [], vegetarian = false, open = false, openNow = false, at = null }) {
    if (query && !EateryFilter.mentions(eatery, query)) return false;
    if (cuisine && eatery.cuisine !== cuisine) return false;
    if (priceLevels.length && !priceLevels.includes(eatery.priceLevel)) return false;
    if (vegetarian && !EateryFilter.vegetarian(eatery)) return false;
    if ((open || openNow) && EateryFilter.isOpen(eatery, at) !== true) return false;
    return true;
  }

  /** Does the name, English name, address (or street it is near) or area contain every word of the query? */
  static mentions(eatery, query) {
    const text = fold([eatery.name, eatery.nameEn, eatery.address, eatery.nearStreet, eatery.area, eatery.district].filter(Boolean).join(" "));
    return fold(query).split(" ").every((word) => text.includes(word));
  }

  /** Marked vegetarian on the map, or a vegetarian place. */
  static vegetarian(eatery) {
    return eatery.vegetarian === true || eatery.cuisine === "Vegetarian";
  }

  /** Open at {date, time}, on {date} at all, or (no `at`) right now. null: its hours are not known. */
  static isOpen(eatery, at = null) {
    if (!OpeningHours.known(eatery.hours)) return null;
    if (at?.time) return OpeningHours.isOpenAt(eatery.hours, at.date, at.time);
    if (at?.date) return OpeningHours.isOpenOn(eatery.hours, at.date);
    return OpeningHours.isOpenNow(eatery.hours);
  }

  /**
   * "near": by distance from a point (the lake if none). "price": cheapest first, places with
   * no known price last. "picks": places the Wikivoyage guide writes about first. Ties go by distance.
   */
  static sort(items, sort = "near", near = Geo.LAKE) {
    const distance = new Map(items.map((item) => [item.id, Geo.distanceKm(item.location, near)]));
    const byDistance = (a, b) => distance.get(a.id) - distance.get(b.id);
    const first = {
      near: () => 0,
      price: (a, b) => (a.eatery.priceLevel ?? 9) - (b.eatery.priceLevel ?? 9),
      picks: (a, b) => Number(!a.eatery.summary) - Number(!b.eatery.summary),
    }[sort] ?? (() => 0);
    return [...items].sort((a, b) => first(a, b) || byDistance(a, b));
  }

  /** [{cuisine, count}], most places first, "Other" last. */
  static cuisines(eateries) {
    const counts = new Map();
    for (const e of eateries) counts.set(e.cuisine, (counts.get(e.cuisine) ?? 0) + 1);
    return [...counts].map(([cuisine, count]) => ({ cuisine, count }))
      .sort((a, b) => (a.cuisine === OTHER) - (b.cuisine === OTHER) || b.count - a.count || a.cuisine.localeCompare(b.cuisine));
  }

  /** "₫" to "₫₫₫₫"; "" when the price is not known. */
  static priceSymbol(level) {
    return level ? "₫".repeat(level) : "";
  }
}
