import { el } from "../shared/ui/dom.js";
import { ChipGroup } from "../shared/ui/chip-group.js";
import { EateryFilter } from "../domain/eatery-filter.js";

/**
 * The filter strip under the search bar (name, kind of food, price, open, vegetarian) and
 * the sort order. Where and when come from EatsSearchBar.
 * :param cuisines: [{cuisine, count}] as EatsService.cuisines() gives them.
 */
export class EatsFilters {
  constructor({ query, cuisine, priceGroup, vegetarian, open, sort }, cuisines) {
    this.query = query;
    this.cuisine = cuisine;
    this.vegetarian = vegetarian;
    this.open = open;
    this.sort = sort;
    this.listeners = new Set();
    cuisine.replaceChildren(el("option", { value: "" }, "All food"), ...cuisines.map((c) => el("option", { value: c.cuisine }, `${c.cuisine} (${c.count})`)));
    this.prices = new ChipGroup(priceGroup, [1, 2, 3, 4].map((level) => ({ value: String(level), label: EateryFilter.priceSymbol(level) })), { multiple: true, label: "Price" });
    const emit = () => { for (const listener of this.listeners) listener(this.value()); };
    let typing = 0;
    query.addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(emit, 200); });
    this.prices.onChange(emit);
    for (const control of [cuisine, vegetarian, open, sort]) control.addEventListener("change", emit);
    this.emit = emit;
  }

  /** Show only this kind of food (as if it were picked in the list). */
  chooseCuisine(cuisine) {
    if (this.cuisine.value === cuisine) return;
    this.cuisine.value = cuisine;
    this.emit();
  }

  value() {
    return {
      query: this.query.value.trim(),
      cuisine: this.cuisine.value,
      priceLevels: this.prices.value().map(Number),
      vegetarian: this.vegetarian.checked,
      open: this.open.checked,
      sort: this.sort.value,
    };
  }

  onChange(listener) {
    this.listeners.add(listener);
  }
}
