import { Geo } from "../core/geo.js";

/** Further than this from Hoàn Kiếm Lake is not "in Hà Nội" for walking times. */
export const HANOI_RADIUS_KM = 40;

const MESSAGES = {
  1: "Location is blocked for this site. Allow it from the icon in the address bar, or pick a place from the list.",
  2: "Your device couldn't find where you are. Pick a place from the list instead.",
  3: "Finding you took too long. Try again, or pick a place from the list.",
};

/**
 * Where the visitor is, from the browser (it asks them first). Nothing is sent anywhere: the
 * point stays in this page. Resolves {lat, lng, accuracy} in metres; rejects with an Error
 * whose message can be shown as it is.
 */
export function locate({ geolocation = globalThis.navigator?.geolocation, timeout = 10000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!geolocation) {
      reject(new Error("This browser can't share your location. Pick a place from the list instead."));
      return;
    }
    geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude, accuracy: Math.round(coords.accuracy ?? 0) }),
      (error) => reject(new Error(MESSAGES[error?.code] ?? MESSAGES[2])),
      { enableHighAccuracy: true, timeout, maximumAge: 60000 },
    );
  });
}

/** Close enough to Hà Nội for walking times to mean something? */
export function inHanoi(point) {
  return Geo.distanceKm(point, Geo.LAKE) <= HANOI_RADIUS_KM;
}
