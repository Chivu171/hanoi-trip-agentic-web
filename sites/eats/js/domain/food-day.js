import { Geo } from "../shared/core/geo.js";
import { EateryFilter } from "./eatery-filter.js";

/**
 * The meals of a day out, each at a usual Hà Nội time, with the kinds of food that fit it.
 * Coffee stays coffee for a vegetarian; the other meals then take any vegetarian place.
 */
export const MEALS = {
  breakfast: { time: "07:30", cuisines: ["Phở", "Noodles", "Bánh mì", "Sticky rice"] },
  lunch: { time: "12:00", cuisines: ["Bún chả", "Vietnamese", "Home cooking", "Noodles"] },
  coffee: { time: "15:00", cuisines: ["Coffee", "Tea & juice", "Desserts"] },
  dinner: { time: "19:00", cuisines: ["Vietnamese", "Hotpot", "Grill & BBQ", "Seafood", "Home cooking"] },
  drinks: { time: "21:30", cuisines: ["Bars", "Beer & snacks"] },
};
export const MEAL_NAMES = Object.keys(MEALS);
export const DEFAULT_MEALS = ["breakfast", "lunch", "coffee", "dinner"];

/** A walk longer than this from the last stop makes a place a poor pick. */
const EASY_WALK = 15;
/** A place nobody listed hours for counts as this many minutes further away. */
const UNKNOWN_HOURS_COST = 12;
/** A place the Wikivoyage guide writes about counts as this many minutes nearer. */
const GUIDE_PICK_BONUS = 6;

/**
 * Plan a day of eating: for each meal, a place of the right kind that is open at that time,
 * a short walk from the last stop. Places known to be open come before places whose hours
 * nobody listed, and closed ones never come. Each meal also gets two other choices.
 * No DOM, no saving: the assistant shows the plan and the visitor picks.
 */
export class FoodDay {
  /**
   * @param eateries Every place.
   * @param options {date, start: {lat, lng}, meals, vegetarian}
   * @return [{meal, time, pick: {eatery, walk, km, open}, others: [{eatery, walk, km, open}]}]
   */
  static plan(eateries, { date, start = Geo.LAKE, meals = DEFAULT_MEALS, vegetarian = false }) {
    const used = new Set();
    let from = start;
    return meals.map((meal) => {
      const { time, cuisines } = MEALS[meal];
      const ranked = FoodDay.rank(eateries, { meal, cuisines, vegetarian, date, time, from, used });
      const [pick, ...others] = ranked;
      if (pick) {
        used.add(pick.eatery.id);
        from = pick.eatery.location;
      }
      return { meal, time, pick: pick ?? null, others: others.slice(0, 2) };
    });
  }

  /** The places that fit one meal, best first. */
  static rank(eateries, { meal, cuisines, vegetarian, date, time, from, used }) {
    const fits = (eatery) => (vegetarian && meal !== "coffee" ? EateryFilter.vegetarian(eatery) : cuisines.includes(eatery.cuisine));
    return eateries
      .filter((eatery) => !used.has(eatery.id) && fits(eatery))
      .map((eatery) => ({ eatery, open: EateryFilter.isOpen(eatery, { date, time }), walk: Geo.walkMinutes(from, eatery.location), km: Geo.distanceKm(from, eatery.location) }))
      .filter((option) => option.open !== false)
      .map((option) => ({ ...option, cost: FoodDay.cost(option) }))
      .sort((a, b) => a.cost - b.cost)
      .slice(0, 3)
      .map(({ cost, ...option }) => option);
  }

  /** Minutes of walking, plus a cost for unknown hours or a long walk, less for a guide pick. */
  static cost({ eatery, open, walk }) {
    return walk
      + (open === null ? UNKNOWN_HOURS_COST : 0)
      + (walk > EASY_WALK ? walk - EASY_WALK : 0)
      - (eatery.summary ? GUIDE_PICK_BONUS : 0);
  }
}
