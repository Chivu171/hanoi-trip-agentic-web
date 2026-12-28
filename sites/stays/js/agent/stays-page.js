import { Calendar } from "../shared/core/calendar.js";
import { Geo } from "../shared/core/geo.js";
import { Money } from "../shared/core/money.js";
import { ContactRules } from "../shared/core/contact-rules.js";
import { HOLDING } from "../shared/core/request-ledger.js";
import { hasErrors } from "../shared/core/result.js";
import { siteUrl } from "../shared/core/sites.js";
import { dayOf, words, todayLine } from "../shared/core/day-words.js";
import { SIGHT_PLACES, sightPlaceIn } from "../shared/core/sight-places.js";
import { streetPointIn } from "../shared/core/street-points.js";
import { askPartnerHint } from "../shared/core/partner-hint.js";
import { amenityLabel } from "../domain/amenities.js";
import { StayRules } from "../domain/stay-rules.js";
import { StayPricing } from "../domain/stay-pricing.js";

/** Homestays a search returns to the assistant: enough to choose from, small enough to read fast. */
export const SEARCH_LIMIT = 6;

/** The amenities a search shows; get_homestay lists them all. */
const KEY_AMENITIES = ["breakfast", "lake-view", "lift", "step-free", "kitchen", "quiet", "family", "airport-pickup"];

/**
 * The page object the assistant works through (agentify-website: one page object, the same
 * rules as the page's own buttons). It wraps StayService, which the page's search, listing
 * panel, request form and "My requests" already call, and gives answers a model can read:
 * homestays and rooms by name, dates as 2026-12-24 and "Thu, 24 Dec 2026", prices in đồng
 * with the night-by-night lines.
 *
 * Two things never reach the model: the guest's contact details, which they type in the
 * booking dialog (rememberContact), and the request's code, which goes back as private
 * context (sly_data stay_code) and shows only to the visitor. Requests are named by their
 * homestay and dates instead; they are this browser's, as on the page.
 *
 * Refusals come back as {ok: false, reason, field, errors}, never as a throw.
 */
/** Areas a visitor names as "near", with a middle point (as footsteps-page.js AREAS). */
const AREAS = [
  { names: ["old quarter", "pho co", "36 pho phuong"], name: "the Old Quarter", point: { lat: 21.0345, lng: 105.851 } },
  { names: ["french quarter", "khu pho phap"], name: "the French Quarter", point: { lat: 21.0245, lng: 105.8575 } },
  { names: ["west lake", "ho tay"], name: "West Lake", point: { lat: 21.0583, lng: 105.8247 } },
];

export class StaysPage {
  /**
   * @param {object} o
   * @param {import("../services/stay-service.js").StayService} o.service
   */
  /** `bridged`: built by the bridge for another site's assistant, which a partner hint cannot help. */
  constructor({ service, bridged = false }) {
    this.service = service;
    this.bridged = bridged;
    this.contact = null;
  }

  /** What a refusal adds for a name this site does not know (as Footsteps' notHere, EF1 live, 23/12). */
  notHere(text) {
    const hint = askPartnerHint(text, "stays");
    return this.bridged ? `${hint} If that site is the one asking, it should ask again with the place's street or lat,lng.` : hint;
  }

  /** Areas and amenity ids in the data, for the search action's enums. */
  areas() {
    return [...new Set(this.service.listings.all().map((l) => l.area))];
  }

  amenities() {
    return [...new Set(this.service.listings.all().flatMap((l) => l.amenities))];
  }

  /**
   * Homestays with a room free for the stay, cheapest room first in each. Criteria:
   * {checkIn, checkOut | nights, guests, area, amenities, maxNightly, sort, near}.
   * With `near` (a sight, a street, a place to eat with its street, or "lat,lng"), nearest
   * first with the walk from there. No check-in: tonight, 1 night, said in the result (another
   * site's assistant asks "a homestay near Văn Miếu" and cannot ask the visitor for dates).
   */
  searchStays({ area = "", amenities = [], maxNightly = 0, sort = "recommended", near = "", ...dates } = {}) {
    const noDates = !dates.checkIn;
    // "từ tối thứ 6 đến chủ nhật" with only the check-out passed (N9 live, 23/12) became four
    // nights from tonight: a check-out alone is refused, so the arrival day is passed too.
    if (noDates && dates.checkOut) {
      return refuse({ checkIn: `Only a check-out (${dates.checkOut}) was given. Search again with the day the visitor arrives as checkIn, in their words ("tối thứ 6" → "thứ 6"); ask only if they never said it.` });
    }
    const stay = this.stayOf(noDates ? { ...dates, checkIn: "today" } : dates);
    if (!stay.ok) return stay;
    let from = near ? this.locate(near) : null;
    // "homestay gan pho co" became near "Gan Pho" with area "Old Quarter" (N11 live, 24/12): the
    // whole search was refused. A place it cannot put on the map, next to an area it knows:
    // search that area, and say so.
    const unplaced = from && !from.ok && this.areas().includes(area) ? near : "";
    if (unplaced) from = null;
    if (from && !from.ok) return from;
    const most = Math.max(...this.service.listings.all().flatMap((l) => l.rooms.map((r) => r.maxGuests)));
    if (stay.stay.guests > most) {
      return refuse({ guests: `One room sleeps at most ${most}, and each request is for one room. For ${stay.stay.guests} guests, search for smaller groups (such as ${most} and ${stay.stay.guests - most}) and send a request for each room.` });
    }
    const found = this.service.search({ ...stay.stay, area, amenities, maxNightly, sort });
    if (!found.ok) return refuse(found.errors);
    const items = from ? Geo.byDistance(found.items.map((item) => ({ ...item, location: item.listing.location })), from.point) : found.items;
    const homestays = items.slice(0, SEARCH_LIMIT).map(({ listing }) => {
      const rooms = this.freeRooms(listing, stay.stay);
      return {
        name: listing.name, area: listing.area, street: listing.address,
        ...(from ? { walk: Geo.howFar(listing.location, from.point, from.name) } : { toLake: Geo.fromLake(listing.location) }),
        cheapestRoom: `${rooms[0].name}: ${Money.vnd(rooms[0].perNight)} a night, ${Money.vnd(rooms[0].total)} in all`,
        freeRooms: rooms.length,
        amenities: listing.amenities.filter((id) => KEY_AMENITIES.includes(id)).map(amenityLabel),
      };
    });
    // No check-in day or no guests, on this page: one form asks both (docs/cruse-trip-board.md 8).
    // Never through the bridge: a partner must not show this site's forms.
    const askForm = !this.bridged && (noDates || dates.guests === undefined) ? stayForm(dates, stay.stay) : null;
    return {
      ok: true, ...stayView(stay.stay), ...stay.assumed,
      // With the form, the result says to show it, not to ask in words (live S1, S2: the model
      // asked for the dates in text, as the old datesAssumed told it to).
      ...(askForm ? { next: "Call render_cruse with askForm as the presentation, unchanged, and say what you assumed (tonight, 1 night, 2 guests). Do not ask for the dates or guests in words: the form asks.", askForm } : {}),
      ...(noDates ? { datesAssumed: askForm
        ? "No check-in day was given: these are free tonight, for 1 night. If the visitor named a day (\"tối mai\", \"thứ 6\"), search again with it as checkIn."
        : "No check-in day was given: these are free tonight, for 1 night. If the visitor named a day (\"tối mai\", \"thứ 6\"), search again with it as checkIn; else say so and ask for their dates." } : {}),
      ...(from && homestays.length ? { near: from.name, nearest: `${homestays[0].name}, ${homestays[0].walk}` } : from ? { near: from.name } : {}),
      ...(unplaced ? { nearNotPlaced: `"${unplaced}" could not be placed: these are in the ${area} area. Say so.` } : {}),
      found: found.items.length, homestays,
      ...(homestays.length ? {} : { note: "No homestay has a free room that fits. Offer other dates, fewer guests or fewer filters." }),
      links: partnerLinks(),
    };
  }

  /**
   * One homestay in full: rooms, rates, amenities, check-in times, the cancelling terms,
   * the host's languages and a map link. With dates, each room says whether it is free and
   * what the stay costs.
   */
  homestay({ homestay, ...dates }) {
    const found = this.resolveHomestay(homestay);
    if (!found.ok) return found;
    const { listing } = found;
    // Dates the site refuses never hide the homestay: it is read as it is, with the reason.
    const tried = dates.checkIn ? this.stayOf(dates) : null;
    const stay = tried?.ok ? tried : null;
    const options = stay ? new Map(this.service.roomOptions(listing, stay.stay).map((o) => [o.room.id, o])) : null;
    return {
      ok: true,
      id: listing.id, name: listing.name, area: listing.area, address: listing.address,
      street: streetOf(listing),
      toLake: Geo.fromLake(listing.location), description: listing.description,
      hostLanguages: listing.hostLanguages, checkInFrom: listing.checkInFrom, checkOutBy: listing.checkOutBy,
      cancelling: `Free cancellation up to ${listing.freeCancelDays} days before check-in.`,
      paying: "Nothing to pay now: the guest pays at the homestay. The host confirms each request.",
      amenities: listing.amenities.map(amenityLabel),
      ...(stay ? { ...stayView(stay.stay), ...stay.assumed } : {}),
      ...(tried && !tried.ok ? { datesNotUsed: tried.reason } : {}),
      rooms: listing.rooms.map((room) => {
        const view = { id: room.id, name: room.name, beds: room.beds, sleeps: room.maxGuests, weeknight: Money.vnd(room.nightlyRate), friSatNight: Money.vnd(room.weekendRate) };
        if (!options) return view;
        const o = options.get(room.id);
        return { ...view, free: o.free ? (o.fits ? "free" : `free, but sleeps only ${room.maxGuests}`) : "taken on some of those nights", total: o.free && o.fits ? Money.vnd(o.quote.total) : undefined };
      }),
      map: `https://www.openstreetmap.org/?mlat=${listing.location.lat}&mlon=${listing.location.lng}#map=18/${listing.location.lat}/${listing.location.lng}`,
      links: partnerLinks(),
    };
  }

  /**
   * The price of one room for a stay, night by night, with the cancelling deadline. With no
   * room, the one free room that fits; with several, a refusal with the choices.
   */
  quoteStay(args) {
    const checked = this.checkBooking(args);
    if (!checked.ok) return checked;
    return { ok: true, ...checked.view };
  }

  /** This browser's booking requests, newest first: no codes, no contact details. */
  myRequests() {
    const requests = this.service.ledger.all().map((record) => requestView(record, this.listingOf(record)));
    return {
      ok: true, today: `${Calendar.today()} (${Calendar.format(Calendar.today())})`, requests,
      about: "Only the requests made in this browser. Nobody else's can be looked up, by name or otherwise. Each request's code is shown to the visitor under My requests on this page, never to you.",
      ...(requests.length ? {} : { note: "No booking requests in this browser yet." }),
    };
  }

  /**
   * What a booking request would send, checked as the page's form checks it, without the
   * guest's details: the dialog asks for those. Used by the dialog and by requestBooking.
   */
  checkBooking({ homestay, room, note, ...dates }) {
    const found = this.resolveHomestay(homestay);
    if (!found.ok) return found;
    const { listing } = found;
    const stay = this.stayOf(dates);
    if (!stay.ok) return stay;
    const chosen = this.resolveRoom(listing, room, stay.stay);
    if (!chosen.ok) return chosen;
    const full = { listingId: listing.id, roomId: chosen.room.id, ...stay.stay };
    const quoted = this.service.quote(full);
    if (!quoted.ok) return refuse(quoted.errors);
    const { quote } = quoted;
    return {
      ok: true, stay: full, note: note ? String(note).slice(0, 500) : "",
      view: {
        homestay: listing.name, room: chosen.room.name, beds: chosen.room.beds, ...stayView(stay.stay), ...stay.assumed,
        lines: quote.lines.map((l) => `${l.label}: ${l.detail}`), total: Money.vnd(quote.total), totalUsd: Money.usd(quote.total),
        freeCancellation: freeCancellation(listing, stay.stay.checkIn),
        paying: "Nothing to pay now: the guest pays at the homestay. The host confirms each request.",
        checkInFrom: listing.checkInFrom, checkOutBy: listing.checkOutBy,
      },
    };
  }

  /**
   * The guest's details from the booking dialog, checked as the page's form checks them.
   * Kept for the one request that comes next; they never go to the model.
   *
   * :return: {ok: true} or the errors by field, for the dialog to show.
   */
  rememberContact(contact) {
    const errors = ContactRules.check(contact);
    if (hasErrors(errors)) return { ok: false, errors };
    this.contact = ContactRules.clean(contact);
    return { ok: true };
  }

  forgetContact() {
    this.contact = null;
  }

  /** The details the guest gave last time in this browser, to fill the dialog in. */
  lastContact() {
    const [latest] = this.service.ledger.all();
    return latest ? { ...latest.contact, message: "" } : null;
  }

  /**
   * Send a booking request to the host, with the details the guest typed in the dialog.
   * The code goes back as sly_data, so only the visitor sees it.
   */
  requestBooking(args) {
    const checked = this.checkBooking(args);
    if (!checked.ok) return checked;
    if (!this.contact) {
      return refuse({ contact: "Nothing was sent: the guest types their name and email in the booking window, and it was closed. Ask them to try again." });
    }
    const contact = { ...this.contact, message: this.contact.message || checked.note };
    this.forgetContact();
    const sent = this.service.request(checked.stay, contact);
    if (!sent.ok) return refuse(sent.errors);
    return {
      ok: true, status: "pending: the host confirms or declines on this page, under My requests",
      ...checked.view,
      code: "shown to the visitor privately; never ask for it or repeat it",
      sly_data: { stay_code: sent.request.code },
    };
  }

  /** The request a cancellation would close, and what it was, for the dialog. */
  checkCancel({ booking, room, checkIn }) {
    const found = this.resolveBooking(room ? `${booking} ${room}` : booking, checkIn);
    if (!found.ok) return found;
    return { ok: true, record: found.record, view: requestView(found.record, this.listingOf(found.record)) };
  }

  /** Cancel one of this browser's pending or confirmed requests. */
  cancelBooking(args) {
    const checked = this.checkCancel(args);
    if (!checked.ok) return checked;
    const { record } = checked;
    const done = this.service.cancel(record.code, record.contact.lastName);
    if (!done.ok) return refuse(done.errors);
    return { ok: true, cancelled: requestView(done.request, this.listingOf(done.request)) };
  }

  // ---- names to records ----

  /** A homestay by its id or name ("Lantern Lane", "lantern lane house"). Several → choices. */
  resolveHomestay(text) {
    const listings = this.service.listings.all();
    const exact = this.service.listings.byId(String(text ?? "").trim());
    if (exact) return { ok: true, listing: exact };
    const wanted = words(text).filter((w) => !["homestay", "house", "the", "nha"].includes(w));
    if (!wanted.length) return refuse({ homestay: "Name the homestay." });
    const score = (listing) => {
      const name = words(listing.name);
      if (name.join(" ") === words(text).join(" ")) return 3;
      return wanted.every((w) => name.some((n) => n.startsWith(w))) ? 2 : wanted.some((w) => w.length > 3 && name.includes(w)) ? 1 : 0;
    };
    const best = Math.max(...listings.map(score));
    if (best === 0) return refuse({ homestay: `We have no homestay called "${text}". Search first and use a name from the result. ${this.notHere(text)}` });
    const top = listings.filter((l) => score(l) === best);
    if (top.length === 1) return { ok: true, listing: top[0] };
    return {
      ...refuse({ homestay: `${top.length} homestays match "${text}": ${top.map((l) => `${l.name} (${l.area})`).join("; ")}. Ask the visitor which one.` }),
      choices: top.map((l) => ({ name: l.name, area: l.area, address: l.address })),
    };
  }

  /**
   * A room by its id or name ("attic", "Balcony Double"). With none named: the one room that
   * is free and fits; several → a refusal listing them with their totals, to ask the visitor.
   */
  resolveRoom(listing, text, stay) {
    const rooms = listing.rooms;
    if (text) {
      const exact = rooms.find((r) => r.id === String(text).trim());
      if (exact) return { ok: true, room: exact };
      // "Phòng City-view Twin" (E3 live, 23/12): "phòng" is "room", as are the visitor's "the" and "loại".
      const wanted = words(text).filter((w) => !["room", "phong", "the", "loai"].includes(w));
      const matches = rooms.filter((r) => wanted.length && wanted.every((w) => words(r.name).some((n) => n.startsWith(w))));
      if (matches.length === 1) return { ok: true, room: matches[0] };
      if (!matches.length) return { ...refuse({ room: `${listing.name} has no room called "${text}".` }), rooms: rooms.map((r) => r.name) };
    }
    const free = this.freeRooms(listing, stay);
    if (free.length === 1) return { ok: true, room: free[0].room };
    if (!free.length) return refuse({ room: `${listing.name} has no free room for ${plural(stay.guests, "guest")} on those nights.` });
    const list = free.map((r) => `${r.name} (${r.room.beds}, ${Money.vnd(r.total)} in all)`).join("; ");
    return {
      ...refuse({ room: `${listing.name} has ${free.length} free rooms for that stay: ${list}. List them all and ask the visitor which one.` }),
      choices: free.map((r) => ({ room: r.name, beds: r.room.beds, total: Money.vnd(r.total) })),
    };
  }

  /**
   * One of this browser's open requests (pending or confirmed): by its code, if the visitor
   * gave it, or by the homestay's name, with the check-in day when there are several.
   */
  resolveBooking(text, checkIn) {
    const open = this.service.ledger.all().filter((r) => HOLDING.includes(r.status));
    if (!open.length) return refuse({ booking: "There is no open booking request in this browser." });
    const byCode = this.service.ledger.byCode(text);
    if (byCode) return HOLDING.includes(byCode.status) ? { ok: true, record: byCode } : refuse({ booking: "That request is already closed." });
    // Words may name the homestay and the room: "Lantern Lane Family Attic".
    const wanted = words(text).filter((w) => !["homestay", "house", "the", "my", "booking", "request", "room", "phong", "don"].includes(w));
    const day = checkIn ? dayOf(checkIn) : "";
    const named = (r) => wanted.every((w) => words(`${r.item.listingName} ${r.item.roomName}`).some((n) => n.startsWith(w)));
    const matches = open.filter((r) => named(r) && (!day || r.item.checkIn === day));
    if (matches.length === 1) return { ok: true, record: matches[0] };
    const list = (records) => records.map((r) => requestView(r, this.listingOf(r)));
    if (!matches.length) return { ...refuse({ booking: `No open request matches "${text}${day ? `, ${day}` : ""}".` }), openRequests: list(open) };
    return { ...refuse({ booking: `${matches.length} open requests match. Ask the visitor which one, by homestay and dates.` }), choices: list(matches) };
  }

  /**
   * Somewhere to measure from: a sight ("Văn Miếu"), its street, a street of Hanoi Eats' places
   * ("Lò Đúc", "Bún Chả Hương Liên, Lê Văn Hưu"), or "lat,lng" anywhere in the text.
   */
  locate(text) {
    const said = String(text ?? "").trim();
    const coords = /(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/.exec(said);
    if (coords) {
      const point = { lat: Number(coords[1]), lng: Number(coords[2]) };
      const name = said.replace(coords[0], "").replace(/[\s,;]*\)/, ")").replace(/\(\s*\)/, "").replace(/[\s,;]+$/, "").trim();
      return Geo.distanceKm(point, Geo.LAKE) <= 30 ? { ok: true, point, name: name || "that point" } : refuse({ near: "That point is outside Hà Nội." });
    }
    const sight = sightPlaceIn(said);
    if (sight) return { ok: true, point: sight.point, name: sight.name };
    const folded = ` ${words(said).join(" ")} `;
    // "gần phố cổ" passed as near (A4 live, 23/12: "We can't place Phố Cổ"): the areas Footsteps knows.
    const area = AREAS.find((a) => a.names.some((n) => folded.includes(` ${n} `)));
    if (area) return { ok: true, point: area.point, name: area.name };
    const street = (name) => words(name).filter((w) => !["pho", "street", "st", "duong"].includes(w)).join(" ");
    const sightStreet = SIGHT_PLACES.find((s) => folded.includes(` ${street(s.street)} `));
    if (sightStreet) return { ok: true, point: sightStreet.point, name: `${sightStreet.street} street` };
    const eatsStreet = streetPointIn(said);
    if (eatsStreet) return { ok: true, point: eatsStreet.point, name: `${eatsStreet.street} street` };
    return refuse({ near: `We can't place "${said}". Use a sight's name, a street (such as Lò Đúc) or lat,lng. ${this.notHere(said)}` });
  }

  // ---- helpers ----

  /** {checkIn, checkOut | nights, guests} → a checked stay, dates as the visitor said them. */
  stayOf({ checkIn, checkOut, nights, guests = 2 }) {
    const start = dayOf(checkIn);
    let end = checkOut ? dayOf(checkOut) : "";
    if (!end && Number.isInteger(nights) && Calendar.isDate(start)) end = Calendar.addDays(start, nights);
    // "Tonight", "from the 26th": one night, said in the result, so the visitor can say more.
    const assumed = !end && !checkOut && !nights && Calendar.isDate(start);
    if (assumed) end = Calendar.addDays(start, 1);
    const stay = { checkIn: start, checkOut: end, guests: Number(guests) };
    const errors = StayRules.check(stay);
    if (!checkIn) errors.checkIn = "Ask the visitor for the check-in day.";
    if (hasErrors(errors)) return refuse(errors);
    return { ok: true, stay, assumed: assumed ? { assumed: "1 night: no check-out or nights were given. Say so." } : {} };
  }

  /** The rooms in a listing that are free and fit, cheapest first, with their totals. */
  freeRooms(listing, stay) {
    return this.service.roomOptions(listing, stay)
      .filter((o) => o.free && o.fits)
      .map((o) => ({ room: o.room, name: o.room.name, total: o.quote.total, perNight: o.quote.perNight }))
      .sort((a, b) => a.total - b.total);
  }

  listingOf(record) {
    return this.service.listings.byId(record.item.listingId);
  }
}

function stayView({ checkIn, checkOut, guests }) {
  return {
    today: `${Calendar.today()} (${Calendar.format(Calendar.today())})`,
    checkIn: `${checkIn} (${Calendar.format(checkIn)})`, checkOut: `${checkOut} (${Calendar.format(checkOut)})`,
    nights: StayRules.nights({ checkIn, checkOut }), guests,
  };
}

/** A request as the assistant reads it: what, when, how much, its status. No code, no contact. */
function requestView(record, listing) {
  const { item } = record;
  return {
    homestay: item.listingName, room: item.roomName,
    checkIn: `${item.checkIn} (${Calendar.format(item.checkIn)})`, checkOut: `${item.checkOut} (${Calendar.format(item.checkOut)})`,
    nights: item.nights, guests: item.guests, total: Money.vnd(item.total), status: record.status,
    ...(listing && HOLDING.includes(record.status) ? { freeCancellation: freeCancellation(listing, item.checkIn) } : {}),
  };
}

/** "Hàng Bạc, Hoàn Kiếm" → "Hàng Bạc": the street to ask Hanoi Eats about. */
function streetOf(listing) {
  return String(listing.address).split(",")[0].trim();
}

/** The pages of the sites this assistant may ask, to send the visitor there. */
function partnerLinks() {
  return { "Hanoi Eats": siteUrl("eats"), "Hanoi Footsteps": siteUrl("tours") };
}

/** "until Tue, 22 Dec 2026", or that the deadline has passed: a stay soon enough never had one. */
function freeCancellation(listing, checkIn) {
  const deadline = Calendar.addDays(checkIn, -listing.freeCancelDays);
  return deadline < Calendar.today() ? `none: the deadline, ${Calendar.format(deadline)}, has passed` : `until ${Calendar.format(deadline)}`;
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/**
 * A refusal in the shape the runtime expects, keeping the messages by field for the page's
 * forms. A refused date also says what day it is today, so the assistant can work it out again.
 */
function refuse(errors) {
  const fields = Object.keys(errors);
  const dated = fields.some((f) => f === "checkIn" || f === "checkOut");
  return { ok: false, reason: `${Object.values(errors).join(" ")}${dated ? ` ${todayLine()}` : ""}`, field: fields[0], errors };
}

/**
 * The CRUSE form for the stay's dates and guests: one question instead of three. Only what the
 * visitor already said is filled in (the skill's rule: a default only for a value you know).
 */
export function stayForm(given, stay) {
  const nights = given.checkIn && (given.checkOut || given.nights) ? Calendar.daysBetween(stay.checkIn, stay.checkOut) : undefined;
  const field = (f, value) => (value === undefined ? f : { ...f, default: value });
  return {
    version: 1,
    components: [{
      kind: "form", id: "stay-details", title: "Your stay",
      description: "Your dates and how many of you, so the search shows rooms that are really free.",
      schema: {
        type: "object", required: ["checkIn", "guests"],
        properties: {
          checkIn: field({ type: "string", format: "date", title: "Check-in" }, given.checkIn ? stay.checkIn : undefined),
          nights: field({ type: "integer", minimum: 1, maximum: 14, title: "Nights" }, nights),
          guests: field({ type: "integer", minimum: 1, maximum: 8, title: "Guests" }, given.guests === undefined ? undefined : stay.guests),
        },
      },
      submitLabel: "Show free rooms",
    }],
  };
}
