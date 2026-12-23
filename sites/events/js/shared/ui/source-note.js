import { el } from "./dom.js";

/**
 * "Homestays: hand-written sample data (CC0), updated 2026-12-10" with a link when there is one.
 * A dataset built from several sources lists each: "© OpenStreetMap contributors (ODbL-1.0), …".
 */
export function sourceNote(source, what) {
  const link = (text, url) => (url ? el("a", { href: url, rel: "noopener" }, text) : text);
  if (source.attribution?.length) {
    const parts = source.attribution.flatMap((a, i) => [i ? ", " : "", link(a.text || a.name, a.url), ` (${a.license})`]);
    return el("span", {}, `${what}: `, ...parts, `, updated ${source.fetchedAt}.`);
  }
  return el("span", {}, `${what}: `, link(source.name, source.url), ` (${source.license}), updated ${source.fetchedAt}.`,
    source.sample ? el("strong", {}, " Sample data, not real businesses.") : null);
}
