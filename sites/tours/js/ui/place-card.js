import { el } from "../shared/ui/dom.js";
import { Money } from "../shared/core/money.js";
import { Geo } from "../shared/core/geo.js";
import { categoryArt } from "./art.js";
import { photoFigure } from "../shared/ui/photos.js";

/** One place as a row. `number` matches its pin on the map. `me`: the visitor's point, to say how far from them. */
export function placeCard(item, number, { photo, onOpen, me = null }) {
  const { place } = item;
  const minutes = Geo.walkMinutes(place.location, Geo.LAKE);
  return el("article", { class: "row-card place-row" },
    el("button", { type: "button", class: "card-hit", "aria-label": `About ${place.name}`, onclick: () => onOpen(place.id) }),
    rowPicture(photo, place.category, String(number)),
    el("div", { class: "row-body" },
      el("div", { class: "row-top" },
        el("h3", {}, place.name),
        el("span", { class: "walk", title: Geo.fromLake(place.location) }, me ? Geo.howFar(place.location, me)
          : minutes <= 25 ? `${minutes} min from the lake` : `${Geo.distanceKm(place.location, Geo.LAKE).toFixed(1)} km from the lake`)),
      el("p", { class: "row-meta" }, el("span", { class: "vi" }, place.nameVi), ` · ${place.category}`),
      el("p", { class: "summary" }, place.summary),
      el("div", { class: "row-foot" },
        el("ul", { class: "row-tags" },
          el("li", { class: item.hoursText === "Closed" ? "closed" : "open" }, item.hoursText === "Closed" ? "Closed that day" : item.hoursText),
          el("li", {}, `${place.minutes} min visit`)),
        el("p", { class: "row-price" }, el("strong", {}, place.ticket ? Money.vnd(place.ticket) : "Free"), place.ticket ? " ticket" : " to enter"))));
}

/** The row's picture: the photo with a numbered badge, or a pattern if there's no photo. */
export function rowPicture(photo, category, badge) {
  if (!photo) return categoryArt(category, badge, { row: true });
  const figure = photoFigure(photo, { className: "row-art" });
  figure.append(el("span", { class: "row-badge", "aria-hidden": "true" }, badge));
  return figure;
}
