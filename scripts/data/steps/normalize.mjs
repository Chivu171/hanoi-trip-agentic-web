/** A merged source record → one eatery in the shape the Eats site and its agent read. */
import { parseOpeningHours, fromEnglish } from "./opening-hours.mjs";
import { priceLevel } from "./price.mjs";
import { cuisineGroup } from "./cuisine.mjs";
import { wordsPattern } from "../lib/text.mjs";
import { tidyAddress, nearestStreet, streetsNear, streetSpellings } from "./address.mjs";

const KIND = { restaurant: "Restaurant", cafe: "Café", fast_food: "Fast food", bar: "Bar", pub: "Pub", food_court: "Food court", ice_cream: "Ice cream", eat: "Restaurant" };
const COFFEE = wordsPattern(["coffee", "cafe", "café", "cà phê", "ca phe", "tea"]);

function kind(record) {
  if (record.kind === "drink") return COFFEE.test(record.name) ? "Café" : "Bar";
  return KIND[record.kind] ?? "Restaurant";
}

function hours(record) {
  const source = record.hoursSource ?? record.source;
  if (source === "wikivoyage") return parseOpeningHours(fromEnglish(record.hoursText), { additive: true });
  // OSM syntax first; some mappers write "Monday-Sunday 08:00 - 23:00", which the English reader handles
  return parseOpeningHours(record.hoursText) ?? parseOpeningHours(fromEnglish(record.hoursText));
}

/**
 * @param {(location) => { district, area }} locate  from steps/area.mjs
 * @param {{ streets, districts }} [addresses]  OSM streets near the places (steps/address.mjs)
 */
export function normalize(record, { locate, addresses = {} }) {
  const { district, area } = locate(record.location);
  // spell a street the way OSM spells the streets around this place, not one across town
  const spellings = addresses.streets ? streetSpellings(streetsNear(record.location, addresses.streets)) : undefined;
  const address = tidyAddress(record.address, { ...addresses, spellings });
  return {
    id: record.id,
    name: record.name,
    nameEn: record.nameEn,
    kind: kind(record),
    cuisine: cuisineGroup({ name: [record.name, record.nameEn].filter(Boolean).join(" · "), cuisineTags: record.cuisineTags, kind: record.kind, vegetarian: record.vegetarian }),
    cuisineTags: record.cuisineTags,
    area,
    district,
    address,
    nearStreet: address || !addresses.streets ? null : nearestStreet(record.location, addresses.streets),
    location: { lat: Number(record.location.lat.toFixed(6)), lng: Number(record.location.lng.toFixed(6)) },
    hours: hours(record),
    hoursText: record.hoursText,
    priceLevel: priceLevel(record.priceText, record.headings ?? []),
    priceText: record.priceText,
    summary: record.summary,
    phone: record.phone,
    website: record.website,
    vegetarian: record.vegetarian,
    // Only "outdoor" is ever known (sources/osm.mjs settingOf); unknown leaves the field out.
    ...(record.setting ? { setting: record.setting } : {}),
    sources: record.provenance.map(({ lastedit, ...p }) => (lastedit ? { ...p, lastedit } : p)),
  };
}
