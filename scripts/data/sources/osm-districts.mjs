/**
 * Hà Nội's district (quận) boundaries from OpenStreetMap, used to say which district a place is in.
 * Việt Nam dropped districts as an administrative level on 1 July 2025; OSM now keeps them as
 * boundary=historic, and admin_level 6 holds the new wards. Visitors, guidebooks and Wikivoyage
 * still say "Hoàn Kiếm", "Tây Hồ", "Đống Đa", so the old districts are what we show.
 * fetch() returns raw Overpass JSON as text; parse(raw) → [{ name, lines }].
 */
import { overpass } from "./overpass.mjs";
import { BBOX } from "./osm.mjs";
import { clean } from "../lib/text.mjs";

export const name = "osm-districts";

export function query(bbox = BBOX) {
  return `[out:json][timeout:120];
rel["boundary"="historic"]["name"~"^(Quận|Huyện) "](${bbox.join(",")});
out geom;`;
}

export function fetch(options) {
  return overpass(query(), options);
}

/** "Quận Hoàn Kiếm" → "Hoàn Kiếm". */
export function shortName(full) {
  return clean(full)?.replace(/^(Quận|Huyện|Thị xã|Thành phố)\s+/u, "") ?? null;
}

export function parse(raw) {
  const data = typeof raw === "string" ? JSON.parse(raw) : raw;
  return (data.elements ?? [])
    .filter((e) => e.type === "relation" && e.members)
    .map((e) => ({
      name: shortName(e.tags?.name),
      lines: e.members
        .filter((m) => m.type === "way" && m.geometry && (m.role === "outer" || m.role === "inner" || m.role === ""))
        .map((m) => m.geometry.map((p) => [p.lat, p.lon])),
    }))
    .filter((d) => d.name && d.lines.length);
}
