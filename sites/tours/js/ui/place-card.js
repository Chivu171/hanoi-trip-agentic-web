import { el } from "../shared/ui/dom.js";
import { Money } from "../shared/core/money.js";
import { Geo } from "../shared/core/geo.js";
import { categoryArt } from "./art.js";

/** One place in the list. `number` matches its pin on the map. */
export function placeCard(item, number, { onOpen }) {
  const { place } = item;
  return el("article", { class: "media-card place-card" },
    el("button", { type: "button", class: "card-hit", "aria-label": `About ${place.name}`, onclick: () => onOpen(place.id) }),
    categoryArt(place.category, String(number)),
    el("div", { class: "card-body" },
      el("p", { class: "kicker" }, `${place.category} · ${Geo.fromLake(place.location)}`),
      el("h3", {}, place.name),
      el("p", { class: "vi" }, place.nameVi),
      el("p", { class: "summary" }, place.summary),
      el("ul", { class: "mini-tags" },
        el("li", {}, item.hoursText === "Closed" ? "Closed that day" : item.hoursText),
        el("li", {}, place.ticket ? Money.vnd(place.ticket) : "Free"),
        el("li", {}, `${place.minutes} min`))));
}
