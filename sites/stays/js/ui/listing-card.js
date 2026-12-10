import { el, plural } from "../shared/ui/dom.js";
import { Money } from "../shared/core/money.js";
import { Geo } from "../shared/core/geo.js";
import { amenityLabel } from "../domain/amenities.js";
import { listingArt } from "./listing-art.js";

/** One search result: {listing, price (per night), total, freeRooms}. */
export function listingCard(item, { nights, onOpen }) {
  const { listing } = item;
  return el("article", { class: "listing-card" },
    el("button", { type: "button", class: "card-hit", "aria-label": `See ${listing.name}`, onclick: () => onOpen(listing.id) }),
    listingArt(listing),
    el("div", { class: "listing-body" },
      el("p", { class: "listing-area" }, `${listing.area} · ${Geo.fromLake(listing.location)}`),
      el("h3", {}, listing.name),
      el("p", { class: "listing-summary" }, listing.summary),
      el("ul", { class: "mini-tags" }, listing.amenities.slice(0, 3).map((id) => el("li", {}, amenityLabel(id)))),
      el("div", { class: "listing-price" },
        el("strong", {}, Money.vnd(item.price)), el("span", {}, " / night"),
        el("span", { class: "muted" }, ` · ${Money.vnd(item.total)} for ${plural(nights, "night")} · ${plural(item.freeRooms, "room")} free`))));
}
