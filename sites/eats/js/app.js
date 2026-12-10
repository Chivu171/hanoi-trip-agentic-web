// Composition root: builds every piece of Hanoi Eats and connects them. No business rules
// here; each piece lives in its own module (domain/, services/, ui/, shared/).
import { loadDataset } from "./shared/core/dataset.js";
import { Repository } from "./shared/core/repository.js";
import { BrowserStorage } from "./shared/core/storage.js";
import { RequestLedger } from "./shared/core/request-ledger.js";
import { HostSimulator } from "./shared/core/host-simulator.js";
import { Calendar } from "./shared/core/calendar.js";
import { Geo } from "./shared/core/geo.js";
import { linkSites } from "./shared/core/sites.js";
import { plural } from "./shared/ui/dom.js";
import { Announcer } from "./shared/ui/announcer.js";
import { Drawer } from "./shared/ui/drawer.js";
import { MapView } from "./shared/ui/map-view.js";
import { TILES } from "./shared/ui/tiles.js";
import { ResultsView } from "./shared/ui/results-view.js";
import { BrowseController } from "./shared/ui/browse-controller.js";
import { RequestList } from "./shared/ui/request-list.js";
import { sourceNote } from "./shared/ui/source-note.js";
import { TableAvailability } from "./domain/table-availability.js";
import { EateryFilter } from "./domain/eatery-filter.js";
import { EatsService } from "./services/eats-service.js";
import { EatsFilters } from "./ui/eats-filters.js";
import { eateryCard } from "./ui/eatery-card.js";
import { EateryDetail } from "./ui/eatery-detail.js";
import { describeReservation } from "./ui/reservation-text.js";

/** The running site's service, for site-actions.js (agent step) and for debugging in the console. */
export const App = { service: null, ledger: null };

async function start(doc) {
  const byId = (id) => doc.getElementById(id);
  linkSites(doc);
  const announcer = new Announcer(doc);

  let dataset;
  try {
    dataset = await loadDataset("data/eateries.json");
  } catch (error) {
    byId("results").replaceChildren(Object.assign(doc.createElement("li"), { className: "empty", textContent: error.message }));
    return;
  }

  // Data and rules
  const eateries = new Repository(dataset.items);
  const ledger = new RequestLedger({ storage: new BrowserStorage("hanoi-eats"), prefix: "HE" });
  const tables = new TableAvailability(() => ledger.holding().map((r) => r.item));
  const service = new EatsService({ eateries, tables, ledger });
  new HostSimulator(ledger).start();
  Object.assign(App, { service, ledger });

  // Page pieces. Another site can link here with ?date=&people=&near=lat,lng.
  const params = new URLSearchParams(location.search);
  const defaults = () => ({
    date: Calendar.isDate(params.get("date")) ? params.get("date") : Calendar.today(),
    people: Math.max(1, Number(params.get("people")) || 2),
  });
  const filters = new EatsFilters({
    cuisineGroup: byId("cuisine-filter"), priceGroup: byId("price-filter"),
    vegetarian: byId("veg-only"), openNow: byId("open-now"), reservable: byId("reservable"), sort: byId("sort"),
  }, service.cuisines(), params);
  if (filters.near) byId("near-banner").hidden = false;
  const nearLabel = filters.near ? "from where you'll be" : "to the lake";

  const drawer = new Drawer(doc);
  const detail = new EateryDetail({ drawer, service, announcer, defaults });
  const map = new MapView(globalThis.L, byId("map"), { tiles: TILES, center: filters.near || Geo.LAKE, zoom: 15 });
  const results = new ResultsView(byId("results"), {
    renderItem: (item) => eateryCard(item, { nearLabel, onOpen: (id) => detail.open(id) }),
    emptyText: "Nothing matches. Try fewer filters.",
  });
  const browse = new BrowseController({
    results, map, counter: byId("result-count"),
    search: (criteria) => service.search(criteria).items,
    toPin: (item) => ({ id: item.id, lat: item.location.lat, lng: item.location.lng, label: EateryFilter.priceSymbol(item.eatery.priceLevel), title: item.eatery.name }),
    open: (id) => detail.open(id),
    describeCount: (n) => plural(n, "place"),
  });
  const refresh = () => browse.update(filters.value());
  filters.onChange(refresh);

  new RequestList(byId("my-requests"), ledger, {
    describe: describeReservation,
    cancel: (record) => service.cancel(record.code, record.contact.lastName),
    emptyText: "No table requests yet. Pick a restaurant that takes reservations and request a table.",
    onChange: (records) => { byId("request-count").textContent = records.length ? String(records.length) : ""; },
  }).start();

  byId("source-note").replaceChildren(sourceNote(dataset.source, "Places to eat"));
  refresh();
}

start(document);
