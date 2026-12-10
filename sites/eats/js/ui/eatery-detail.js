import { el } from "../shared/ui/dom.js";
import { Calendar } from "../shared/core/calendar.js";
import { Money } from "../shared/core/money.js";
import { Geo } from "../shared/core/geo.js";
import { OpeningHours } from "../shared/core/opening-hours.js";
import { SITES, tripUrl } from "../shared/core/sites.js";
import { directionsLink } from "../shared/ui/directions.js";
import { EateryFilter } from "../domain/eatery-filter.js";
import { eateryArt } from "./eatery-art.js";
import { ReservationForm } from "./reservation-form.js";

const TAGS = { signature: "★ Signature", vegetarian: "Vegetarian", spicy: "Spicy", peanuts: "Peanuts", seafood: "Seafood" };

/** Fills the drawer with one place to eat: what to order, hours, how to pay, and a table request. */
export class EateryDetail {
  /** :param defaults: a function giving {date, people} to start the reservation form with. */
  constructor({ drawer, service, announcer, defaults, photos }) {
    this.drawer = drawer;
    this.photos = photos;
    this.service = service;
    this.announcer = announcer;
    this.defaults = defaults;
  }

  open(id) {
    const found = this.service.eatery(id);
    if (!found.ok) return;
    const { eatery } = found;
    const today = Calendar.weekday(Calendar.today());
    const { date, people } = this.defaults();
    const form = eatery.reservations
      ? new ReservationForm({ service: this.service, eatery, date, people: Math.min(people, eatery.reservations.maxParty), onSent: (request) => this.showSent(eatery, request) })
      : null;
    this.drawer.open(eatery.name,
      eateryArt(eatery, { large: true, photos: this.photos }),
      el("p", { class: "kicker" }, `${eatery.kind} · ${eatery.address} · ${Geo.fromLake(eatery.location)}`),
      el("p", { class: "lead" }, eatery.summary),
      el("ul", { class: "facts" },
        el("li", {}, el("strong", {}, "Price "), `${EateryFilter.priceSymbol(eatery.priceLevel)} · about ${Money.both(eatery.avgSpend)} a person`),
        el("li", {}, el("strong", {}, "Pay "), eatery.payment),
        el("li", {}, el("strong", {}, "English menu "), eatery.englishMenu ? "Yes" : "No: point at the dishes below"),
        el("li", {}, el("strong", {}, "Vegetarian "), eatery.vegetarianFriendly ? "Good options" : "Few or none")),
      el("h3", { class: "section-title" }, "What to order"),
      el("ul", { class: "dish-list" }, eatery.dishes.map((dish) => el("li", {},
        el("div", { class: "dish-top" }, el("strong", {}, dish.name), el("span", {}, Money.vnd(dish.price))),
        el("p", {}, dish.description),
        dish.tags.length ? el("div", { class: "mini-tags" }, dish.tags.map((t) => el("span", { class: `tag-${t}` }, TAGS[t] || t))) : null))),
      el("h3", { class: "section-title" }, "Opening hours"),
      el("ul", { class: "week-hours" }, OpeningHours.week(eatery.hours).map((d) => el("li", { class: d.weekday === today ? "today" : "" }, el("span", {}, d.day), el("span", {}, d.text)))),
      el("div", { class: "detail-actions" }, directionsLink(eatery.location)),
      el("h3", { class: "section-title" }, form ? "Request a table" : "Reservations"),
      form ? form.form : el("p", { class: "walk-in" }, `${eatery.name} doesn't take reservations: just turn up. Busiest around noon and 19:00.`));
  }

  showSent(eatery, request) {
    const { item } = request;
    this.drawer.open("Request sent", el("div", { class: "sent" },
      el("div", { class: "sent-mark", "aria-hidden": "true" }, "✓"),
      el("p", { class: "eyebrow" }, `Request sent to ${eatery.name}`),
      el("p", { class: "code" }, request.code),
      el("p", {}, `Table for ${item.people}, ${Calendar.format(item.date)} at ${item.time}. ${eatery.address}.`),
      el("p", { class: "note" }, "The restaurant holds the table for 15 minutes. Follow the request under \"My requests\"."),
      el("h3", { class: "section-title" }, "Make an evening of it"),
      el("div", { class: "next-steps" },
        el("a", { class: "button", href: tripUrl("tours", { date: item.date, until: item.date, people: item.people }, "browse") }, `Tours that day · ${SITES.tours.name}`),
        el("a", { class: "button ghost", href: tripUrl("stays", { checkIn: item.date, checkOut: Calendar.addDays(item.date, 1), guests: item.people }, "browse") }, `Stay nearby · ${SITES.stays.name}`)),
      el("button", { type: "button", class: "button ghost wide", onclick: () => this.drawer.close() }, "Back to places to eat")));
    this.announcer.say(`Request sent. Your code is ${request.code}.`);
  }
}
