import { plural } from "../shared/ui/dom.js";
import { tourCard } from "./tour-card.js";

/** The "Tours" view of the browse area. Same shape as PlacesMode. */
export class ToursMode {
  constructor({ service, filters, detail }) {
    this.service = service;
    this.filters = filters;
    this.detail = detail;
  }

  search() {
    const result = this.service.search(this.filters.value());
    this.filters.showErrors(result.ok ? null : result.errors);
    return result.ok ? result.items : [];
  }

  renderItem(item) {
    return tourCard(item, { people: this.filters.value().people, onOpen: (id) => this.open(id) });
  }

  toPin(item) {
    return { id: item.id, lat: item.location.lat, lng: item.location.lng, label: item.tour.start, title: `${item.tour.name} (meeting point)` };
  }

  open(id) {
    const { from, until, people } = this.filters.value();
    this.detail.openTour(id, { from, until, people });
  }

  countText(n) {
    return `${plural(n, "tour")} with seats`;
  }
}
