import { el } from "../shared/ui/dom.js";

/**
 * A picture block for a listing until real photos arrive: a pattern for the listing's
 * style and its initials. CSS draws the patterns (.art-<style>).
 */
export function listingArt(listing, { large = false } = {}) {
  const initials = listing.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("");
  return el("div", { class: `listing-art art-${listing.style} ${large ? "large" : "row-art"}`, "aria-hidden": "true" },
    el("span", { class: "art-initials" }, initials));
}
