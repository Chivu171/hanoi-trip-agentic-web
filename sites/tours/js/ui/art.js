import { el } from "../shared/ui/dom.js";

const SLUG = (text) => text.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");

/** A picture block by category, for anything without a photo. CSS draws .art-<category>. */
export function categoryArt(category, label, { large = false, row = false } = {}) {
  const size = large ? " large" : row ? " row-art" : "";
  return el("div", { class: `cat-art art-${SLUG(category)}${size}`, "aria-hidden": "true" },
    el("span", { class: "art-label" }, label));
}
