import { el } from "../shared/ui/dom.js";
import { Calendar } from "../shared/core/calendar.js";

/**
 * "My plan": the saved places, one group per day. Each can be opened or taken off the plan.
 * Redraws whenever the plan changes.
 */
export class PlanList {
  constructor(container, { service, plan, open, onChange }) {
    this.container = container;
    this.service = service;
    this.open = open;
    this.onChange = onChange;
    plan.onChange(() => this.render());
  }

  render() {
    const { entries } = this.service.savedPlaces();
    this.onChange?.(entries);
    if (!entries.length) {
      this.container.replaceChildren(el("p", { class: "empty" }, "Nothing saved yet. Open a place and choose “Save to my plan”."));
      return;
    }
    const days = Map.groupBy(entries, (e) => e.date);
    this.container.replaceChildren(...[...days].map(([date, list]) => el("section", { class: "plan-day" },
      el("h3", {}, Calendar.format(date)),
      el("ul", {}, list.map((entry) => el("li", { class: "plan-entry" },
        el("span", { class: "plan-time" }, entry.time || "Any time"),
        el("button", { type: "button", class: "link-button", onclick: () => this.open(entry.eateryId) }, entry.name),
        el("span", { class: "muted" }, entry.area),
        el("button", { type: "button", class: "button ghost small", "aria-label": `Remove ${entry.name} from ${Calendar.short(date)}`,
          onclick: () => this.service.removePlace({ eateryId: entry.eateryId, date }) }, "Remove")))))));
  }
}
