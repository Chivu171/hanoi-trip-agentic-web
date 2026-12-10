import { el } from "../shared/ui/dom.js";
import { Calendar } from "../shared/core/calendar.js";
import { Money } from "../shared/core/money.js";
import { TourSchedule } from "../domain/tour-schedule.js";
import { rowPicture } from "./place-card.js";

/** One tour as a row, with its next departure that has room. `photo` is its first stop's. */
export function tourCard(item, { people, photo, onOpen }) {
  const { tour, next } = item;
  return el("article", { class: "row-card tour-row" },
    el("button", { type: "button", class: "card-hit", "aria-label": `About ${tour.name}`, onclick: () => onOpen(tour.id) }),
    rowPicture(photo, tour.category, tour.start),
    el("div", { class: "row-body" },
      el("div", { class: "row-top" },
        el("h3", {}, tour.name),
        el("span", { class: "walk" }, `${tour.hours} h`)),
      el("p", { class: "row-meta" }, `${tour.category} · by ${tour.operator.name}`),
      el("p", { class: "summary" }, tour.summary),
      el("div", { class: "row-foot" },
        el("ul", { class: "row-tags" },
          el("li", { class: "open" }, `Next: ${Calendar.short(next.date)} · ${next.seatsLeft} seats`),
          el("li", {}, `Runs ${TourSchedule.describeDays(tour)}`)),
        el("p", { class: "row-price" }, el("strong", {}, Money.vnd(tour.price)), " / person",
          people > 1 ? el("span", { class: "row-total" }, `${Money.vnd(item.total)} for ${people}`) : null))));
}
