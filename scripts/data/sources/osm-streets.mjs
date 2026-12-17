/**
 * Named streets and lanes from OpenStreetMap (ODbL 1.0) within 60 m of any place to eat. Two uses:
 * a place with no address tags is shown as "near <street>", and an address typed without accents
 * ("12 Hang Voi") gets the street's real spelling back ("12 Hàng Vôi").
 * fetch() returns raw Overpass JSON as text; parse(raw) → [{ name, line: [[lat, lng], …] }].
 */
import { overpass } from "./overpass.mjs";
import { BBOX, AMENITIES } from "./osm.mjs";
import { clean } from "../lib/text.mjs";

export const name = "osm-streets";

export function query(bbox = BBOX) {
  return `[out:json][timeout:180];
nwr["amenity"~"^(${AMENITIES.join("|")})$"](${bbox.join(",")})->.eat;
way(around.eat:60)["highway"]["name"];
out tags geom;`;
}

/** Keep only what the pipeline reads: the name, the kind of road, the line. */
export async function fetch(options) {
  const data = JSON.parse(await overpass(query(), options));
  data.elements = data.elements.map((e) => ({ type: e.type, id: e.id, tags: { name: e.tags.name, highway: e.tags.highway }, geometry: e.geometry }));
  return JSON.stringify(data);
}

export function parse(raw) {
  const data = typeof raw === "string" ? JSON.parse(raw) : raw;
  return (data.elements ?? [])
    .filter((e) => e.type === "way" && e.geometry?.length > 1)
    .map((e) => ({ name: clean(e.tags?.name), highway: e.tags?.highway ?? null, line: e.geometry.map((p) => [p.lat, p.lon]) }))
    .filter((s) => s.name);
}
