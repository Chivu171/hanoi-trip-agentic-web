// Composition root: builds every piece of Hanoi Footsteps and connects them. No business
// rules here; each piece lives in its own module (domain/, services/, ui/, shared/).
import { loadDataset } from "./shared/core/dataset.js";
import { Repository } from "./shared/core/repository.js";
import { BrowserStorage } from "./shared/core/storage.js";
import { RequestLedger } from "./shared/core/request-ledger.js";
import { HostSimulator } from "./shared/core/host-simulator.js";
import { Geo } from "./shared/core/geo.js";
import { linkSites } from "./shared/core/sites.js";
import { Announcer } from "./shared/ui/announcer.js";
import { Drawer } from "./shared/ui/drawer.js";
import { MapView } from "./shared/ui/map-view.js";
import { TILES } from "./shared/ui/tiles.js";
import { ResultsView } from "./shared/ui/results-view.js";
import { BrowseController } from "./shared/ui/browse-controller.js";
import { RequestList } from "./shared/ui/request-list.js";
import { ModeTabs } from "./shared/ui/mode-tabs.js";
import { sourceNote } from "./shared/ui/source-note.js";
import { SeatInventory } from "./domain/seat-inventory.js";
import { PlaceService } from "./services/place-service.js";
import { TourService } from "./services/tour-service.js";
import { PlaceFilters } from "./ui/place-filters.js";
import { TourFilters } from "./ui/tour-filters.js";
import { PlacesMode } from "./ui/places-mode.js";
import { ToursMode } from "./ui/tours-mode.js";
import { DetailRouter } from "./ui/detail-router.js";
import { PlaceDetail } from "./ui/place-detail.js";
import { TourDetail } from "./ui/tour-detail.js";
import { describeTourRequest } from "./ui/tour-request-text.js";

/** The running site's services, for site-actions.js (agent step) and for debugging in the console. */
export const App = { places: null, tours: null, ledger: null };

async function start(doc) {
  const byId = (id) => doc.getElementById(id);
  linkSites(doc);
  const announcer = new Announcer(doc);

  let placeData;
  let tourData;
  try {
    [placeData, tourData] = await Promise.all([loadDataset("data/places.json"), loadDataset("data/tours.json")]);
  } catch (error) {
    byId("results").replaceChildren(Object.assign(doc.createElement("li"), { className: "empty", textContent: error.message }));
    return;
  }

  // Data and rules
  const places = new Repository(placeData.items);
  const tours = new Repository(tourData.items);
  const ledger = new RequestLedger({ storage: new BrowserStorage("hanoi-footsteps"), prefix: "HF" });
  const seats = new SeatInventory(() => ledger.holding().map((r) => r.item));
  const placeService = new PlaceService({ places, tours });
  const tourService = new TourService({ tours, places, seats, ledger });
  new HostSimulator(ledger).start();
  Object.assign(App, { places: placeService, tours: tourService, ledger });

  // Filters, details and modes
  const params = new URLSearchParams(location.search);
  const placeFilters = new PlaceFilters({ panel: byId("place-filters"), categoryGroup: byId("place-categories"), openOn: byId("open-on"), freeOnly: byId("free-only") }, placeService.categories());
  const tourFilters = new TourFilters({ panel: byId("tour-filters"), form: byId("tour-form"), categoryGroup: byId("tour-categories") },
    [...new Set(tours.all().map((t) => t.category))], params);
  const drawer = new Drawer(doc);
  const router = new DetailRouter();
  router.attach({
    place: new PlaceDetail({ drawer, service: placeService, router }),
    tour: new TourDetail({ drawer, service: tourService, router, announcer, defaultRange: () => tourFilters.value() }),
  });
  const modes = {
    places: new PlacesMode({ service: placeService, filters: placeFilters, detail: router }),
    tours: new ToursMode({ service: tourService, filters: tourFilters, detail: router }),
  };

  // Browse area: one list and one map, showing the current mode.
  const tabs = new ModeTabs(byId("mode-tabs"), [byId("place-filters"), byId("tour-filters")], params.has("date") ? "tours" : "places");
  const current = () => modes[tabs.mode];
  const map = new MapView(globalThis.L, byId("map"), { tiles: TILES, center: Geo.LAKE, zoom: 14 });
  const results = new ResultsView(byId("results"), { renderItem: (item) => current().renderItem(item), emptyText: "Nothing matches. Try other dates or fewer filters." });
  const browse = new BrowseController({
    results, map, counter: byId("result-count"),
    search: () => current().search(),
    toPin: (item) => current().toPin(item),
    open: (id) => current().open(id),
    describeCount: (n) => current().countText(n),
  });
  const refresh = () => browse.update();
  tabs.onChange(refresh);
  placeFilters.onChange(refresh);
  tourFilters.onChange(refresh);
  ledger.onChange(() => { if (tabs.mode === "tours") refresh(); });

  new RequestList(byId("my-requests"), ledger, {
    describe: describeTourRequest,
    cancel: (record) => tourService.cancel(record.code, record.contact.lastName),
    emptyText: "No tour requests yet. Pick a tour and request seats: it shows up here.",
    onChange: (records) => { byId("request-count").textContent = records.length ? String(records.length) : ""; },
  }).start();

  byId("source-note").replaceChildren(sourceNote(placeData.source, "Places"), " ", sourceNote(tourData.source, "Tours"));
  refresh();
}

start(document);
