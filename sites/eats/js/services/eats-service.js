import { ok, fail, hasErrors } from "../shared/core/result.js";
import { ContactRules } from "../shared/core/contact-rules.js";
import { STATUS, HOLDING } from "../shared/core/request-ledger.js";
import { OpeningHours } from "../shared/core/opening-hours.js";
import { Geo } from "../shared/core/geo.js";
import { EateryFilter } from "../domain/eatery-filter.js";
import { ReservationRules } from "../domain/reservation-rules.js";

/**
 * Everything a guest can do on Hanoi Eats: find places to eat, see free tables, send a
 * table request, look it up, cancel it. The page calls these now; agent actions will
 * call the same methods later. Every method returns {ok, ...} or {ok: false, errors}.
 */
export class EatsService {
  constructor({ eateries, tables, ledger }) {
    this.eateries = eateries;
    this.tables = tables;
    this.ledger = ledger;
  }

  /**
   * Filters: see EateryFilter. Items carry whether the place is open now, whether it is open
   * at the time asked for (`openThen`, same as openNow when no `at`), and the walk in minutes.
   */
  search(filters = {}) {
    const near = filters.near || Geo.LAKE;
    const items = this.eateries.where((e) => EateryFilter.matches(e, filters)).map((eatery) => ({
      id: eatery.id, eatery, location: eatery.location,
      openNow: OpeningHours.isOpenNow(eatery.hours),
      openThen: EateryFilter.isOpen(eatery, filters.at),
      walk: Geo.walkMinutes(eatery.location, near),
    }));
    return ok({ items: EateryFilter.sort(items, filters.sort, near) });
  }

  eatery(id) {
    const eatery = this.eateries.byId(id);
    return eatery ? ok({ eatery }) : fail({ eateryId: `We don't know a place called "${id}".` });
  }

  cuisines() {
    return EateryFilter.cuisines(this.eateries.all());
  }

  /** Reservation times on a date for a party: [{time, free}]. */
  availableTimes({ eateryId, date, people }) {
    const eatery = this.eateries.byId(eateryId);
    if (!eatery) return fail({ eateryId: "Choose a place to eat." });
    const errors = ReservationRules.check(eatery, { date, people });
    if (hasErrors(errors)) return fail(errors);
    return ok({ eatery, times: this.tables.times(eatery, date, people) });
  }

  /** Send a table request. A write: the agent must get the guest's OK first. */
  request({ eateryId, date, time, people }, contact) {
    const found = this.availableTimes({ eateryId, date, people });
    const errors = { ...(found.ok ? {} : found.errors), ...ContactRules.check(contact) };
    let table = -1;
    if (found.ok) {
      const slot = found.times.find((t) => t.time === time);
      if (!slot) errors.time = "Choose one of the times shown.";
      else if (!slot.free) errors.time = "That time just filled up. Choose another.";
      else table = this.tables.freeTable(found.eatery, date, time, people);
    }
    if (hasErrors(errors)) return fail(errors);
    const record = this.ledger.add({
      item: { eateryId, eateryName: found.eatery.name, address: found.eatery.address, date, time, people, table },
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
