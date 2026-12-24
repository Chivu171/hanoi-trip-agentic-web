import { Geo } from "../shared/core/geo.js";
import { OpeningHours } from "../shared/core/opening-hours.js";

/** "Phở Gà" → "pho ga": lower case, no accents, so "pho" finds "Phở". */
export const fold = (text) => String(text ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/\s+/g, " ").trim();

/** The group that holds what no other group fits; it goes last in any list of groups. */
export const OTHER = "Other";

/**
 * Which places to eat match the guest's filters, and in what order.
 * Filters: {query, cuisine, priceLevels: [1, 2, 3, 4], vegetarian, noOutdoor, open, at, near: {lat, lng}, sort}
 * `open` keeps places known to be open at `at` ({date, time}; no time: any time that day;
 * no `at`: now). Places whose hours nobody knows are left out by `open`, never guessed.
 * `openNow` is the older name for `open` and still works. `noOutdoor` leaves out the places the
 * data knows are outdoors (setting "outdoor": street stalls, seats outside only); the rest stay,
 * as nobody knows they are indoors (docs/data-pipeline-eats.md 8.7).
 */
export class EateryFilter {
  static matches(eatery, { query = "", cuisine = "", priceLevels = [], vegetarian = false, noOutdoor = false, open = false, openNow = false, at = null }) {
    if (query && !EateryFilter.mentions(eatery, query)) return false;
    if (cuisine && eatery.cuisine !== cuisine) return false;
    if (priceLevels.length && !priceLevels.includes(eatery.priceLevel)) return false;
    if (vegetarian && !EateryFilter.vegetarian(eatery)) return false;
    if (noOutdoor && eatery.setting === "outdoor") return false;
    if ((open || openNow) && EateryFilter.isOpen(eatery, at) !== true) return false;
    return true;
  }

  /**
   * Does every word of the query start a word of the name, English name, address (or street
   * it is near) or area? "phe la" finds "Phê La" and "Cà Phê La Place", not every "Cà Phê" by
   * "Hoàn Kiếm Lake" ("la" inside "lake" is no longer enough on its own: see relevance()).
   */
  static mentions(eatery, query) {
    const words = EateryFilter.words([eatery.name, eatery.nameEn, eatery.address, eatery.nearStreet, eatery.area, eatery.district].filter(Boolean).join(" "));
    return EateryFilter.words(query).every((q) => words.some((word) => word.startsWith(q)));
  }

  /**
   * How well a place answers the query, for putting the place asked for first:
   * 3 the name is the query ("Phê La"), 2 the name starts with it ("Phê La - Yên Phụ"),
   * 1 the name or the street holds it as whole words ("Cà Phê La Place", "11 Phố Hàng Bạc"),
   * 0 its words are only scattered ("Nhà Hang 33 Trúc Bạch" for "hang bac").
   */
  static relevance(eatery, query) {
    const q = EateryFilter.words(query).join(" ");
    if (!q) return 0;
    const phrase = (text) => EateryFilter.words(text).join(" ");
    const names = [eatery.name, eatery.nameEn].filter(Boolean).map(phrase);
    if (names.includes(q)) return 3;
    if (names.some((name) => name.startsWith(`${q} `))) return 2;
    const places = [...names, ...[eatery.address, eatery.nearStreet].filter(Boolean).map(phrase)];
    return places.some((text) => ` ${text} `.includes(` ${q} `)) ? 1 : 0;
  }

  /** "Phê La (Thành Thái)" → ["phe", "la", "thanh", "thai"]: folded, punctuation dropped. */
  static words(text) {
    return fold(text).split(/[^a-z0-9]+/).filter(Boolean);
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
  static sort(items, sort = "near", near = Geo.LAKE, query = "") {
    const distance = new Map(items.map((item) => [item.id, Geo.distanceKm(item.location, near)]));
    const byDistance = (a, b) => distance.get(a.id) - distance.get(b.id);
    // A name asked for comes first, then the chosen order.
    const relevance = new Map(query ? items.map((item) => [item.id, EateryFilter.relevance(item.eatery, query)]) : []);
    const byName = (a, b) => (relevance.get(b.id) ?? 0) - (relevance.get(a.id) ?? 0);
    const first = {
      near: () => 0,
      price: (a, b) => (a.eatery.priceLevel ?? 9) - (b.eatery.priceLevel ?? 9),
      picks: (a, b) => Number(!a.eatery.summary) - Number(!b.eatery.summary),
    }[sort] ?? (() => 0);
    return [...items].sort((a, b) => byName(a, b) || first(a, b) || byDistance(a, b));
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
