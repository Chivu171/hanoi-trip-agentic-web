// Composition root: builds every piece of Hanoi Stays and connects them. No business rules
// here; each piece lives in its own module (domain/, services/, ui/, shared/).
import { loadDataset } from "./shared/core/dataset.js";
import { Repository } from "./shared/core/repository.js";
import { BrowserStorage } from "./shared/core/storage.js";
import { RequestLedger } from "./shared/core/request-ledger.js";
import { HostSimulator } from "./shared/core/host-simulator.js";
import { Geo } from "./shared/core/geo.js";
import { Money } from "./shared/core/money.js";
import { linkSites } from "./shared/core/sites.js";
import { plural } from "./shared/ui/dom.js";
import { Announcer } from "./shared/ui/announcer.js";
import { Drawer } from "./shared/ui/drawer.js";
import { MapView } from "./shared/ui/map-view.js";
import { NearMe } from "./shared/ui/near-me.js";
import { MAP_STYLE } from "./shared/ui/map-style.js";
import { ResultsView } from "./shared/ui/results-view.js";
import { BrowseController } from "./shared/ui/browse-controller.js";
import { RequestList } from "./shared/ui/request-list.js";
import { sourceNote } from "./shared/ui/source-note.js";
import { RoomAvailability } from "./domain/room-availability.js";
import { ListingFilter } from "./domain/listing-filter.js";
import { StayService } from "./services/stay-service.js";
import { StaySearchForm } from "./ui/stay-search-form.js";
import { StayFilters } from "./ui/stay-filters.js";
import { listingCard } from "./ui/listing-card.js";
import { ListingDetail } from "./ui/listing-detail.js";
import { describeStayRequest } from "./ui/stay-request-text.js";
import { StaysPage } from "./agent/stays-page.js";
import { watchPlan } from "./shared/ui/risk-banner.js";
import { openFromLink } from "./shared/ui/deep-link.js";
import { stayItems } from "./living/stay-items.js";

/**
 * The running site, for site-actions.js and site.js (the assistant) and for debugging in the
 * console. `page` is the one page object the assistant works through, `ready` resolves once
 * it exists.
 */
/** The runtime's hidden-frame client for partners' shared reads (the directory's holidays); null without a runtime. */
const bridgeClient = () => import("../runtime/action-transport.js").then((m) => m.ActionBridgeClient, () => null);

export const App = { service: null, ledger: null, page: null, ready: null };
let started;
App.ready = new Promise((resolve, reject) => { started = { resolve, reject }; });
App.ready.catch(() => {}); // a page that fails to start says so itself

async function start(doc) {
  const byId = (id) => doc.getElementById(id);
  linkSites(doc);
  const announcer = new Announcer(doc);

  let dataset;
  try {
    dataset = await loadDataset("data/homestays.json");
  } catch (error) {
    byId("results").replaceChildren(Object.assign(doc.createElement("li"), { className: "empty", textContent: error.message }));
    started.reject(error);
    return;
  }

  // Data and rules
  const listings = new Repository(dataset.items);
  const ledger = new RequestLedger({ storage: new BrowserStorage("hanoi-stays"), prefix: "HS" });
  const availability = new RoomAvailability(listings, () => ledger.holding().map((r) => r.item));
  const service = new StayService({ listings, availability, ledger });
  new HostSimulator(ledger).start();
  Object.assign(App, { service, ledger });

  // Page pieces
  const drawer = new Drawer(doc);
  const detail = new ListingDetail({ drawer, service, announcer });
  const search = new StaySearchForm(byId("search-form"), new URLSearchParams(location.search));
  const filters = new StayFilters({
    areaGroup: byId("area-filter"), amenityGroup: byId("amenity-filter"), budget: byId("budget"), sort: byId("sort"),
  }, ListingFilter.areas(listings.all()));
  const map = new MapView(globalThis.maplibregl, byId("map"), { ...MAP_STYLE, center: Geo.LAKE, zoom: 14 });
  let nights = 1;
  let me = null; // the visitor's point once they press Near me
  const openListing = (id) => detail.open(id, search.value());
  const results = new ResultsView(byId("results"), {
    renderItem: (item) => listingCard(item, { nights, onOpen: openListing, me }),
    emptyText: "No homestay has a free room for that. Try other dates, fewer guests or fewer filters.",
  });
  const browse = new BrowseController({
    results, map, counter: byId("result-count"),
    search: (criteria) => {
      const result = service.search(criteria);
      search.showErrors(result.ok ? null : result.errors);
      if (!result.ok) return [];
      nights = result.nights;
      return me ? Geo.byDistance(result.items, me) : result.items;
    },
    toPin: (item) => ({ id: item.id, lat: item.location.lat, lng: item.location.lng, label: Money.compact(item.price), title: item.listing.name }),
    open: openListing,
    describeCount: (n) => `${plural(n, "homestay")} with a free room`,
  });
  const refresh = () => browse.update({ ...search.value(), ...filters.value() });
  // "Near me": a dot on the map, homestays nearest you first, walks from you.
  new NearMe(byId("near-me"), { note: byId("near-note"), onChange: (point) => { me = point; map.showMe(point); refresh(); } });
  search.onChange(refresh);
  filters.onChange(refresh);
  ledger.onChange(refresh);

  new RequestList(byId("my-requests"), ledger, {
    describe: describeStayRequest,
    cancel: (record) => service.cancel(record.code, record.contact.lastName),
    emptyText: "No requests yet. Pick a homestay and send a booking request: it shows up here.",
    onChange: (records) => { byId("request-count").textContent = records.length ? String(records.length) : ""; },
  }).start();

  byId("source-note").replaceChildren(sourceNote(dataset.source, "Homestays"));
  refresh();

  // The assistant works through the same service and requests as the page.
  App.page = new StaysPage({ service });
  started.resolve(App.page);
  // A partner's trip board links here with ?open=<homestay>&checkIn=: its own panel and request form.
  openFromLink(new URLSearchParams(location.search), { resolve: (name) => App.page.resolveHomestay(name), open: (found) => openListing(found.listing.id) });

  // The living itinerary: a calm banner when a check-in day is at risk; it changes nothing.
  watchPlan(doc, { items: () => stayItems(ledger, listings), subscribe: (check) => ledger.onChange(check), Client: await bridgeClient() });
}

// Node tests import this module for App; only a browser starts the page.
if (typeof document !== "undefined") {
  start(document).catch((error) => {
    document.documentElement.classList.add("app-failed");
    console.error("The page couldn't start:", error);
    started.reject(error);
  });
}
