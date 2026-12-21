/**
 * Wikidata (CC0): names in English and Vietnamese, coordinates, official website and the
 * Wikipedia articles of the sights, by their Q ids. One request for all of them.
 */
import { fetchText, isJson } from "../lib/http.mjs";

export const name = "wikidata-sights";
export const LICENSE = "CC0-1.0";
const API = "https://www.wikidata.org/w/api.php";

export function fetcher(ids) {
  return async (options = {}) => {
    const url = `${API}?${new URLSearchParams({
      action: "wbgetentities", ids: ids.join("|"), props: "labels|claims|sitelinks",
      languages: "en|vi", sitefilter: "enwiki|viwiki", format: "json",
    })}`;
    return fetchText(url, { accept: isJson, ...options });
  };
}

const claim = (entity, property) => entity.claims?.[property]?.find((c) => c.rank !== "deprecated")?.mainsnak?.datavalue?.value;

/** raw → Map(Q id → { nameEn, nameVi, location, website, wikipedia: { en, vi } }) */
export function parse(raw) {
  const data = typeof raw === "string" ? JSON.parse(raw) : raw;
  const out = new Map();
  for (const [id, entity] of Object.entries(data.entities ?? {})) {
    if (entity.missing !== undefined) continue;
    const coords = claim(entity, "P625");
    const article = (site) => entity.sitelinks?.[site]?.title ?? null;
    out.set(id, {
      id,
      nameEn: entity.labels?.en?.value ?? null,
      nameVi: entity.labels?.vi?.value ?? null,
      location: coords ? { lat: round(coords.latitude), lng: round(coords.longitude) } : null,
      website: claim(entity, "P856") ?? null,
      wikipedia: { en: article("enwiki"), vi: article("viwiki") },
      url: `https://www.wikidata.org/wiki/${id}`,
    });
  }
  return out;
}

const round = (n) => Math.round(n * 1e5) / 1e5;
