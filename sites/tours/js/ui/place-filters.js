import { ChipGroup } from "../shared/ui/chip-group.js";

/** Category, "open on" date and free-only toggle for places. */
export class PlaceFilters {
  constructor({ panel, categoryGroup, openOn, freeOnly }, categories) {
    this.panel = panel;
    this.openOn = openOn;
    this.freeOnly = freeOnly;
    this.listeners = new Set();
    this.categories = new ChipGroup(categoryGroup, [{ value: "", label: "Everything" }, ...categories.map((c) => ({ value: c, label: c }))], { selected: [""], label: "Kind of place" });
    const emit = () => { for (const listener of this.listeners) listener(); };
    this.categories.onChange(emit);
    openOn.addEventListener("change", emit);
    freeOnly.addEventListener("change", emit);
  }

  value() {
    return { category: this.categories.value(), openOn: this.openOn.value, freeOnly: this.freeOnly.checked };
  }

  onChange(listener) {
    this.listeners.add(listener);
  }
}
