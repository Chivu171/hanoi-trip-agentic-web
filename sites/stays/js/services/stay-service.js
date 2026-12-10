import { ok, fail, hasErrors } from "../shared/core/result.js";
import { ContactRules } from "../shared/core/contact-rules.js";
import { STATUS, HOLDING } from "../shared/core/request-ledger.js";
import { StayRules } from "../domain/stay-rules.js";
import { StayPricing } from "../domain/stay-pricing.js";
import { ListingFilter } from "../domain/listing-filter.js";

/**
 * Everything a guest can do on Hanoi Stays. The page calls these now; the site's agent
 * actions will call the same methods later, so both follow one set of rules.
 * Every method returns {ok: true, ...} or {ok: false, errors} and refuses before changing anything.
 */
export class StayService {
  constructor({ listings, availability, ledger }) {
    this.listings = listings;
    this.availability = availability;
    this.ledger = ledger;
  }

  /**
   * Listings matching the filters. With valid dates and guests, only listings with a free
   * room that fits, priced for the stay. Criteria: {checkIn, checkOut, guests, area,
   * amenities, maxNightly, sort}.
   */
  search(criteria) {
    const stay = { checkIn: criteria.checkIn, checkOut: criteria.checkOut, guests: criteria.guests };
    const errors = StayRules.check(stay);
    if (hasErrors(errors)) return fail(errors);
    const items = [];
    for (const listing of this.listings.where((l) => ListingFilter.matches(l, criteria))) {
      const options = this.roomOptions(listing, stay).filter((o) => o.free && o.fits);
      if (!options.length) continue;
      const best = options.reduce((a, b) => (a.quote.total <= b.quote.total ? a : b));
      items.push({ id: listing.id, listing, location: listing.location, price: best.quote.perNight, total: best.quote.total, freeRooms: options.length });
    }
    return ok({ items: ListingFilter.sort(items, criteria.sort), nights: StayRules.nights(stay) });
  }

  /** Every room in a listing, with whether it fits, is free and what the stay costs. */
  roomOptions(listing, stay) {
    const datesOk = !hasErrors(StayRules.checkDates(stay));
    return listing.rooms.map((room) => ({
      room,
      fits: room.maxGuests >= (stay.guests || 1),
      free: datesOk && this.availability.isFree(listing.id, room.id, stay),
      quote: datesOk ? StayPricing.quote(room, stay) : null,
    }));
  }

  listing(id) {
    const listing = this.listings.byId(id);
    return listing ? ok({ listing }) : fail({ listingId: `We don't have a homestay called "${id}".` });
  }

  /** Price a stay in one room. Stay: {listingId, roomId, checkIn, checkOut, guests}. */
  quote(stay) {
    const listing = this.listings.byId(stay.listingId);
    if (!listing) return fail({ listingId: "Choose a homestay." });
    const room = listing.rooms.find((r) => r.id === stay.roomId);
    if (!room) return fail({ roomId: "Choose a room." });
    const errors = StayRules.check(stay, room);
    if (hasErrors(errors)) return fail(errors);
    if (!this.availability.isFree(listing.id, room.id, stay)) {
      return fail({ roomId: `The ${room.name} is taken on some of those nights. Try other dates or another room.` });
    }
    return ok({ listing, room, quote: StayPricing.quote(room, stay) });
  }

  /** Send a booking request to the host. A write: the agent must get the guest's OK first. */
  request(stay, contact) {
    const quoted = this.quote(stay);
    const errors = { ...(quoted.ok ? {} : quoted.errors), ...ContactRules.check(contact) };
    if (hasErrors(errors)) return fail(errors);
    const { listing, room, quote } = quoted;
    const record = this.ledger.add({
      item: {
        listingId: listing.id, listingName: listing.name, roomId: room.id, roomName: room.name,
        checkIn: stay.checkIn, checkOut: stay.checkOut, guests: stay.guests, total: quote.total, nights: quote.nights,
      },
      contact: ContactRules.clean(contact),
    });
    return ok({ request: record });
  }

  lookUp(code, lastName) {
    const record = this.ledger.find(code, lastName);
    return record ? ok({ request: record }) : fail({ code: "We can't find a request with that code and last name." });
  }

  /** Cancel a pending or confirmed request. A write: the agent must get the guest's OK first. */
  cancel(code, lastName) {
    const found = this.lookUp(code, lastName);
    if (!found.ok) return found;
    if (!HOLDING.includes(found.request.status)) return fail({ code: "This request is already closed." });
    return ok({ request: this.ledger.setStatus(found.request.code, STATUS.CANCELLED) });
  }
}
