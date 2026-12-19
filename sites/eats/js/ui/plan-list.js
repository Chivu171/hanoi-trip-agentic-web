import { el } from "../shared/ui/dom.js";
import { Calendar } from "../shared/core/calendar.js";
import { PlanCalendar } from "../domain/plan-calendar.js";
import { downloadText } from "./download.js";

/**
 * "My plan": the saved places, one group per day. Each can be opened or taken off the plan,
 * says when it is closed at the time saved, and the whole plan goes to the guest's calendar
 * as an .ics file. Redraws whenever the plan changes.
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
    const toCalendar = el("button", { type: "button", class: "button ghost small plan-export",
      onclick: () => downloadText(PlanCalendar.fileName(), PlanCalendar.ics(entries, (id) => this.service.eatery(id).eatery)) },
    "📅 Add to my calendar (.ics)");
    this.container.replaceChildren(el("div", { class: "plan-tools" }, toCalendar), ...[...days].map(([date, list]) => el("section", { class: "plan-day" },
      el("h3", {}, Calendar.format(date)),
      el("ul", {}, list.map((entry) => el("li", { class: "plan-entry" },
        el("span", { class: "plan-time" }, entry.time || "Any time"),
        el("button", { type: "button", class: "link-button", onclick: () => this.open(entry.eateryId) }, entry.name),
        el("span", { class: "muted" }, entry.area, this.warning(entry)),
        el("button", { type: "button", class: "button ghost small", "aria-label": `Remove ${entry.name} from ${Calendar.short(date)}`,
          onclick: () => this.service.removePlace({ eateryId: entry.eateryId, date }) }, "Remove")))))));
  }

  /** " · Closed at 19:00 (open 06:00–10:00)" when the place is closed when the guest means to go. */
  warning(entry) {
    const { open, hours } = this.service.entryStatus(entry);
    if (open !== false) return "";
    return el("strong", { class: "plan-warning" }, ` · Closed ${entry.time ? `at ${entry.time}` : "that day"}${hours ? ` (open ${hours})` : ""}`);
  }
}
