import { ChipGroup } from "../shared/ui/chip-group.js";
import { EateryFilter } from "../domain/eatery-filter.js";

/**
 * The chip row under the search bar (price, open, vegetarian, reservations, cuisine) and
 * the sort order. Where and when come from EatsSearchBar.
 */
export class EatsFilters {
  constructor({ cuisineGroup, priceGroup, vegetarian, open, reservable, sort }, cuisines) {
    this.vegetarian = vegetarian;
    this.open = open;
    this.reservable = reservable;
    this.sort = sort;
    this.listeners = new Set();
    this.cuisines = new ChipGroup(cuisineGroup, [{ value: "", label: "Everything" }, ...cuisines.map((c) => ({ value: c, label: c }))], { selected: [""], label: "Cuisine" });
    this.prices = new ChipGroup(priceGroup, [1, 2, 3].map((level) => ({ value: String(level), label: EateryFilter.priceSymbol(level) })), { multiple: true, label: "Price" });
    const emit = () => { for (const listener of this.listeners) listener(this.value()); };
    this.cuisines.onChange(emit);
    this.prices.onChange(emit);
    for (const control of [vegetarian, open, reservable, sort]) control.addEventListener("change", emit);
  }

  /** Show only this kind of food (as if its chip were tapped). */
  chooseCuisine(cuisine) {
    if (this.cuisines.value() !== cuisine) this.cuisines.toggle(cuisine);
  }

  value() {
    return {
      cuisine: this.cuisines.value(),
      priceLevels: this.prices.value().map(Number),
      vegetarian: this.vegetarian.checked,
      open: this.open.checked,
      reservable: this.reservable.checked,
      sort: this.sort.value,
    };
  }

  onChange(listener) {
    this.listeners.add(listener);
  }
}
