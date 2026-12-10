import { el, plural } from "../shared/ui/dom.js";
import { Calendar } from "../shared/core/calendar.js";
import { Money } from "../shared/core/money.js";
import { SITES, tripUrl } from "../shared/core/sites.js";

/** What the guest sees right after sending a request, with next steps on the partner sites. */
export function requestSentPanel(listing, request, onClose) {
  const { item } = request;
  const trip = { date: item.checkIn, until: Calendar.addDays(item.checkOut, -1), people: item.guests };
  return el("div", { class: "sent" },
    el("div", { class: "sent-mark", "aria-hidden": "true" }, "✓"),
    el("p", { class: "eyebrow" }, "Request sent to the host"),
    el("p", { class: "code" }, request.code),
    el("p", {}, `${item.roomName} at ${listing.name}, ${Calendar.format(item.checkIn)} → ${Calendar.format(item.checkOut)}, `
      + `${plural(item.guests, "guest")}. ${Money.both(item.total)}, paid at the homestay.`),
    el("p", { class: "note" }, `Hosts usually reply within a few hours. Follow it under "My requests" with this code and your last name (${request.contact.lastName}).`),
    el("h3", { class: "section-title" }, "Plan the rest of your stay"),
    el("div", { class: "next-steps" },
      el("a", { class: "button", href: tripUrl("tours", trip, "browse") }, `Things to do · ${SITES.tours.name}`),
      el("a", { class: "button ghost", href: tripUrl("eats", { date: item.checkIn, people: item.guests }, "browse") }, `Where to eat · ${SITES.eats.name}`)),
    el("button", { type: "button", class: "button ghost wide", onclick: onClose }, "Back to homestays"));
}
