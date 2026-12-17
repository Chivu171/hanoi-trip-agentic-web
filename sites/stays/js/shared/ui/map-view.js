import { el } from "./dom.js";

/**
 * A map of pins, wrapping MapLibre GL so the rest of the code never touches it.
 * Pins: {id, lat, lng, label, title}. `label` is the short text on the pin (a price, a number).
 * If MapLibre didn't load, or the browser can't draw WebGL, the map says so and every method
 * does nothing.
 */
export class MapView {
  constructor(maplibregl, container, { style, center, zoom = 15, maxZoom = 18 }) {
    this.lib = maplibregl;
    this.pins = new Map();
    this.selectListeners = new Set();
    this.map = null;
    try {
      if (!maplibregl) throw new Error("MapLibre did not load");
      this.map = new maplibregl.Map({
        container, style, center: [center.lng, center.lat], zoom, maxZoom,
        // The page scrolls past the map: zoom with the buttons, a pinch, or ctrl/⌘ + scroll.
        cooperativeGestures: true,
        attributionControl: { compact: true },
      });
      this.map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
      this.map.on("style.load", () => this.useLocalNames());
    } catch {
      container.append(el("p", { class: "map-missing" }, "The map couldn't load. The list still works."));
      this.map = null;
    }
  }

  /**
   * Street and place names as they are written in Hà Nội ("Phố Lý Quốc Sư", not "Ly Quoc Su
   * Street"), so the map matches street signs and the addresses in the list.
   */
  useLocalNames() {
    for (const layer of this.map.getStyle().layers) {
      if (layer.type === "symbol" && this.map.getLayoutProperty(layer.id, "text-field")) {
        this.map.setLayoutProperty(layer.id, "text-field", ["coalesce", ["get", "name"], ["get", "name:latin"], ["get", "name_en"]]);
      }
    }
  }

  setPins(pins) {
    if (!this.map) return;
    for (const marker of this.pins.values()) marker.remove();
    this.pins.clear();
    for (const pin of pins) {
      // A zero-size anchor on the point; the pill sits above it (see .map-pin in base.css).
      const element = el("div", { class: "map-pin-wrap", title: pin.title },
        el("button", { type: "button", class: "map-pin", "aria-label": pin.title }, pin.label));
      element.addEventListener("click", (event) => {
        event.stopPropagation();
        this.emitSelect(pin.id);
      });
      const marker = new this.lib.Marker({ element, anchor: "center" }).setLngLat([pin.lng, pin.lat]).addTo(this.map);
      this.pins.set(pin.id, marker);
    }
  }

  /** A "you are here" dot, or none (null). The next fit() keeps it in view. */
  showMe(point) {
    if (!this.map) return;
    this.me?.remove();
    this.me = null;
    if (!point) return;
    const element = el("div", { class: "me-dot", title: "You are here", "aria-label": "You are here", role: "img" }, el("span", { class: "me-pulse" }));
    this.me = new this.lib.Marker({ element, anchor: "center" }).setLngLat([point.lng, point.lat]).addTo(this.map);
  }

  /** Zoom to show every pin, and the visitor if they shared where they are. */
  fit() {
    if (!this.map || (this.pins.size === 0 && !this.me)) return;
    const bounds = new this.lib.LngLatBounds();
    for (const marker of this.pins.values()) bounds.extend(marker.getLngLat());
    if (this.me) bounds.extend(this.me.getLngLat());
    this.map.fitBounds(bounds, { padding: 56, maxZoom: 16, duration: 600 });
  }

  highlight(id) {
    for (const [pinId, marker] of this.pins) {
      const element = marker.getElement();
      element.classList.toggle("active", pinId === id);
      element.style.zIndex = pinId === id ? "10" : "";
    }
  }

  focus(id) {
    const marker = this.pins.get(id);
    if (marker) this.map.easeTo({ center: marker.getLngLat() });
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
    if (this.map) this.map.resize();
  }
}
