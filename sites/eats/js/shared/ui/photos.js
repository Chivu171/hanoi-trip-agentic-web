import { el } from "./dom.js";

/**
 * A site's photos (data/photos.json, from Wikimedia Commons), looked up by id.
 * Every photo shown on a page is credited somewhere on it, as its licence asks.
 */
export class PhotoSet {
  constructor(items = []) {
    this.byId = new Map(items.map((photo) => [photo.id, photo]));
  }

  get(id) {
    return this.byId.get(id) ?? null;
  }

  all() {
    return [...this.byId.values()];
  }
}

/** <figure> with the photo; `credit` adds its caption, `note` a line before the credit. */
export function photoFigure(photo, { alt = "", className = "", credit = false, note = "", eager = false } = {}) {
  return el("figure", { class: `photo ${className}`.trim() },
    el("img", { src: photo.src, alt, width: String(photo.width), height: String(photo.height), loading: eager ? "eager" : "lazy", decoding: "async" }),
    credit ? el("figcaption", { class: "photo-credit" }, note ? `${note} ` : "", photoCredit(photo)) : null);
}

/** "Photo: Artist, CC BY-SA 2.0, via Wikimedia Commons", with links. */
export function photoCredit(photo) {
  const link = (href, text) => (href ? el("a", { href, target: "_blank", rel: "noopener" }, text) : text);
  return el("span", {}, "Photo: ", link(photo.page, photo.artist), ", ", link(photo.licenseUrl, photo.license), ", via Wikimedia Commons");
}
