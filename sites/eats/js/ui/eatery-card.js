import { el } from "../shared/ui/dom.js";
import { Calendar } from "../shared/core/calendar.js";
import { OpeningHours } from "../shared/core/opening-hours.js";
import { EateryFilter } from "../domain/eatery-filter.js";
import { EateryLinks } from "../domain/eatery-links.js";
import { eateryArt } from "./eatery-art.js";

/**
 * One place to eat, as a row: picture with its number on the map, name and walk, what it is,
 * the guide's line about it (or its address), tags, price level.
 * item: {eatery, rank, openNow, openThen, walk}. `when` is "now" or e.g. "at 19:00" (see EatsSearchBar).
 */
export function eateryCard(item, { when = "now", nearName, photos, saved = false, onOpen }) {
  const { eatery } = item;
  const art = eateryArt(eatery, { photos });
  art.append(el("span", { class: "row-badge", "aria-hidden": "true" }, String(item.rank)));
  return el("article", { class: "row-card eatery-row" },
    el("button", { type: "button", class: "card-hit", "aria-label": `About ${eatery.name}`, onclick: () => onOpen(eatery.id) }),
    art,
    el("div", { class: "row-body" },
      el("div", { class: "row-top" },
        el("h3", {}, eatery.name),
        el("span", { class: "walk", title: `Walking from ${nearName}` }, walkText(item))),
      el("p", { class: "row-meta" }, [eatery.cuisine === "Other" ? eatery.kind : eatery.cuisine, eatery.area].join(" · ")),
      eatery.summary
        ? el("p", { class: "summary" }, firstSentence(eatery.summary))
        : el("p", { class: "summary muted" }, EateryLinks.where(eatery) ?? "Street address not listed"),
      el("div", { class: "row-foot" },
        el("ul", { class: "row-tags" },
          openTag(item, when),
          EateryFilter.vegetarian(eatery) ? el("li", { class: "veg" }, "Veggie-friendly") : null,
          eatery.summary ? el("li", { class: "guide" }, "In the guide") : null,
          saved ? el("li", { class: "saved" }, "★ In your plan") : null),
        eatery.priceLevel ? el("p", { class: "row-price", title: "Price level" }, el("strong", {}, EateryFilter.priceSymbol(eatery.priceLevel))) : null)));
}

/** "8 min walk" nearby, "3.2 km" further than half an hour on foot. */
function walkText({ walk, km }) {
  return walk <= 30 ? `${walk} min walk` : `${km.toFixed(1)} km`;
}

/** The guide's first sentence, so every row stays two lines at most. */
export function firstSentence(text) {
  const end = text.search(/[.!?](\s|$)/);
  return end > 0 && end < 180 ? text.slice(0, end + 1) : text.length > 180 ? `${text.slice(0, 177).trimEnd()}…` : text;
}

function openTag(item, when) {
  if (item.openThen === null) return el("li", { class: "unknown" }, "Hours not listed");
  if (when === "now") {
    return item.openNow
      ? el("li", { class: "open" }, "Open now")
      : el("li", { class: "closed" }, `Today ${OpeningHours.describeDay(item.eatery.hours, Calendar.today())}`);
  }
  return el("li", { class: item.openThen ? "open" : "closed" }, `${item.openThen ? "Open" : "Closed"} ${when}`);
}
