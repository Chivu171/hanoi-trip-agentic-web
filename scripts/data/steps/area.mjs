/**
 * Where a place is, in words a visitor knows: the tourist area it is close to (the Eats site's
 * own landmarks), else its district from the OSM boundaries ("Cầu Giấy").
 */
import { LANDMARKS } from "../../../sites/eats/js/domain/landmarks.js";
import { metres, insideLines } from "../lib/geo.mjs";

/** Landmark id → the area's short name and how far (metres) it reaches. */
export const AREAS = {
  "old-quarter": { name: "Old Quarter", radius: 700 },
  lake: { name: "Hoàn Kiếm Lake", radius: 450 },
  "french-quarter": { name: "French Quarter", radius: 600 },
  "temple-of-literature": { name: "Temple of Literature", radius: 500 },
  mausoleum: { name: "Ba Đình", radius: 700 },
  "west-lake": { name: "West Lake", radius: 1200 },
};

/** @param {{ name: string, lines: number[][][] }[]} districts  from sources/osm-districts.mjs */
export function areaLocator(districts = [], landmarks = LANDMARKS) {
  return function locate(location) {
    const district = districts.find((d) => insideLines(location, d.lines))?.name ?? null;
    let best = null;
    for (const landmark of landmarks) {
      const area = AREAS[landmark.id];
      if (!area) continue;
      const distance = metres(location, landmark);
      if (distance <= area.radius && (!best || distance < best.distance)) best = { name: area.name, distance };
    }
    return { district, area: best?.name ?? district };
  };
}
