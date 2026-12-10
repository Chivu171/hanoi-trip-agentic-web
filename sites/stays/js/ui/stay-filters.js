import { ChipGroup } from "../shared/ui/chip-group.js";
import { AMENITIES, FILTER_AMENITIES } from "../domain/amenities.js";

/** Area, must-have amenities, budget and sort order. value() gives the filter object. */
export class StayFilters {
  constructor({ areaGroup, amenityGroup, budget, sort }, areas) {
    this.budget = budget;
    this.sort = sort;
    this.listeners = new Set();
    this.areas = new ChipGroup(areaGroup, [{ value: "", label: "All areas" }, ...areas.map((a) => ({ value: a, label: a }))], { selected: [""], label: "Area" });
    this.amenities = new ChipGroup(amenityGroup, FILTER_AMENITIES.map((id) => ({ value: id, label: AMENITIES[id] })), { multiple: true, label: "Must have" });
    const emit = () => { for (const listener of this.listeners) listener(this.value()); };
    this.areas.onChange(emit);
    this.amenities.onChange(emit);
    budget.addEventListener("change", emit);
    sort.addEventListener("change", emit);
  }

  value() {
    return {
      area: this.areas.value(),
      amenities: this.amenities.value(),
      maxNightly: Number(this.budget.value) || 0,
      sort: this.sort.value,
    };
  }

  onChange(listener) {
    this.listeners.add(listener);
  }
}
