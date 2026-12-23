import { el } from "./dom.js";

/**
 * A list of result cards. It doesn't know what an item is: `renderItem(item)` builds
 * each card. Tells listeners which item the pointer or focus is on, so the map can follow.
 */
export class ResultsView {
  constructor(list, { renderItem, emptyText }) {
    this.list = list;
    this.renderItem = renderItem;
    this.emptyText = emptyText;
    this.hoverListeners = new Set();
    const report = (event) => {
      const item = event.target.closest("[data-id]");
      if (item) for (const listener of this.hoverListeners) listener(item.dataset.id);
    };
    list.addEventListener("pointerover", report);
    list.addEventListener("focusin", report);
  }

  render(items) {
    if (!items.length) {
      this.list.replaceChildren(el("li", { class: "empty" }, this.emptyText));
      return;
    }
    this.list.replaceChildren(...items.map((item, i) => this.row(item, i)));
  }

  /** Add items after the ones shown, without redrawing those. */
  append(items) {
    this.list.append(...items.map((item, i) => this.row(item, i)));
  }

  row(item, i) {
    return el("li", {
      class: "result-item", dataset: { id: item.id }, style: `animation-delay:${Math.min(i, 10) * 40}ms`,
    }, this.renderItem(item));
  }

  highlight(id, { scroll = false } = {}) {
    for (const item of this.list.querySelectorAll("[data-id]")) {
      const active = item.dataset.id === id;
      item.classList.toggle("active", active);
      if (active && scroll) item.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  onHover(listener) {
    this.hoverListeners.add(listener);
  }
}
