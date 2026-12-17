const SVG = "http://www.w3.org/2000/svg";

/** Line drawings, 24×24, drawn with the text colour. */
const PATHS = {
  bowl: "M3 11h18a9 9 0 0 1-18 0Z M8 7c0-1.5 1-1.5 1-3 M13 7c0-1.5 1-1.5 1-3 M18 7c0-1.5 1-1.5 1-3",
  grill: "M3 10h18 M5 10l-1 9 M19 10l1 9 M3 14h18 M8 6c0-1 1-1 1-2 M12 6c0-1 1-1 1-2 M16 6c0-1 1-1 1-2",
  bread: "M4 17 17 4a3 3 0 0 1 3 3L7 20a3 3 0 0 1-3-3Z M9 11l2 2 M12 8l2 2",
  cup: "M4 8h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6Z M17 10h2a2 2 0 0 1 0 4h-2 M8 2v3 M12 2v3",
  glass: "M6 3h12l-1.5 16a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2Z M6.5 8h11",
  fish: "M3 12c3-4 8-6 12-4l5-3v14l-5-3c-4 2-9 0-12-4Z M14 11h.01",
  pot: "M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z M2 10h20 M9 6c0-1.2 1-1.2 1-2.4 M14 6c0-1.2 1-1.2 1-2.4",
  leaf: "M5 19C5 10 11 4 20 4c0 9-6 15-15 15Z M5 19l8-8",
  cloche: "M3 18h18 M5 18a7 7 0 0 1 14 0 M12 11V9 M10 9h4",
};

/** Which drawing each cuisine (as a slug) gets. */
const BY_CUISINE = {
  "pho": "bowl", "home-cooking": "bowl", "sticky-rice": "bowl", "noodles": "bowl", "vietnamese": "bowl",
  "asian": "bowl", "chinese": "bowl", "japanese": "bowl", "korean": "pot",
  "bun-cha": "grill", "grill-bbq": "grill", "banh-mi": "bread", "coffee": "cup", "tea-juice": "cup",
  "desserts": "glass", "beer-snacks": "glass", "bars": "glass", "seafood": "fish",
  "hotpot": "pot", "vegetarian": "leaf", "western": "cloche", "other": "cloche",
};

/** An <svg> for a cuisine slug such as "bun-cha"; a bowl if we have no drawing for it. */
export function cuisineIcon(slug, size = 40, doc = globalThis.document) {
  const svg = doc.createElementNS(SVG, "svg");
  for (const [name, value] of Object.entries({ width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 1.6, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", class: "cuisine-icon" })) {
    svg.setAttribute(name, String(value));
  }
  const path = doc.createElementNS(SVG, "path");
  path.setAttribute("d", PATHS[BY_CUISINE[slug]] ?? PATHS.bowl);
  svg.append(path);
  return svg;
}
