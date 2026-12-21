import { el } from "../shared/ui/dom.js";
import { Money } from "../shared/core/money.js";
import { Calendar } from "../shared/core/calendar.js";
import { Geo } from "../shared/core/geo.js";
import { OpeningHours } from "../shared/core/opening-hours.js";
import { SITES, tripUrl } from "../shared/core/sites.js";
import { directionsLink } from "../shared/ui/directions.js";
import { categoryArt } from "./art.js";
import { photoFigure } from "../shared/ui/photos.js";

/** Fills the drawer with one place: hours, ticket, tips, tours that go there, and what's nearby. */
export class PlaceDetail {
  constructor({ drawer, service, router, photos }) {
    this.drawer = drawer;
    this.photos = photos;
    this.service = service;
    this.router = router;
  }

  open(id) {
    const found = this.service.place(id);
    if (!found.ok) return;
    const { place, tours } = found;
    const today = Calendar.weekday(Calendar.today());
    // The drawer appends every child as given: leave out the ones a place does not have.
    this.drawer.open(place.name, ...[
      this.picture(place),
      el("p", { class: "kicker" }, `${place.category} · ${place.address} · ${Geo.fromLake(place.location)}`),
      el("p", { class: "lead" }, place.summary),
      el("ul", { class: "facts" },
        el("li", {}, el("strong", {}, "Ticket "), place.ticket ? Money.both(place.ticket) : "Free"),
        el("li", {}, el("strong", {}, "Allow "), `about ${place.minutes} minutes`),
        place.dress ? el("li", {}, el("strong", {}, "Dress "), place.dress) : null),
      el("h3", { class: "section-title" }, "Opening hours"),
      el("ul", { class: "week-hours" }, OpeningHours.week(place.hours, { nextDay: true }).map((d) => el("li", { class: d.weekday === today ? "today" : "" }, el("span", {}, d.day), el("span", {}, d.text)))),
      place.ticketText ? el("p", { class: "muted" }, place.ticketText) : null,
      sourcesLine(place),
      place.verified ? null : el("p", { class: "note" }, "Part of this is still our own note, not yet checked against a source. Confirm at the gate."),
      place.tips?.length ? el("h3", { class: "section-title" }, "Good to know") : null,
      place.tips?.length ? el("ul", { class: "tips" }, place.tips.map((tip) => el("li", {}, tip))) : null,
      el("div", { class: "detail-actions" }, directionsLink(place.location)),
      el("h3", { class: "section-title" }, tours.length ? "Tours that go here" : "Tours"),
      tours.length
        ? el("ul", { class: "link-list" }, tours.map((tour) => el("li", {},
          el("button", { type: "button", class: "link-button", onclick: () => this.router.openTour(tour.id) }, `${tour.name} · ${tour.start}, ${Money.vnd(tour.price)}`))))
        : el("p", { class: "muted" }, "No tour goes here yet: it's easy on your own."),
      el("h3", { class: "section-title" }, "Nearby on Hanoi Trip"),
      el("div", { class: "next-steps" },
        el("a", { class: "button ghost", href: tripUrl("eats", { near: `${place.location.lat},${place.location.lng}` }, "browse") }, `Places to eat nearby · ${SITES.eats.name}`),
        el("a", { class: "button ghost", href: tripUrl("stays", {}, "browse") }, `Places to stay · ${SITES.stays.name}`)),
    ].filter(Boolean));
  }

  picture(place) {
    const photo = this.photos.get(place.id);
    return photo
      ? photoFigure(photo, { alt: place.name, className: "detail-photo", credit: true, eager: true })
      : categoryArt(place.category, place.nameVi, { large: true });
  }
}

const FROM = { official: "the place's own website", OpenStreetMap: "OpenStreetMap", Wikivoyage: "Wikivoyage", "public place": "a public place, open to all" };

/** "Hours and ticket: the place's own website, read Mon, 21 Dec 2026", linked to the page it came from. */
function sourcesLine(place) {
  if (!place.checked) return null;
  const groups = [];
  for (const field of ["hours", "ticket"]) {
    const from = place.checked[field];
    if (!FROM[from]) continue;
    const url = place.sources?.find((s) => s.fields.includes(field))?.url ?? null;
    const same = groups.find((g) => g.from === from && g.url === url);
    if (same) same.fields.push(field); else groups.push({ from, url, fields: [field] });
  }
  if (!groups.length) return null;
  const parts = groups.map(({ from, url, fields }) => {
    const label = fields.length === 2 ? "Hours and ticket" : fields[0] === "hours" ? "Hours" : "Ticket";
    const read = from === "official" && place.checkedAt ? `, read ${Calendar.format(place.checkedAt)}` : "";
    return [`${label}: `, url ? el("a", { href: url, rel: "noopener" }, FROM[from]) : FROM[from], read];
  });
  return el("p", { class: "muted sources" }, "Source · ", ...parts.flatMap((part, i) => (i ? [" · ", ...part] : part)));
}
