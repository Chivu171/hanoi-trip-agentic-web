import { el } from "../shared/ui/dom.js";

const SLUG = (text) => text.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");

/** A picture block by category until real photos arrive. CSS draws .art-<category>. */
export function categoryArt(category, label, { large = false } = {}) {
  return el("div", { class: `cat-art art-${SLUG(category)}${large ? " large" : ""}`, "aria-hidden": "true" },
    el("span", { class: "art-label" }, label));
}
