import { el, plural } from "../shared/ui/dom.js";
import { Money } from "../shared/core/money.js";
import { Geo } from "../shared/core/geo.js";
import { amenityLabel } from "../domain/amenities.js";
import { listingArt } from "./listing-art.js";
import { StayRequestForm } from "./stay-request-form.js";
import { requestSentPanel } from "./request-sent.js";

/** Fills the drawer with one homestay: details, rooms for the chosen dates, and the request form. */
export class ListingDetail {
  constructor({ drawer, service, announcer }) {
    this.drawer = drawer;
    this.service = service;
    this.announcer = announcer;
  }

  open(listingId, stay) {
    const found = this.service.listing(listingId);
    if (!found.ok) return;
    const { listing } = found;
    const options = this.service.roomOptions(listing, stay);
    const firstFree = options.find((o) => o.free && o.fits);
    const form = new StayRequestForm({
      service: this.service, listing, stay, roomId: (firstFree || options[0]).room.id,
      onSent: (request) => this.showSent(listing, request),
    });
    this.drawer.open(listing.name,
      listingArt(listing, { large: true }),
      el("p", { class: "listing-area" }, `${listing.area} · ${listing.address} · ${Geo.fromLake(listing.location)}`),
      el("p", { class: "lead" }, listing.description),
      el("ul", { class: "facts" },
        el("li", {}, el("strong", {}, "Check-in "), `from ${listing.checkInFrom}`),
        el("li", {}, el("strong", {}, "Check-out "), `by ${listing.checkOutBy}`),
        el("li", {}, el("strong", {}, "Host speaks "), listing.hostLanguages.join(", ")),
        el("li", {}, el("strong", {}, "Free cancellation "), `up to ${plural(listing.freeCancelDays, "day")} before`)),
      el("ul", { class: "amenity-list" }, listing.amenities.map((id) => el("li", {}, amenityLabel(id)))),
      el("h3", { class: "section-title" }, "Rooms for your dates"),
      el("ul", { class: "room-list" }, options.map((o) => this.roomRow(o, form))),
      el("h3", { class: "section-title" }, "Request to book"),
      form.form);
  }

  roomRow({ room, free, fits, quote }, form) {
    const status = !fits ? `Sleeps ${room.maxGuests}` : free ? `${Money.vnd(quote.total)} total` : "Taken on these dates";
    return el("li", { class: `room-row${free && fits ? "" : " unavailable"}` },
      el("div", {}, el("strong", {}, room.name), el("span", { class: "muted" }, ` · ${room.beds}`)),
      el("div", { class: "room-side" },
        el("span", {}, `${Money.vnd(room.nightlyRate)}–${Money.compact(room.weekendRate)} / night`),
        el("span", { class: free && fits ? "ok-text" : "muted" }, status),
        free && fits ? el("button", { type: "button", class: "button ghost small", onclick: () => {
          form.form.elements.roomId.value = room.id;
          form.updateQuote();
          form.form.scrollIntoView({ behavior: "smooth", block: "start" });
        } }, "Choose") : null));
  }

  showSent(listing, request) {
    this.drawer.open("Request sent", requestSentPanel(listing, request, () => this.drawer.close()));
    this.announcer.say(`Request sent. Your code is ${request.code}.`);
  }
}
