/**
 * Links out from a place: Google Maps (a plain URL, no key, nothing from Google stored here)
 * and its pages at the sources the data came from.
 */
export const EateryLinks = {
  /**
   * Search Google Maps for the place: by name and address; by name and the street it is on when
   * only that is known; by its point when neither is.
   */
  googleMaps(eatery) {
    const { lat, lng } = eatery.location;
    const query = eatery.address ? `${eatery.name}, ${eatery.address}, Hà Nội`
      : eatery.nearStreet ? [eatery.name, eatery.nearStreet, eatery.district, "Hà Nội"].filter(Boolean).join(", ")
      : `${lat},${lng}`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  },

  /** Where to find it, in a few words: "79 Phố Hàng Gà", "Near Phố Chùa Láng", or null. */
  where(eatery) {
    return eatery.address ?? (eatery.nearStreet ? `Near ${eatery.nearStreet}` : null);
  },

  /** Where anyone can fix this place on OpenStreetMap, or null if it is not from there. */
  fixOnOsm(eatery) {
    const osm = eatery.sources?.find((s) => s.name === "OpenStreetMap");
    if (!osm) return null;
    const [type, id] = osm.ref.split("/");
    return `https://www.openstreetmap.org/edit?${type}=${id}`;
  },
};
