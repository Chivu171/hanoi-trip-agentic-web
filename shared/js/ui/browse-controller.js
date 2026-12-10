/**
 * Keeps a result list and a map in step. It asks `search(criteria)` for items, shows them
 * in the list and as pins, links hovering a card to its pin, and opens an item when its
 * pin is clicked. It knows nothing about stays, places or restaurants.
 */
export class BrowseController {
  constructor({ results, map, counter, search, toPin, open, describeCount }) {
    this.results = results;
    this.map = map;
    this.counter = counter;
    this.search = search;
    this.toPin = toPin;
    this.open = open;
    this.describeCount = describeCount;
    this.items = [];
    results.onHover((id) => map.highlight(id));
    map.onSelect((id) => {
      results.highlight(id, { scroll: true });
      open(id);
    });
  }

  update(criteria) {
    this.items = this.search(criteria);
    this.results.render(this.items);
    this.map.setPins(this.items.filter((item) => item.location).map((item) => this.toPin(item)));
    this.map.fit();
    if (this.counter) this.counter.textContent = this.describeCount(this.items.length);
    return this.items;
  }
}
