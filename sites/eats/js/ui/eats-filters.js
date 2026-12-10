import { ChipGroup } from "../shared/ui/chip-group.js";
import { EateryFilter } from "../domain/eatery-filter.js";

/**
 * Cuisine, price, vegetarian, open now, takes reservations, and sort order.
 * `near` (a point to sort by) comes from ?near=lat,lng when another site links here.
 */
export class EatsFilters {
  constructor({ cuisineGroup, priceGroup, vegetarian, openNow, reservable, sort }, cuisines, params = new URLSearchParams()) {
    this.vegetarian = vegetarian;
    this.openNow = openNow;
    this.reservable = reservable;
    this.sort = sort;
    this.near = EatsFilters.parseNear(params.get("near"));
    this.listeners = new Set();
    this.cuisines = new ChipGroup(cuisineGroup, [{ value: "", label: "Everything" }, ...cuisines.map((c) => ({ value: c, label: c }))], { selected: [""], label: "Cuisine" });
    this.prices = new ChipGroup(priceGroup, [1, 2, 3].map((level) => ({ value: String(level), label: EateryFilter.priceSymbol(level) })), { multiple: true, label: "Price" });
    const emit = () => { for (const listener of this.listeners) listener(this.value()); };
    this.cuisines.onChange(emit);
    this.prices.onChange(emit);
    for (const control of [vegetarian, openNow, reservable, sort]) control.addEventListener("change", emit);
  }

  static parseNear(text) {
    const [lat, lng] = String(text || "").split(",").map(Number);
    return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat - 21) < 1 && Math.abs(lng - 105.8) < 1 ? { lat, lng } : null;
  }

  value() {
    return {
      cuisine: this.cuisines.value(),
      priceLevels: this.prices.value().map(Number),
      vegetarian: this.vegetarian.checked,
      openNow: this.openNow.checked,
      reservable: this.reservable.checked,
      sort: this.sort.value,
      near: this.near || undefined,
    };
  }

  onChange(listener) {
    this.listeners.add(listener);
  }
}
