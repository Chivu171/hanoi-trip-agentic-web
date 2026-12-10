import { el } from "../shared/ui/dom.js";
import { Money } from "../shared/core/money.js";
import { Calendar } from "../shared/core/calendar.js";
import { OpeningHours } from "../shared/core/opening-hours.js";
import { EateryFilter } from "../domain/eatery-filter.js";
import { eateryArt } from "./eatery-art.js";

/** One place to eat: {eatery, openNow, walk (minutes)}. `nearLabel` says what the walk is measured from. */
export function eateryCard(item, { nearLabel, onOpen }) {
  const { eatery } = item;
  return el("article", { class: "media-card eatery-card" },
    el("button", { type: "button", class: "card-hit", "aria-label": `About ${eatery.name}`, onclick: () => onOpen(eatery.id) }),
    eateryArt(eatery),
    el("div", { class: "card-body" },
      el("p", { class: "kicker" }, `${eatery.kind} · ${eatery.area} · ${item.walk} min walk ${nearLabel}`),
      el("h3", {}, eatery.name),
      el("p", { class: "summary" }, eatery.summary),
      el("ul", { class: "mini-tags" },
        el("li", { class: item.openNow ? "open" : "closed" }, item.openNow ? "Open now" : `Today ${OpeningHours.describeDay(eatery.hours, Calendar.today())}`),
        eatery.vegetarianFriendly ? el("li", {}, "Vegetarian-friendly") : null,
        el("li", {}, eatery.reservations ? "Takes reservations" : "Walk-in only")),
      el("p", { class: "price-line" }, el("strong", {}, EateryFilter.priceSymbol(eatery.priceLevel)), ` · about ${Money.vnd(eatery.avgSpend)} a person`)));
}
