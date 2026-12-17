import { ok, fail } from "../shared/core/result.js";
import { Calendar } from "../shared/core/calendar.js";
import { OpeningHours } from "../shared/core/opening-hours.js";
import { PlaceFilter } from "../domain/place-filter.js";

/** Places worth seeing: search, details, and which tours visit them. Read-only. */
export class PlaceService {
  constructor({ places, tours }) {
    this.places = places;
    this.tours = tours;
  }

  /** Filters: {category, openOn, freeOnly}. Items carry the day's hours for `openOn` (or today). */
  search(filters = {}) {
    if (filters.openOn && !Calendar.isDate(filters.openOn)) return fail({ openOn: "Choose a date." });
    const day = filters.openOn || Calendar.today();
    const items = this.places.where((p) => PlaceFilter.matches(p, filters)).map((place) => ({
      id: place.id, place, location: place.location, hoursText: OpeningHours.describeDay(place.hours, day, { nextDay: true }), day,
    }));
    return ok({ items });
  }

  place(id) {
    const place = this.places.byId(id);
    if (!place) return fail({ placeId: `We don't know a place called "${id}".` });
    return ok({ place, tours: this.tours.where((t) => t.placeIds.includes(id)) });
  }

  categories() {
    return PlaceFilter.categories(this.places.all());
  }
}
