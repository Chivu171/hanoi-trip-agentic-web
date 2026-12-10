import { el } from "./dom.js";

/** A link that opens walking directions to a point in the visitor's maps app. */
export function directionsLink({ lat, lng }, label = "Directions ↗") {
  const href = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`;
  return el("a", { class: "button ghost small", href, target: "_blank", rel: "noopener" }, label);
}
