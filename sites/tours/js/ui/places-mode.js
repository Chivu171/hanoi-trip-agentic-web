import { plural } from "../shared/ui/dom.js";
import { placeCard } from "./place-card.js";

/**
 * The "Places to see" view of the browse area. Every mode has the same shape:
 * {filters, search(), renderItem(item), toPin(item), open(id), countText(n)}
 */
export class PlacesMode {
  constructor({ service, filters, detail, photos }) {
    this.service = service;
    this.photos = photos;
    this.filters = filters;
    this.detail = detail;
    this.numbers = new Map();
  }

  search() {
    const result = this.service.search(this.filters.value());
    const items = result.ok ? result.items : [];
    this.numbers = new Map(items.map((item, i) => [item.id, i + 1]));
    return items;
  }

  renderItem(item) {
    return placeCard(item, this.numbers.get(item.id), { photo: this.photos.get(item.id), onOpen: (id) => this.open(id) });
  }

  toPin(item) {
    return { id: item.id, lat: item.location.lat, lng: item.location.lng, label: String(this.numbers.get(item.id)), title: item.place.name };
  }

  open(id) {
    this.detail.openPlace(id);
  }

  countText(n) {
    return plural(n, "place");
  }
}
