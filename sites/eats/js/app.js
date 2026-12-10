// Composition root: builds every piece of Hanoi Eats and connects them. No business rules
// here; each piece lives in its own module (domain/, services/, ui/, shared/).
import { loadDataset } from "./shared/core/dataset.js";
import { Repository } from "./shared/core/repository.js";
import { BrowserStorage } from "./shared/core/storage.js";
import { RequestLedger } from "./shared/core/request-ledger.js";
import { HostSimulator } from "./shared/core/host-simulator.js";
import { Money } from "./shared/core/money.js";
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
import { EatsService } from "./services/eats-service.js";
import { EatsFilters } from "./ui/eats-filters.js";
import { EatsSearchBar } from "./ui/eats-search-bar.js";
import { eateryCard } from "./ui/eatery-card.js";
import { EateryDetail } from "./ui/eatery-detail.js";
import { describeReservation } from "./ui/reservation-text.js";
import { cuisineSlug } from "./ui/eatery-art.js";
import { SIGNATURE_DISHES } from "./domain/signature-dishes.js";
import { PhotoSet, photoCredit } from "./shared/ui/photos.js";
import { renderPostcards } from "./shared/ui/postcards.js";
import { HeroSlideshow } from "./shared/ui/hero-slideshow.js";
import { el } from "./shared/ui/dom.js";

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
  // Dish photos are a bonus: without them the page shows coloured icons instead.
  const photos = new PhotoSet(await loadDataset("data/photos.json").then((d) => d.items, () => []));

  // Data and rules
  const eateries = new Repository(dataset.items);
  const ledger = new RequestLedger({ storage: new BrowserStorage("hanoi-eats"), prefix: "HE" });
  const tables = new TableAvailability(() => ledger.holding().map((r) => r.item));
  const service = new EatsService({ eateries, tables, ledger });
  new HostSimulator(ledger).start();
  Object.assign(App, { service, ledger });

  // Page pieces. Another site can link here with ?date=&time=&people=&near=lat,lng.
  const params = new URLSearchParams(location.search);
  const search = new EatsSearchBar({
    form: byId("search-bar"), where: byId("where"), date: byId("when-date"), time: byId("when-time"), people: byId("people"),
  }, params);
  const filters = new EatsFilters({
    cuisineGroup: byId("cuisine-filter"), priceGroup: byId("price-filter"),
    vegetarian: byId("veg-only"), open: byId("open-now"), reservable: byId("reservable"), sort: byId("sort"),
  }, service.cuisines());
  const defaults = () => ({ date: search.value().date, people: search.value().people });

  const drawer = new Drawer(doc);
  const detail = new EateryDetail({ drawer, service, announcer, defaults, photos });
  const map = new MapView(globalThis.L, byId("map"), { tiles: TILES, center: search.value().near, zoom: 15 });
  let view = { when: "now", nearName: "" };
  const results = new ResultsView(byId("results"), {
    renderItem: (item) => eateryCard(item, { ...view, photos, onOpen: (id) => detail.open(id) }),
    emptyText: "Nothing matches. Try fewer filters, or another time.",
  });
  const browse = new BrowseController({
    results, map, counter: byId("result-count"),
    search: (criteria) => service.search(criteria).items,
    toPin: (item) => ({ id: item.id, lat: item.location.lat, lng: item.location.lng, label: Money.compact(item.eatery.avgSpend), title: item.eatery.name }),
    open: (id) => detail.open(id),
    describeCount: (n) => plural(n, "place"),
  });
  const refresh = () => {
    const where = search.value();
    const chosen = filters.value();
    const when = EatsSearchBar.describeWhen(where.at);
    view = { when: EatsSearchBar.describeWhen(where.at, { brief: true }), nearName: where.nearName };
    byId("open-label").textContent = `Open ${view.when}`;
    byId("results-title").textContent = chosen.open ? `Open ${when}, near ${where.nearName}` : `Places to eat near ${where.nearName}`;
    browse.update({ ...chosen, near: where.near, at: where.at || undefined });
  };
  search.onChange(refresh);
  filters.onChange(refresh);

  new RequestList(byId("my-requests"), ledger, {
    describe: describeReservation,
    cancel: (record) => service.cancel(record.code, record.contact.lastName),
    emptyText: "No table requests yet. Pick a restaurant that takes reservations and request a table.",
    onChange: (records) => { byId("request-count").textContent = records.length ? String(records.length) : ""; },
  }).start();

  // Photos: hero, dish postcards and their credits.
  const heroPhotos = ["pho", "seafood", "bun-cha", "coffee", "banh-mi", "hotpot", "desserts"].map((id) => photos.get(id)).filter(Boolean);
  new HeroSlideshow(byId("hero-stage"), heroPhotos, { credit: byId("hero-credit") });
  const cuisines = new Set(service.cuisines());
  renderPostcards(byId("dish-cards"), SIGNATURE_DISHES.filter((d) => cuisines.has(d.cuisine)).map((d) => ({ id: d.cuisine, photo: photos.get(cuisineSlug(d.cuisine)), title: d.vi, subtitle: d.en })), {
    label: (card) => `Where to eat ${card.title}`,
    onOpen: (cuisine) => { filters.chooseCuisine(cuisine); byId("browse").scrollIntoView({ behavior: "smooth" }); },
  });
  byId("search-bar").addEventListener("submit", () => byId("browse").scrollIntoView({ behavior: "smooth" }));
  byId("photo-credits").replaceChildren(...photos.all().map((photo) => el("li", {}, `${SIGNATURE_DISHES.find((d) => cuisineSlug(d.cuisine) === photo.id)?.vi ?? photo.id}: `, photoCredit(photo))));

  byId("source-note").replaceChildren(sourceNote(dataset.source, "Places to eat"));
  refresh();
}

start(document);
