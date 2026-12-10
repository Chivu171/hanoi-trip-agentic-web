import { el } from "./dom.js";
import { photoFigure } from "./photos.js";

const TILTS = [-2.2, 1.6, -1, 2.4, -1.8, 1];

/**
 * A row of postcards. cards: [{id, photo, title, subtitle}]: the title in script, the
 * subtitle in small capitals under it. Tapping a card calls onOpen(id).
 */
export function renderPostcards(container, cards, { onOpen, label = (card) => card.subtitle }) {
  const items = cards.filter((card) => card.photo).map((card, i) =>
    el("li", { class: "postcard", style: `--tilt:${TILTS[i % TILTS.length]}deg` },
      el("button", { type: "button", class: "postcard-hit", "aria-label": label(card), onclick: () => onOpen(card.id) },
        photoFigure(card.photo, { alt: "" }),
        el("span", { class: "postcard-title" }, card.title),
        el("span", { class: "postcard-subtitle" }, card.subtitle))));
  container.replaceChildren(...items);
  container.hidden = items.length === 0;
}
