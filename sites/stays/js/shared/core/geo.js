/** Distances between {lat, lng} points, and what they mean on foot. */
export class Geo {
  /** Hoàn Kiếm Lake, the centre most visitors measure from. */
  static LAKE = { lat: 21.0287, lng: 105.8524 };
  static WALK_KMH = 4.5;

  static distanceKm(a, b) {
    const rad = (deg) => (deg * Math.PI) / 180;
    const dLat = rad(b.lat - a.lat);
    const dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.sqrt(h));
  }

  /** Walking minutes, with 30% added because streets aren't straight lines. */
  static walkMinutes(a, b) {
    return Math.max(1, Math.round((Geo.distanceKm(a, b) * 1.3 / Geo.WALK_KMH) * 60));
  }

  /** "6 min walk from you" nearby, "3.2 km from you" further: how far `point` is from `from`. */
  static howFar(point, from, name = "you") {
    const minutes = Geo.walkMinutes(point, from);
    return minutes <= 25 ? `${minutes} min walk from ${name}` : `${Geo.distanceKm(point, from).toFixed(1)} km from ${name}`;
  }

  /** A copy of items (each with a `location`), nearest to `from` first. */
  static byDistance(items, from) {
    return [...items].sort((a, b) => Geo.distanceKm(a.location, from) - Geo.distanceKm(b.location, from));
  }

  /** "6 min walk to Hoàn Kiếm Lake" or "2.4 km from Hoàn Kiếm Lake" */
  static fromLake(point) {
    const minutes = Geo.walkMinutes(point, Geo.LAKE);
    return minutes <= 25 ? `${minutes} min walk to Hoàn Kiếm Lake` : `${Geo.distanceKm(point, Geo.LAKE).toFixed(1)} km from Hoàn Kiếm Lake`;
  }
}
