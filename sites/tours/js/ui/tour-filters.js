import { ChipGroup } from "../shared/ui/chip-group.js";
import { Calendar } from "../shared/core/calendar.js";
import { showErrors, clearErrors } from "../shared/ui/forms.js";

/**
 * Dates, group size and kind of tour. Starts from ?date=&until=&people= when another site
 * links here, otherwise the next 7 days.
 */
export class TourFilters {
  constructor({ panel, form, categoryGroup }, categories, params = new URLSearchParams()) {
    this.panel = panel;
    this.form = form;
    this.listeners = new Set();
    const today = Calendar.today();
    for (const input of form.querySelectorAll('input[type="date"]')) input.min = today;
    const from = Calendar.isDate(params.get("date")) && params.get("date") >= today ? params.get("date") : today;
    const until = Calendar.isDate(params.get("until")) && params.get("until") >= from ? params.get("until") : Calendar.addDays(from, 6);
    form.elements.from.value = from;
    form.elements.until.value = until;
    const people = Number(params.get("people"));
    if (people >= 1 && people <= 8) form.elements.people.value = String(people);
    this.categories = new ChipGroup(categoryGroup, [{ value: "", label: "All tours" }, ...categories.map((c) => ({ value: c, label: c }))], { selected: [""], label: "Kind of tour" });
    const emit = () => { for (const listener of this.listeners) listener(); };
    this.categories.onChange(emit);
    form.addEventListener("change", emit);
    form.addEventListener("submit", (event) => { event.preventDefault(); emit(); });
  }

  value() {
    return {
      from: this.form.elements.from.value,
      until: this.form.elements.until.value,
      people: Number(this.form.elements.people.value),
      category: this.categories.value(),
    };
  }

  showErrors(errors) {
    if (errors) showErrors(this.form, errors);
    else clearErrors(this.form);
  }

  onChange(listener) {
    this.listeners.add(listener);
  }
}
