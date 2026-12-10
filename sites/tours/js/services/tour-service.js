import { ok, fail, hasErrors } from "../shared/core/result.js";
import { ContactRules } from "../shared/core/contact-rules.js";
import { STATUS, HOLDING } from "../shared/core/request-ledger.js";
import { Money } from "../shared/core/money.js";
import { TourSchedule } from "../domain/tour-schedule.js";
import { TourRules } from "../domain/tour-rules.js";

/**
 * Everything a guest can do with tours: find departures, price one, send a request to
 * the operator, look it up, cancel it. The page calls these now; agent actions will call
 * the same methods later. Every method returns {ok, ...} or {ok: false, errors}.
 */
export class TourService {
  constructor({ tours, places, seats, ledger }) {
    this.tours = tours;
    this.places = places;
    this.seats = seats;
    this.ledger = ledger;
  }

  /**
   * Tours with a departure from `from` to `until` that has room for `people`.
   * Filters: {from, until, people, category}. Items list their departures.
   */
  search({ from, until, people = 1, category = "" }) {
    const errors = { ...TourRules.checkRange(from, until), ...TourRules.checkPeople(people) };
    if (hasErrors(errors)) return fail(errors);
    const items = [];
    for (const tour of this.tours.where((t) => !category || t.category === category)) {
      const departures = this.departures(tour, from, until);
      const open = departures.filter((d) => d.seatsLeft >= people);
      if (!open.length) continue;
      items.push({ id: tour.id, tour, location: tour.meetingPoint.location, departures, next: open[0], total: tour.price * people });
    }
    items.sort((a, b) => (a.next.date + a.tour.start).localeCompare(b.next.date + b.tour.start));
    return ok({ items });
  }

  departures(tour, from, until) {
    return TourSchedule.dates(tour, from, until)
      .filter((date) => !TourSchedule.hasStarted(tour, date))
      .map((date) => ({ date, seatsLeft: this.seats.seatsLeft(tour, date) }));
  }

  tour(id) {
    const tour = this.tours.byId(id);
    if (!tour) return fail({ tourId: `We don't have a tour called "${id}".` });
    return ok({ tour, places: tour.placeIds.map((pid) => this.places.byId(pid)).filter(Boolean) });
  }

  /** Check and price a request: {tourId, date, people, diet}. */
  quote(request) {
    const tour = this.tours.byId(request.tourId);
    if (!tour) return fail({ tourId: "Choose a tour." });
    const errors = TourRules.check(tour, request);
    if (hasErrors(errors)) return fail(errors);
    const seatsLeft = this.seats.seatsLeft(tour, request.date);
    if (seatsLeft < request.people) {
      return fail({ people: seatsLeft ? `Only ${seatsLeft} seat${seatsLeft > 1 ? "s" : ""} left on that day.` : "That departure is full. Try another day." });
    }
    const total = tour.price * request.people;
    return ok({ tour, seatsLeft, quote: { lines: [{ label: tour.name, detail: `${request.people} × ${Money.vnd(tour.price)}`, amount: total }], total } });
  }

  /** Send a request to the operator. A write: the agent must get the guest's OK first. */
  request(request, contact) {
    const quoted = this.quote(request);
    const errors = { ...(quoted.ok ? {} : quoted.errors), ...ContactRules.check(contact) };
    if (hasErrors(errors)) return fail(errors);
    const { tour, quote } = quoted;
    const record = this.ledger.add({
      item: {
        tourId: tour.id, tourName: tour.name, operator: tour.operator.name, date: request.date, start: tour.start,
        people: request.people, diet: request.diet || tour.diets[0], total: quote.total, meetingPoint: tour.meetingPoint.name,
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
