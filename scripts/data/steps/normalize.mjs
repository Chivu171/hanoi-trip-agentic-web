/** A merged source record → one eatery in the shape the Eats site and its agent read. */
import { parseOpeningHours, fromEnglish } from "./opening-hours.mjs";
import { priceLevel } from "./price.mjs";
import { cuisineGroup } from "./cuisine.mjs";
import { wordsPattern } from "../lib/text.mjs";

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

/** @param {(location) => { district, area }} locate  from steps/area.mjs */
export function normalize(record, { locate }) {
  const { district, area } = locate(record.location);
  return {
    id: record.id,
    name: record.name,
    nameEn: record.nameEn,
    kind: kind(record),
    cuisine: cuisineGroup({ name: [record.name, record.nameEn].filter(Boolean).join(" · "), cuisineTags: record.cuisineTags, kind: record.kind, vegetarian: record.vegetarian }),
    cuisineTags: record.cuisineTags,
    area,
    district,
    address: record.address,
    location: { lat: Number(record.location.lat.toFixed(6)), lng: Number(record.location.lng.toFixed(6)) },
    hours: hours(record),
    hoursText: record.hoursText,
    priceLevel: priceLevel(record.priceText, record.headings ?? []),
    priceText: record.priceText,
    summary: record.summary,
    phone: record.phone,
    website: record.website,
    vegetarian: record.vegetarian,
    sources: record.provenance.map(({ lastedit, ...p }) => (lastedit ? { ...p, lastedit } : p)),
  };
}
