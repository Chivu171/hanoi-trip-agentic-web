import { el } from "./dom.js";

/**
 * Keeps a result list and a map in step. It asks `search(criteria)` for items, shows them
 * in the list and as pins, links hovering a card to its pin, and opens an item when its
 * pin is clicked. It knows nothing about stays, places or restaurants.
 *
 * With `pageSize`, it shows that many items first and a "Show more" button (put in `more`,
 * a container after the list) adds the next page. The map only pins what the list shows.
 */
export class BrowseController {
  constructor({ results, map, counter, search, toPin, open, describeCount, pageSize = Infinity, more = null }) {
    this.results = results;
    this.map = map;
    this.counter = counter;
    this.search = search;
    this.toPin = toPin;
    this.open = open;
    this.describeCount = describeCount;
    this.pageSize = pageSize;
    this.more = more;
    this.items = [];
    this.shown = 0;
    results.onHover((id) => map.highlight(id));
    map.onSelect((id) => {
      results.highlight(id, { scroll: true });
      open(id);
    });
  }

  update(criteria) {
    this.items = this.search(criteria);
    this.shown = Math.min(this.pageSize, this.items.length);
    this.results.render(this.items.slice(0, this.shown));
    this.showPins();
    return this.items;
  }

  /** Add the next page under the ones already shown. */
  showMore() {
    const from = this.shown;
    this.shown = Math.min(this.shown + this.pageSize, this.items.length);
    this.results.append(this.items.slice(from, this.shown));
    this.showPins();
  }

  showPins() {
    const visible = this.items.slice(0, this.shown);
    this.map.setPins(visible.filter((item) => item.location).map((item) => this.toPin(item)));
    this.map.fit();
    if (this.counter) {
      const total = this.describeCount(this.items.length);
      this.counter.textContent = this.shown < this.items.length ? `${total} · showing the first ${this.shown}` : total;
    }
    if (this.more) {
      const left = this.items.length - this.shown;
      this.more.replaceChildren(left > 0
        ? el("button", { type: "button", class: "button ghost wide", onclick: () => this.showMore() }, `Show ${Math.min(left, this.pageSize)} more`)
        : "");
    }
  }
}
