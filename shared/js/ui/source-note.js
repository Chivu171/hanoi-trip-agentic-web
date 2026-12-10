import { el } from "./dom.js";

/** "Homestays: hand-written sample data (CC0), updated 2026-12-10" with a link when there is one. */
export function sourceNote(source, what) {
  const name = source.url ? el("a", { href: source.url, rel: "noopener" }, source.name) : source.name;
  return el("span", {}, `${what}: `, name, ` (${source.license}), updated ${source.fetchedAt}.`,
    source.sample ? el("strong", {}, " Sample data, not real businesses.") : null);
}
