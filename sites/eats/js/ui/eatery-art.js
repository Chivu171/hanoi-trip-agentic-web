import { el } from "../shared/ui/dom.js";

const SLUG = (text) => text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");

/** A picture block by cuisine until real photos arrive. CSS draws .art-<cuisine>. */
export function eateryArt(eatery, { large = false } = {}) {
  return el("div", { class: `cat-art art-${SLUG(eatery.cuisine)}${large ? " large" : ""}`, "aria-hidden": "true" },
    el("span", { class: "art-label" }, eatery.cuisine));
}
