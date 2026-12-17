import { el, plural } from "../shared/ui/dom.js";
import { Money } from "../shared/core/money.js";
import { Geo } from "../shared/core/geo.js";
import { amenityLabel } from "../domain/amenities.js";
import { listingArt } from "./listing-art.js";

const STYLE_NAMES = { "tube-house": "Tube house", budget: "Budget", modern: "Modern", garden: "Garden house", lake: "By the lake", colonial: "Colonial villa" };

/** One homestay as a row. item: {listing, price (per night), total, freeRooms}. `me`: the visitor's point, if shared. */
export function listingCard(item, { nights, onOpen, me = null }) {
  const { listing } = item;
  const minutes = Geo.walkMinutes(listing.location, Geo.LAKE);
  return el("article", { class: "row-card listing-row" },
    el("button", { type: "button", class: "card-hit", "aria-label": `See ${listing.name}`, onclick: () => onOpen(listing.id) }),
    listingArt(listing),
    el("div", { class: "row-body" },
      el("div", { class: "row-top" },
        el("h3", {}, listing.name),
        el("span", { class: "walk", title: Geo.fromLake(listing.location) }, me ? Geo.howFar(listing.location, me)
          : minutes <= 25 ? `${minutes} min to the lake` : `${Geo.distanceKm(listing.location, Geo.LAKE).toFixed(1)} km to the lake`)),
      el("p", { class: "row-meta" }, `${listing.area} · ${STYLE_NAMES[listing.style] ?? listing.style} · hosts speak ${listing.hostLanguages.join(", ")}`),
      el("p", { class: "summary" }, listing.summary),
      el("div", { class: "row-foot" },
        el("ul", { class: "row-tags" },
          el("li", { class: "open" }, `${plural(item.freeRooms, "room")} free`),
          listing.freeCancelDays ? el("li", {}, "Free cancellation") : null,
          listing.amenities.slice(0, 2).map((id) => el("li", {}, amenityLabel(id)))),
        el("p", { class: "row-price" },
          el("strong", {}, Money.vnd(item.price)), " / night",
          el("span", { class: "row-total" }, `${Money.vnd(item.total)} for ${plural(nights, "night")}`)))));
}
