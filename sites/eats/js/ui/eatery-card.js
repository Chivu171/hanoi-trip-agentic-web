import { el } from "../shared/ui/dom.js";
import { Money } from "../shared/core/money.js";
import { Calendar } from "../shared/core/calendar.js";
import { OpeningHours } from "../shared/core/opening-hours.js";
import { EateryFilter } from "../domain/eatery-filter.js";
import { eateryArt } from "./eatery-art.js";

/**
 * One place to eat, as a row: picture, name and walk, what it is, a line about it, tags, price.
 * item: {eatery, openNow, openThen, walk}. `when` is "now" or e.g. "at 19:00" (see EatsSearchBar).
 */
export function eateryCard(item, { when = "now", nearName, photos, onOpen }) {
  const { eatery } = item;
  return el("article", { class: "row-card eatery-row" },
    el("button", { type: "button", class: "card-hit", "aria-label": `About ${eatery.name}`, onclick: () => onOpen(eatery.id) }),
    eateryArt(eatery, { photos }),
    el("div", { class: "row-body" },
      el("div", { class: "row-top" },
        el("h3", {}, eatery.name),
        el("span", { class: "walk", title: `Walking from ${nearName}` }, `${item.walk} min walk`)),
      el("p", { class: "row-meta" }, `${eatery.cuisine} · ${eatery.area} · ${EateryFilter.priceSymbol(eatery.priceLevel)}`),
      el("p", { class: "summary" }, eatery.summary),
      el("div", { class: "row-foot" },
        el("ul", { class: "row-tags" },
          openTag(item, when),
          eatery.vegetarianFriendly ? el("li", { class: "veg" }, "Veggie-friendly") : null,
          el("li", {}, eatery.reservations ? "Book a table" : "Walk in")),
        el("p", { class: "row-price" }, el("strong", {}, `≈ ${Money.compact(eatery.avgSpend)} ₫`), " / person"))));
}

function openTag(item, when) {
  if (when === "now") {
    return item.openNow
      ? el("li", { class: "open" }, "Open now")
      : el("li", { class: "closed" }, `Today ${OpeningHours.describeDay(item.eatery.hours, Calendar.today())}`);
  }
  return el("li", { class: item.openThen ? "open" : "closed" }, `${item.openThen ? "Open" : "Closed"} ${when}`);
}
