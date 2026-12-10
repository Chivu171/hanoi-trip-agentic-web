import { el } from "../shared/ui/dom.js";
import { Calendar } from "../shared/core/calendar.js";
import { Money } from "../shared/core/money.js";
import { SITES, tripUrl } from "../shared/core/sites.js";
import { directionsLink } from "../shared/ui/directions.js";
import { TourSchedule } from "../domain/tour-schedule.js";
import { categoryArt } from "./art.js";
import { photoFigure } from "../shared/ui/photos.js";
import { TourRequestForm } from "./tour-request-form.js";

/** Fills the drawer with one tour: what it is, where it goes, departures and the request form. */
export class TourDetail {
  /** :param defaultRange: a function giving {from, until, people} when the caller gives none. */
  constructor({ drawer, service, router, announcer, defaultRange, photos }) {
    this.drawer = drawer;
    this.photos = photos;
    this.service = service;
    this.router = router;
    this.announcer = announcer;
    this.defaultRange = defaultRange;
  }

  open(id, range = this.defaultRange()) {
    const found = this.service.tour(id);
    if (!found.ok) return;
    const { tour, places } = found;
    // Show at least two weeks of departures so there is always something to pick.
    const until = Calendar.daysBetween(range.from, range.until) < 13 ? Calendar.addDays(range.from, 13) : range.until;
    const departures = this.service.departures(tour, range.from, until);
    const form = departures.length
      ? new TourRequestForm({ service: this.service, tour, departures, people: range.people, onSent: (request) => this.showSent(tour, request) })
      : null;
    this.drawer.open(tour.name,
      this.picture(tour, places),
      el("p", { class: "kicker" }, `${tour.category} · by ${tour.operator.name} · guides speak ${tour.operator.languages.join(", ")}`),
      el("p", { class: "lead" }, tour.summary),
      el("ul", { class: "facts" },
        el("li", {}, el("strong", {}, "Starts "), `${tour.start}, ${TourSchedule.describeDays(tour)}`),
        el("li", {}, el("strong", {}, "Lasts "), `${tour.hours} hours`),
        el("li", {}, el("strong", {}, "Price "), `${Money.both(tour.price)} per person`),
        el("li", {}, el("strong", {}, "Group "), `up to ${tour.capacity} people`)),
      el("ul", { class: "amenity-list" }, tour.includes.map((item) => el("li", {}, item))),
      el("h3", { class: "section-title" }, "Where you'll go"),
      el("ol", { class: "stops" }, places.map((place) => el("li", {},
        el("button", { type: "button", class: "link-button", onclick: () => this.router.openPlace(place.id) }, place.name),
        el("span", { class: "muted" }, ` · ${place.nameVi}`)))),
      el("h3", { class: "section-title" }, "Meeting point"),
      el("p", {}, tour.meetingPoint.name, " ", directionsLink(tour.meetingPoint.location)),
      el("h3", { class: "section-title" }, "Departures"),
      departures.length
        ? el("div", { class: "departure-chips" }, departures.map((d) => el("button", {
          type: "button", class: "departure", disabled: d.seatsLeft === 0, onclick: () => form.chooseDate(d.date),
        }, el("strong", {}, Calendar.short(d.date)), el("span", {}, d.seatsLeft ? `${d.seatsLeft} left` : "Full"))))
        : el("p", { class: "muted" }, "No departures in those dates."),
      form ? el("h3", { class: "section-title" }, "Request seats") : null,
      form ? form.form : null);
  }

  showSent(tour, request) {
    const { item } = request;
    this.drawer.open("Request sent", el("div", { class: "sent" },
      el("div", { class: "sent-mark", "aria-hidden": "true" }, "✓"),
      el("p", { class: "eyebrow" }, `Request sent to ${item.operator}`),
      el("p", { class: "code" }, request.code),
      el("p", {}, `${tour.name}, ${Calendar.format(item.date)} at ${item.start}, ${item.people} ${item.people > 1 ? "people" : "person"}. ${Money.both(item.total)}, paid to your guide.`),
      el("p", { class: "note" }, `Meet at ${item.meetingPoint} 10 minutes early. Follow the request under "My requests".`),
      el("h3", { class: "section-title" }, "Before or after the tour"),
      el("div", { class: "next-steps" },
        el("a", { class: "button", href: tripUrl("eats", { date: item.date, people: item.people, near: `${tour.meetingPoint.location.lat},${tour.meetingPoint.location.lng}` }, "browse") }, `Eat near the meeting point · ${SITES.eats.name}`),
        el("a", { class: "button ghost", href: tripUrl("stays", { checkIn: item.date, checkOut: Calendar.addDays(item.date, 1), guests: item.people }, "browse") }, `Stay nearby · ${SITES.stays.name}`)),
      el("button", { type: "button", class: "button ghost wide", onclick: () => this.drawer.close() }, "Back to tours")));
    this.announcer.say(`Request sent. Your code is ${request.code}.`);
  }

  /** The first stop's photo, or the tour's pattern. */
  picture(tour, places) {
    const photo = places[0] ? this.photos.get(places[0].id) : null;
    return photo
      ? photoFigure(photo, { alt: places[0].name, className: "detail-photo", credit: true, eager: true })
      : categoryArt(tour.category, tour.start, { large: true });
  }
}
