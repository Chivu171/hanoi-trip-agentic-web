import { el } from "../shared/ui/dom.js";
import { Calendar } from "../shared/core/calendar.js";
import { Geo } from "../shared/core/geo.js";
import { OpeningHours } from "../shared/core/opening-hours.js";
import { directionsLink } from "../shared/ui/directions.js";
import { EateryFilter } from "../domain/eatery-filter.js";
import { EateryLinks } from "../domain/eatery-links.js";
import { eateryArt } from "./eatery-art.js";

const NOT_LISTED = "Not listed yet";
const LICENSES = { "ODbL-1.0": "https://opendatacommons.org/licenses/odbl/1-0/", "CC-BY-SA-4.0": "https://creativecommons.org/licenses/by-sa/4.0/" };

/**
 * Fills the drawer with one real place to eat: what it is, the guide's words when there are
 * some, the facts we have (anything missing says so), hours, links out, where the data came
 * from, and "Save to my plan". Nothing here is a booking.
 */
export class EateryDetail {
  /** :param defaults: a function giving {date, time} to save with, from the search bar. */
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
    const guide = eatery.sources.find((s) => s.name === "Wikivoyage");
    this.drawer.open(eatery.name,
      eateryArt(eatery, { large: true, photos: this.photos }),
      el("p", { class: "kicker" }, [eatery.kind, eatery.cuisine === "Other" ? null : eatery.cuisine, eatery.area, Geo.fromLake(eatery.location)].filter(Boolean).join(" · ")),
      eatery.nameEn && eatery.nameEn !== eatery.name ? el("p", { class: "also-called" }, `Also called ${eatery.nameEn}`) : null,
      eatery.summary
        ? el("blockquote", { class: "lead guide-quote" }, el("p", {}, eatery.summary),
          el("footer", {}, "From ", el("a", { href: guide?.url, target: "_blank", rel: "noopener" }, "Wikivoyage"), ", CC BY-SA 4.0"))
        : null,
      el("ul", { class: "facts" },
        fact("Address", addressText(eatery)),
        fact("Price", priceText(eatery)),
        fact("Phone", eatery.phone ? el("a", { href: `tel:${eatery.phone.replace(/[^\d+]/g, "")}` }, eatery.phone) : NOT_LISTED),
        fact("Website", eatery.website ? el("a", { href: eatery.website, target: "_blank", rel: "noopener" }, shortUrl(eatery.website)) : NOT_LISTED),
        fact("Vegetarian", EateryFilter.vegetarian(eatery) ? "Yes, vegetarian options" : NOT_LISTED)),
      el("h3", { class: "section-title" }, "Opening hours"),
      hoursBlock(eatery),
      el("div", { class: "detail-actions" },
        directionsLink(eatery.location, "Walking directions ↗"),
        el("a", { class: "button ghost small", href: EateryLinks.googleMaps(eatery), target: "_blank", rel: "noopener" }, "Open in Google Maps ↗")),
      el("h3", { class: "section-title" }, "Save to my plan"),
      this.saveForm(eatery),
      el("h3", { class: "section-title" }, "Where this comes from"),
      sourcesBlock(eatery));
  }

  /** Day and optional time, then Save. Saving sends nothing to the place. */
  saveForm(eatery) {
    const { date, time } = this.defaults();
    const dateInput = el("input", { type: "date", min: Calendar.today(), value: date, "aria-label": "Day" });
    const timeInput = el("input", { type: "time", value: time, step: 900, "aria-label": "Time (optional)" });
    const status = el("p", { class: "save-status", role: "status" });
    const button = el("button", { type: "submit", class: "button" }, "Save to my plan");
    const show = () => {
      const days = this.service.savedDays(eatery.id);
      status.textContent = days.length ? `★ In your plan for ${days.map((d) => Calendar.short(d)).join(", ")}.` : "";
      button.textContent = days.includes(dateInput.value) ? "Change the time" : "Save to my plan";
    };
    dateInput.addEventListener("change", show);
    const form = el("form", { class: "save-form", onsubmit: (event) => {
      event.preventDefault();
      const result = this.service.savePlace({ eateryId: eatery.id, date: dateInput.value, time: timeInput.value });
      if (!result.ok) {
        status.textContent = Object.values(result.errors).join(" ");
        return;
      }
      show();
      const when = `${Calendar.short(result.entry.date)}${result.entry.time ? ` at ${result.entry.time}` : ""}`;
      this.announcer.say(`${eatery.name} saved to your plan for ${when}.`);
    } },
    el("div", { class: "save-fields" },
      el("label", {}, el("span", {}, "Day"), dateInput),
      el("label", {}, el("span", {}, "Time ", el("span", { class: "muted" }, "(optional)")), timeInput),
      button),
    status,
    el("p", { class: "muted small" }, "Your plan stays on this device. Nothing is sent to the place: they don't take bookings through us."));
    show();
    return form;
  }
}

function fact(label, value) {
  const missing = value === NOT_LISTED || (typeof value === "string" && value.startsWith(NOT_LISTED));
  return el("li", { class: missing ? "missing" : "" }, el("strong", {}, `${label} `), value);
}

function priceText(eatery) {
  if (!eatery.priceLevel) return NOT_LISTED;
  const symbol = EateryFilter.priceSymbol(eatery.priceLevel);
  return eatery.priceText ? `${symbol} · ${eatery.priceText}` : symbol;
}

function shortUrl(url) {
  return url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "").slice(0, 40);
}

function hoursBlock(eatery) {
  if (!OpeningHours.known(eatery.hours)) {
    return el("p", { class: "hours-unknown" },
      eatery.hoursText ? `The map says "${eatery.hoursText}", which we can't read for sure. ` : "Nobody has listed the hours yet. ",
      "Check before you go.");
  }
  const today = Calendar.weekday(Calendar.today());
  return el("div", {},
    el("ul", { class: "week-hours" }, OpeningHours.week(eatery.hours, { nextDay: true }).map((d) => el("li", { class: d.weekday === today ? "today" : "" }, el("span", {}, d.day), el("span", {}, d.text)))),
    el("p", { class: "muted small" }, "Holidays and Tết can differ. Hours come from the sources below."));
}

/** The address with its district; else the street it is on, said as no more than that. */
function addressText({ address, nearStreet, district }) {
  if (address) return [address, district].filter(Boolean).join(", ");
  if (nearStreet) return `No house number listed. On or just off ${nearStreet}${district ? `, ${district}` : ""}`;
  return district ? `${NOT_LISTED} (${district})` : NOT_LISTED;
}

function sourcesBlock(eatery) {
  const fix = EateryLinks.fixOnOsm(eatery);
  return el("div", { class: "sources" },
    el("ul", {}, eatery.sources.map((s) => el("li", {},
      el("a", { href: s.url, target: "_blank", rel: "noopener" }, s.name === "OpenStreetMap" ? `OpenStreetMap ${s.ref}` : `Wikivoyage, ${s.ref.split("/").pop()}`),
      " · ", LICENSES[s.license] ? el("a", { href: LICENSES[s.license], target: "_blank", rel: "noopener" }, s.license) : s.license,
      s.lastedit ? ` · edited ${s.lastedit}` : null))),
    fix ? el("p", { class: "muted small" }, "Wrong or closed? ", el("a", { href: fix, target: "_blank", rel: "noopener" }, "Fix it on OpenStreetMap ↗"), " and the next update picks it up.") : null);
}
