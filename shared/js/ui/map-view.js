import { el } from "./dom.js";

/**
 * A map of pins, wrapping Leaflet so the rest of the code never touches it.
 * Pins: {id, lat, lng, label, title}. `label` is the short text on the pin (a price, a number).
 * If Leaflet didn't load, the map says so and every method does nothing.
 */
export class MapView {
  constructor(L, container, { tiles, center, zoom = 15 }) {
    this.L = L;
    this.pins = new Map();
    this.selectListeners = new Set();
    if (!L) {
      container.append(el("p", { class: "map-missing" }, "The map couldn't load. The list still works."));
      this.map = null;
      return;
    }
    this.map = L.map(container, { scrollWheelZoom: false }).setView([center.lat, center.lng], zoom);
    L.tileLayer(tiles.url, { attribution: tiles.attribution, maxZoom: tiles.maxZoom }).addTo(this.map);
    this.layer = L.featureGroup().addTo(this.map);
  }

  setPins(pins) {
    if (!this.map) return;
    this.layer.clearLayers();
    this.pins.clear();
    for (const pin of pins) {
      const icon = this.L.divIcon({ className: "map-pin-wrap", html: el("span", { class: "map-pin" }, pin.label), iconSize: null });
      const marker = this.L.marker([pin.lat, pin.lng], { icon, title: pin.title, alt: pin.title, riseOnHover: true })
        .on("click", () => this.emitSelect(pin.id))
        .addTo(this.layer);
      this.pins.set(pin.id, marker);
    }
  }

  /** Zoom to show every pin. */
  fit() {
    if (!this.map || this.pins.size === 0) return;
    this.map.fitBounds(this.layer.getBounds(), { padding: [48, 48], maxZoom: 16 });
  }

  highlight(id) {
    for (const [pinId, marker] of this.pins) {
      const active = pinId === id;
      marker.getElement()?.classList.toggle("active", active);
      marker.setZIndexOffset(active ? 1000 : 0);
    }
  }

  focus(id) {
    const marker = this.pins.get(id);
    if (marker) this.map.panTo(marker.getLatLng());
    this.highlight(id);
  }

  onSelect(listener) {
    this.selectListeners.add(listener);
  }

  emitSelect(id) {
    for (const listener of this.selectListeners) listener(id);
  }

  /** Call after the map's container changes size or becomes visible. */
  refresh() {
    if (this.map) this.map.invalidateSize();
  }
}
