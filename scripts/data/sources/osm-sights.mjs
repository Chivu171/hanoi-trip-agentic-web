/**
 * OpenStreetMap (ODbL 1.0): the sights by their wikidata= tag, for opening hours, website
 * and where they are. A sight with no Q id can be found by an OSM element the seed names.
 */
import { overpass } from "./overpass.mjs";
import { clean } from "../lib/text.mjs";
import { BBOX } from "./osm.mjs";

export const name = "osm-sights";
export const LICENSE = "ODbL-1.0";

export function query(ids, elements = [], bbox = BBOX) {
  const byElement = elements.map((ref) => {
    const [type, id] = ref.split("/");
    return `${type}(${id});`;
  }).join("\n");
  return `[out:json][timeout:60];
(
nwr["wikidata"~"^(${ids.join("|")})$"](${bbox.join(",")});
${byElement}
);
out center meta;`;
}

export function fetcher(ids, elements) {
  return async (options) => {
    const data = JSON.parse(await overpass(query(ids, elements), options));
    data.elements = data.elements.map(({ user, uid, changeset, ...element }) => element);
    return JSON.stringify(data);
  };
}

/**
 * raw → [{ ref, wikidata, name, nameVi, openingHours, website, location, lastedit, url }].
 * A sight is often both an area and a building: keep every element, the build picks.
 */
export function parse(raw) {
  const data = typeof raw === "string" ? JSON.parse(raw) : raw;
  return (data.elements ?? []).map((e) => {
    const t = e.tags ?? {};
    const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon;
    const ref = `${e.type}/${e.id}`;
    return {
      ref,
      wikidata: t.wikidata ?? null,
      name: clean(t["name:en"] ?? t.name) || null,
      nameVi: clean(t["name:vi"] ?? t.name) || null,
      openingHours: clean(t.opening_hours) || null,
      website: clean(t.website ?? t["contact:website"]) || null,
      location: lat != null && lng != null ? { lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5 } : null,
      lastedit: e.timestamp ? e.timestamp.slice(0, 10) : null,
      url: `https://www.openstreetmap.org/${ref}`,
    };
  });
}

/** Elements for a sight; the one with opening hours first. */
export function elementsFor(elements, { wikidata, osm = [] }) {
  const mine = elements.filter((e) => (wikidata && e.wikidata === wikidata) || osm.includes(e.ref));
  return mine.sort((a, b) => Number(Boolean(b.openingHours)) - Number(Boolean(a.openingHours)));
}
