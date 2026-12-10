import { el } from "../shared/ui/dom.js";
import { Calendar } from "../shared/core/calendar.js";
import { Money } from "../shared/core/money.js";
import { TourSchedule } from "../domain/tour-schedule.js";
import { categoryArt } from "./art.js";

/** One tour in the list, with its next departure that has room. */
export function tourCard(item, { people, onOpen }) {
  const { tour, next } = item;
  return el("article", { class: "media-card tour-card" },
    el("button", { type: "button", class: "card-hit", "aria-label": `About ${tour.name}`, onclick: () => onOpen(tour.id) }),
    categoryArt(tour.category, tour.start),
    el("div", { class: "card-body" },
      el("p", { class: "kicker" }, `${tour.category} · ${tour.hours} h · by ${tour.operator.name}`),
      el("h3", {}, tour.name),
      el("p", { class: "summary" }, tour.summary),
      el("ul", { class: "mini-tags" },
        el("li", {}, `Runs ${TourSchedule.describeDays(tour)}`),
        el("li", {}, `Next: ${Calendar.short(next.date)} · ${next.seatsLeft} seats`)),
      el("p", { class: "price-line" }, el("strong", {}, Money.vnd(tour.price)), " per person",
        people > 1 ? el("span", { class: "muted" }, ` · ${Money.vnd(item.total)} for ${people}`) : null)));
}
