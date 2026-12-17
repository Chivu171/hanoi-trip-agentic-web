import { ok, fail, hasErrors } from "../shared/core/result.js";
import { Calendar } from "../shared/core/calendar.js";
import { Geo } from "../shared/core/geo.js";
import { EateryFilter } from "../domain/eatery-filter.js";
import { EateryLinks } from "../domain/eatery-links.js";

/**
 * Everything a guest can do on Hanoi Eats: find real places to eat, read about one, and keep
 * a trip plan of where to eat which day. The page calls these now; agent actions will call
 * the same methods later. Every method returns {ok, ...} or {ok: false, errors}.
 * Places are not booked here: saving to the plan sends nothing to anyone.
 */
export class EatsService {
  constructor({ eateries, plan }) {
    this.eateries = eateries;
    this.plan = plan;
  }

  /**
   * Filters: see EateryFilter. Items carry whether the place is open now and at the time asked
   * for (`openThen`, same as openNow when no `at`): true, false, or null when nobody knows its
   * hours, and the walk in minutes (and km) from `near`. `limit` keeps the first so many.
   */
  search({ limit = Infinity, ...filters } = {}) {
    const near = filters.near || Geo.LAKE;
    const items = this.eateries.where((e) => EateryFilter.matches(e, filters)).map((eatery) => ({
      id: eatery.id, eatery, location: eatery.location,
      openNow: EateryFilter.isOpen(eatery),
      openThen: EateryFilter.isOpen(eatery, filters.at),
      walk: Geo.walkMinutes(eatery.location, near),
      km: Geo.distanceKm(eatery.location, near),
    }));
    const sorted = EateryFilter.sort(items, filters.sort, near);
    return ok({ total: sorted.length, items: sorted.slice(0, limit) });
  }

  eatery(id) {
    const eatery = this.eateries.byId(id);
    return eatery ? ok({ eatery }) : fail({ eateryId: `We don't know a place called "${id}".` });
  }

  /** [{cuisine, count}], most places first. */
  cuisines() {
    return EateryFilter.cuisines(this.eateries.all());
  }

  /** The trip plan, by day. */
  savedPlaces() {
    return ok({ entries: this.plan.all() });
  }

  /** Days this place is saved for. */
  savedDays(eateryId) {
    return this.plan.daysFor(eateryId);
  }

  /** Save a place to the plan for a day, with an optional time ("19:00"). Saving again changes the time. */
  savePlace({ eateryId, date, time = "" }) {
    const eatery = this.eateries.byId(eateryId);
    const errors = {};
    if (!eatery) errors.eateryId = "Choose a place to eat.";
    if (!Calendar.isDate(date)) errors.date = "Choose a day.";
    else if (date < Calendar.today()) errors.date = "That day has passed.";
    if (time && !Calendar.isTime(time)) errors.time = "Write the time like 19:00.";
    if (hasErrors(errors)) return fail(errors);
    const before = this.plan.find(eateryId, date);
    const entry = this.plan.put({
      eateryId, name: eatery.name, area: eatery.area, address: EateryLinks.where(eatery), location: eatery.location, date, time,
    });
    return ok({ entry, changed: Boolean(before) });
  }

  removePlace({ eateryId, date }) {
    return this.plan.remove(eateryId, date) ? ok({}) : fail({ eateryId: "That place isn't in your plan for that day." });
  }
}
