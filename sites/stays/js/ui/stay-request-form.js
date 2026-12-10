import { el } from "../shared/ui/dom.js";
import { readForm, showErrors } from "../shared/ui/forms.js";
import { contactFields } from "../shared/ui/contact-fields.js";
import { quoteTable } from "../shared/ui/quote-table.js";
import { firstError } from "../shared/core/result.js";

/**
 * The booking request form inside a listing's panel: room, dates, guests, a live price
 * and the guest's details. On success it calls onSent(request).
 */
export class StayRequestForm {
  constructor({ service, listing, stay, roomId, onSent }) {
    this.service = service;
    this.listing = listing;
    this.onSent = onSent;
    this.quoteBox = el("div", { class: "quote", "aria-live": "polite" });
    this.form = el("form", { class: "request-form", novalidate: true, onsubmit: (e) => this.submit(e), onchange: () => this.updateQuote() },
      el("fieldset", {},
        el("legend", {}, "Your stay"),
        el("div", { class: "field" }, el("label", { for: "req-roomId" }, "Room"),
          el("select", { id: "req-roomId", name: "roomId" },
            listing.rooms.map((room) => el("option", { value: room.id, selected: room.id === roomId }, `${room.name} · sleeps ${room.maxGuests}`)))),
        el("div", { class: "field-row" },
          el("div", { class: "field" }, el("label", { for: "req-checkIn" }, "Check-in"), el("input", { id: "req-checkIn", name: "checkIn", type: "date", value: stay.checkIn })),
          el("div", { class: "field" }, el("label", { for: "req-checkOut" }, "Check-out"), el("input", { id: "req-checkOut", name: "checkOut", type: "date", value: stay.checkOut })),
          el("div", { class: "field" }, el("label", { for: "req-guests" }, "Guests"),
            el("select", { id: "req-guests", name: "guests" }, [1, 2, 3, 4].map((n) => el("option", { selected: n === stay.guests }, String(n))))))),
      this.quoteBox,
      contactFields("req", { messageHint: "Arrival time, flight number, anything the host should know…" }),
      el("p", { class: "note" }, `Nothing to pay now. The host replies to confirm, and you pay at the homestay. Free cancellation up to ${listing.freeCancelDays} days before check-in.`),
      el("button", { type: "submit", class: "button wide" }, "Send booking request"));
    this.updateQuote();
  }

  stay() {
    const data = readForm(this.form);
    return { listingId: this.listing.id, roomId: data.roomId, checkIn: data.checkIn, checkOut: data.checkOut, guests: Number(data.guests) };
  }

  updateQuote() {
    const result = this.service.quote(this.stay());
    this.quoteBox.replaceChildren(result.ok ? quoteTable(result.quote) : el("p", { class: "field-error" }, firstError(result)));
  }

  submit(event) {
    event.preventDefault();
    const data = readForm(this.form);
    const result = this.service.request(this.stay(), data);
    showErrors(this.form, result.ok ? {} : result.errors);
    if (result.ok) this.onSent(result.request);
  }
}
