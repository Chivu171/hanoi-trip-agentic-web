import { el } from "../shared/ui/dom.js";
import { photoFigure } from "../shared/ui/photos.js";
import { signatureDish } from "../domain/signature-dishes.js";
import { cuisineIcon } from "./cuisine-icon.js";

/** "Bún chả" → "bun-cha": the id of a cuisine's icon, colour and photo. */
export const cuisineSlug = (text) => text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");

/**
 * The picture for a place to eat: a photo of its kind of food when we have one (a photo of
 * the dish, not of this place, and the large one says so), else a coloured block with an icon.
 */
export function eateryArt(eatery, { large = false, photos = null } = {}) {
  const slug = cuisineSlug(eatery.cuisine);
  const photo = photos?.get(slug);
  if (photo) {
    const dish = signatureDish(eatery.cuisine)?.vi ?? eatery.cuisine;
    return large
      ? photoFigure(photo, { alt: dish, className: "detail-photo", credit: true, eager: true, note: `${dish}: a photo of the dish, not taken at ${eatery.name}.` })
      : photoFigure(photo, { className: "row-art" });
  }
  return el("div", { class: `cat-art art-${slug} ${large ? "large" : "row-art"}`, "aria-hidden": "true" },
    cuisineIcon(slug, large ? 64 : 40),
    large ? el("span", { class: "art-label" }, eatery.cuisine) : null);
}
