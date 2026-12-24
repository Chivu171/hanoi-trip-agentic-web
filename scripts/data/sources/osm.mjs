/**
 * OpenStreetMap places to eat and drink inside central Hà Nội (ODbL 1.0).
 * fetch() returns the raw Overpass JSON as text; parse(raw) turns it into source records.
 */
import { overpass } from "./overpass.mjs";
import { clean } from "../lib/text.mjs";

export const name = "osm";
/** south, west, north, east: the urban districts a visitor is likely to reach. */
export const BBOX = [20.98, 105.78, 21.08, 105.88];
export const AMENITIES = ["restaurant", "cafe", "fast_food", "bar", "pub", "food_court", "ice_cream"];
export const LICENSE = "ODbL-1.0";

export function query(bbox = BBOX) {
  return `[out:json][timeout:120];
nwr["amenity"~"^(${AMENITIES.join("|")})$"](${bbox.join(",")});
out center meta;`;
}

/**
 * "meta" brings each element's last edit time; keep that and drop who made it (user, uid,
 * changeset), which the pipeline never needs.
 */
export async function fetch(options) {
  const data = JSON.parse(await overpass(query(), options));
  data.elements = data.elements.map(({ user, uid, changeset, ...element }) => element);
  return JSON.stringify(data);
}

/** A place that OSM marks as gone (lifecycle prefixes) or closed. */
function isClosed(tags) {
  return Object.keys(tags).some((k) => /^(disused|was|abandoned|demolished|removed):/.test(k)) || /^(closed|off)$/i.test(tags.opening_hours ?? "");
}

function address(tags) {
  const street = clean(tags["addr:street"]);
  const number = clean(tags["addr:housenumber"]);
  if (!street) return clean(tags["addr:full"]);
  if (!number || new RegExp(`(^|\\s)${number.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\s|$)`).test(street)) return street;
  return `${number} ${street}`;
}

const VEGETARIAN = { only: "only", yes: "yes", limited: "some", no: "no" };

/** Values of outdoor_seating that mean seats outside. */
const OUTSIDE_SEATS = ["yes", "sidewalk", "terrace", "veranda"];

/**
 * "outdoor" only when the tags say so clearly: a street vendor, or seats outside and none
 * inside. Anything else is unknown (null), never "indoor": outdoor_seating=yes alone means
 * the place has seats outside as well, and names ("vỉa hè") are not evidence
 * (docs/data-pipeline-eats.md, "Ngoài trời").
 */
export function settingOf(tags) {
  if (tags.street_vendor === "yes") return "outdoor";
  if (tags.indoor_seating === "no" && OUTSIDE_SEATS.includes(tags.outdoor_seating)) return "outdoor";
  return null;
}

/** Raw Overpass JSON (text or object) → source records in the pipeline's common shape. */
export function parse(raw) {
  const data = typeof raw === "string" ? JSON.parse(raw) : raw;
  const records = [];
  for (const element of data.elements ?? []) {
    const tags = element.tags ?? {};
    const lat = element.lat ?? element.center?.lat;
    const lng = element.lon ?? element.center?.lon;
    const ref = `${element.type}/${element.id}`;
    records.push({
      source: "osm",
      ref,
      id: `osm-${element.type}-${element.id}`,
      name: clean(tags.name) ?? clean(tags["name:vi"]),
      nameEn: clean(tags["name:en"]),
      kind: tags.amenity ?? null,
      cuisineTags: (tags.cuisine ?? "").split(";").map((c) => clean(c)?.toLowerCase()).filter(Boolean),
      location: lat == null || lng == null ? null : { lat, lng },
      address: address(tags),
      houseNumber: clean(tags["addr:housenumber"]),
      street: clean(tags["addr:street"]),
      brand: clean(tags.brand),
      branch: clean(tags.branch),
      hoursText: clean(tags.opening_hours),
      priceText: null,
      summary: null,
      phone: clean(tags.phone ?? tags["contact:phone"]),
      website: clean(tags.website ?? tags["contact:website"]),
      vegetarian: VEGETARIAN[tags["diet:vegetarian"]] ?? null,
      setting: settingOf(tags),
      closed: isClosed(tags),
      checkDate: clean(tags.check_date ?? tags["survey:date"]),
      tagCount: Object.keys(tags).length,
      provenance: { name: "OpenStreetMap", ref, url: `https://www.openstreetmap.org/${ref}`, license: LICENSE, lastedit: element.timestamp?.slice(0, 10) ?? null },
    });
  }
  return records;
}
