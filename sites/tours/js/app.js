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
import { NearMe } from "./shared/ui/near-me.js";
import { MAP_STYLE } from "./shared/ui/map-style.js";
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
import { openFromLink } from "./shared/ui/deep-link.js";
import { PlaceDetail } from "./ui/place-detail.js";
import { TourDetail } from "./ui/tour-detail.js";
import { describeTourRequest } from "./ui/tour-request-text.js";
import { PhotoSet, photoCredit } from "./shared/ui/photos.js";
import { renderPostcards } from "./shared/ui/postcards.js";
import { HeroSlideshow } from "./shared/ui/hero-slideshow.js";
import { el } from "./shared/ui/dom.js";
import { WeatherService } from "./shared/core/weather.js";
import { AirQualityService } from "./shared/core/air-quality.js";
import { FootstepsPage } from "./agent/footsteps-page.js";
import { watchPlan } from "./shared/ui/risk-banner.js";
import { tourItems } from "./living/tour-items.js";

/**
 * The running site, for site-actions.js and site.js (the assistant) and for debugging in the
 * console. `page` is the one page object the assistant works through, `ready` resolves once
 * it exists.
 */
/** The runtime's hidden-frame client for partners' shared reads (the directory's holidays); null without a runtime. */
const bridgeClient = () => import("../runtime/action-transport.js").then((m) => m.ActionBridgeClient, () => null);

export const App = { places: null, tours: null, ledger: null, page: null, ready: null };
let started;
App.ready = new Promise((resolve, reject) => { started = { resolve, reject }; });
App.ready.catch(() => {}); // a page that fails to start says so itself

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
    started.reject(error);
    return;
  }
  // Photos are a bonus: without them the page shows patterns instead.
  const photos = new PhotoSet(await loadDataset("data/photos.json").then((d) => d.items, () => []));

  // Data and rules
  const places = new Repository(placeData.items);
  const tours = new Repository(tourData.items);
  const ledger = new RequestLedger({ storage: new BrowserStorage("hanoi-footsteps"), prefix: "HF" });
  const seats = new SeatInventory(() => ledger.holding().map((r) => r.item));
  const placeService = new PlaceService({ places, tours });
  const tourService = new TourService({ tours, places, seats, ledger });
  new HostSimulator(ledger).start();
  Object.assign(App, { places: placeService, tours: tourService, ledger });
  // The assistant works through the same services and requests as the page.
  App.page = new FootstepsPage({ places: placeService, tours: tourService, weather: new WeatherService(), air: new AirQualityService() });
  started.resolve(App.page);

  // Filters, details and modes
  let me = null; // the visitor's point once they press Near me
  const params = new URLSearchParams(location.search);
  const placeFilters = new PlaceFilters({ panel: byId("place-filters"), categoryGroup: byId("place-categories"), openOn: byId("open-on"), freeOnly: byId("free-only") }, placeService.categories());
  const tourFilters = new TourFilters({ panel: byId("tour-filters"), form: byId("tour-form"), categoryGroup: byId("tour-categories") },
    [...new Set(tours.all().map((t) => t.category))], params);
  const drawer = new Drawer(doc);
  const router = new DetailRouter();
  router.attach({
    place: new PlaceDetail({ drawer, service: placeService, router, photos }),
    tour: new TourDetail({ drawer, service: tourService, router, announcer, defaultRange: () => tourFilters.value(), photos }),
  });
  const modes = {
    places: new PlacesMode({ service: placeService, filters: placeFilters, detail: router, photos, origin: () => me }),
    tours: new ToursMode({ service: tourService, filters: tourFilters, detail: router, photos }),
  };

  // Browse area: one list and one map, showing the current mode.
  const tabs = new ModeTabs(byId("mode-tabs"), [byId("place-filters"), byId("tour-filters")], params.has("date") ? "tours" : "places");
  const current = () => modes[tabs.mode];
  const map = new MapView(globalThis.maplibregl, byId("map"), { ...MAP_STYLE, center: Geo.LAKE, zoom: 14 });
  const results = new ResultsView(byId("results"), { renderItem: (item) => current().renderItem(item), emptyText: "Nothing matches. Try other dates or fewer filters." });
  const browse = new BrowseController({
    results, map, counter: byId("result-count"),
    search: () => current().search(),
    toPin: (item) => current().toPin(item),
    open: (id) => current().open(id),
    describeCount: (n) => current().countText(n),
  });
  const refresh = () => browse.update();
  // "Near me": a dot on the map, places nearest you first, walks from you.
  new NearMe(byId("near-me"), { note: byId("near-note"), onChange: (point) => { me = point; map.showMe(point); refresh(); } });
  tabs.onChange(refresh);
  placeFilters.onChange(refresh);
  // The tour search sits in the hero: using it shows tours.
  tourFilters.onChange(() => (tabs.mode === "tours" ? refresh() : tabs.select("tours")));
  byId("tour-form").addEventListener("submit", () => byId("browse").scrollIntoView({ behavior: "smooth" }));
  ledger.onChange(() => { if (tabs.mode === "tours") refresh(); });

  new RequestList(byId("my-requests"), ledger, {
    describe: describeTourRequest,
    cancel: (record) => tourService.cancel(record.code, record.contact.lastName),
    emptyText: "No tour requests yet. Pick a tour and request seats: it shows up here.",
    onChange: (records) => { byId("request-count").textContent = records.length ? String(records.length) : ""; },
  }).start();

  // Photos: hero, postcards and their credits.
  const heroPhotos = ["hoan-kiem-lake", "temple-of-literature", "train-street", "tran-quoc-pagoda", "long-bien-bridge", "imperial-citadel"].map((id) => photos.get(id)).filter(Boolean);
  new HeroSlideshow(byId("hero-stage"), heroPhotos, { credit: byId("hero-credit") });
  renderPostcards(byId("postcard-list"), places.all().map((place) => ({ id: place.id, photo: photos.get(place.id), title: place.nameVi, subtitle: place.name })),
    { onOpen: (id) => router.openPlace(id), label: (card) => `About ${card.subtitle}` });
  byId("photo-credits").replaceChildren(...photos.all().map((photo) => el("li", {}, `${places.byId(photo.id)?.name ?? photo.id}: `, photoCredit(photo))));

  byId("source-note").replaceChildren(sourceNote(placeData.source, "Places"), " ", sourceNote(tourData.source, "Tours"));
  refresh();
  // A partner's trip board links here with ?open=<tour or sight>&date=: its own panel (a tour's
  // with its request form).
  openFromLink(params, {
    resolve: (name) => { const tour = App.page.resolveTour(name); return tour.ok ? tour : App.page.resolvePlace(name); },
    open: (found) => (found.tour ? router.openTour(found.tour.id, tourFilters.value()) : router.openPlace(found.place.id)),
  });

  // The living itinerary: a calm banner when a tour request is at risk; it changes nothing.
  watchPlan(doc, { items: () => tourItems(ledger, tours), subscribe: (check) => ledger.onChange(check), Client: await bridgeClient() });
}

// Node tests import this module for App; only a browser starts the page.
if (typeof document !== "undefined") {
  start(document).catch((error) => {
    started.reject(error);
    document.documentElement.classList.add("app-failed");
    console.error("The page couldn't start:", error);
  });
}
