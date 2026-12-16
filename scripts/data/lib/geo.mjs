/** Distances and point-in-area tests on lat/lng. Pure functions. */

const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;

/** Great-circle distance in metres between two { lat, lng }. */
export function metres(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Even-odd test against a boundary given as loose line pieces ([[lat,lng], …] each), the way
 * Overpass returns a relation's member ways. The pieces need not be joined or ordered: every
 * edge of every closed ring is counted once, which is all the even-odd rule needs.
 */
export function insideLines(point, lines) {
  let inside = false;
  const { lat: y, lng: x } = point;
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const [y1, x1] = line[i - 1];
      const [y2, x2] = line[i];
      if ((y1 > y) !== (y2 > y) && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside;
    }
  }
  return inside;
}
