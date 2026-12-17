/**
 * Links out from a place: Google Maps (a plain URL, no key, nothing from Google stored here)
 * and its pages at the sources the data came from.
 */
export const EateryLinks = {
  /** Search Google Maps for the place by name and street address, or by its point when there is no address. */
  googleMaps(eatery) {
    const { lat, lng } = eatery.location;
    const query = eatery.address ? `${eatery.name}, ${eatery.address}, Hà Nội` : `${lat},${lng}`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  },

  /** Where anyone can fix this place on OpenStreetMap, or null if it is not from there. */
  fixOnOsm(eatery) {
    const osm = eatery.sources?.find((s) => s.name === "OpenStreetMap");
    if (!osm) return null;
    const [type, id] = osm.ref.split("/");
    return `https://www.openstreetmap.org/edit?${type}=${id}`;
  },
};
