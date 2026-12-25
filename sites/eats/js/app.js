// Composition root: builds every piece of Hanoi Eats and connects them. No business rules
// here; each piece lives in its own module (domain/, services/, ui/, shared/).
import { loadDataset } from "./shared/core/dataset.js";
import { Repository } from "./shared/core/repository.js";
import { BrowserStorage } from "./shared/core/storage.js";
import { linkSites } from "./shared/core/sites.js";
import { plural, el } from "./shared/ui/dom.js";
import { Announcer } from "./shared/ui/announcer.js";
import { Drawer } from "./shared/ui/drawer.js";
import { MapView } from "./shared/ui/map-view.js";
import { MAP_STYLE } from "./shared/ui/map-style.js";
import { ResultsView } from "./shared/ui/results-view.js";
import { BrowseController } from "./shared/ui/browse-controller.js";
import { sourceNote } from "./shared/ui/source-note.js";
import { PhotoSet, photoCredit } from "./shared/ui/photos.js";
import { renderPostcards } from "./shared/ui/postcards.js";
import { HeroSlideshow } from "./shared/ui/hero-slideshow.js";
import { locate } from "./shared/ui/locator.js";
import { TripPlan } from "./domain/trip-plan.js";
import { SIGNATURE_DISHES } from "./domain/signature-dishes.js";
import { EatsService } from "./services/eats-service.js";
import { EatsPage } from "./agent/eats-page.js";
import { EatsFilters } from "./ui/eats-filters.js";
import { EatsSearchBar } from "./ui/eats-search-bar.js";
import { eateryCard } from "./ui/eatery-card.js";
import { EateryDetail } from "./ui/eatery-detail.js";
import { PlanList } from "./ui/plan-list.js";
import { openFromLink } from "./shared/ui/deep-link.js";
import { downloadText } from "./ui/download.js";
import { cuisineSlug } from "./ui/eatery-art.js";
import { watchPlan } from "./shared/ui/risk-banner.js";
import { eatsItems } from "./living/eats-items.js";

/** Places shown per page; "Show more" adds the next ones. */
const PAGE = 30;

/** The runtime's hidden-frame client for partners' shared reads (the directory's holidays); null without a runtime. */
const bridgeClient = () => import("../runtime/action-transport.js").then((m) => m.ActionBridgeClient, () => null);

/**
 * The running site, for the assistant (site-actions.js, site.js) and for the console:
 * `page` is the one page object the assistant works through, `ready` resolves once it exists.
 */
export const App = { service: null, page: null, ready: null };
let started;
App.ready = new Promise((resolve, reject) => { started = { resolve, reject }; });
App.ready.catch(() => {}); // a page that fails to start says so itself

async function start(doc) {
  const byId = (id) => doc.getElementById(id);
  linkSites(doc);
  const announcer = new Announcer(doc);

  let dataset;
  try {
    dataset = await loadDataset("data/eateries.json");
  } catch (error) {
    byId("results").replaceChildren(Object.assign(doc.createElement("li"), { className: "empty", textContent: error.message }));
    throw error;
  }
  // Dish photos are a bonus: without them the page shows coloured icons instead.
  const photos = new PhotoSet(await loadDataset("data/photos.json").then((d) => d.items, () => []));

  // Data and rules
  const eateries = new Repository(dataset.items);
  const plan = new TripPlan({ storage: new BrowserStorage("hanoi-eats") });
  plan.dropPast();
  const service = new EatsService({ eateries, plan });
  Object.assign(App, { service });

  // Page pieces. Another site can link here with ?date=&time=&near=lat,lng.
  const params = new URLSearchParams(location.search);
  const search = new EatsSearchBar({
    form: byId("search-bar"), where: byId("where"), date: byId("when-date"), time: byId("when-time"), status: [byId("where-status"), byId("where-note")],
  }, params, { locate });
  const filters = new EatsFilters({
    query: byId("name-query"), cuisine: byId("cuisine-filter"), priceGroup: byId("price-filter"),
    vegetarian: byId("veg-only"), open: byId("open-now"), sort: byId("sort"),
  }, service.cuisines());
  const defaults = () => ({ date: search.value().date, time: search.value().time });

  const drawer = new Drawer(doc);
  const detail = new EateryDetail({ drawer, service, announcer, defaults, photos });
  const map = new MapView(globalThis.maplibregl, byId("map"), { ...MAP_STYLE, center: search.value().near, zoom: 15 });
  let view = { when: "now", nearName: "" };
  const results = new ResultsView(byId("results"), {
    renderItem: (item) => eateryCard(item, { ...view, photos, saved: service.savedDays(item.id).length > 0, onOpen: (id) => detail.open(id) }),
    emptyText: "Nothing matches. Try fewer filters, another name, or another time.",
  });
  const browse = new BrowseController({
    results, map, counter: byId("result-count"), pageSize: PAGE, more: byId("more-results"),
    search: (criteria) => service.search(criteria).items.map((item, i) => ({ ...item, rank: i + 1 })),
    toPin: (item) => ({ id: item.id, lat: item.location.lat, lng: item.location.lng, label: String(item.rank), title: item.eatery.name }),
    open: (id) => detail.open(id),
    describeCount: (n) => `${n.toLocaleString("en")} ${n === 1 ? "place" : "places"}`,
  });
  let usedMe = false;
  const refresh = () => {
    const where = search.value();
    // "Near me" means the nearest places: switch to nearest first once, when it is turned on.
    if (where.me && !usedMe) filters.sort.value = "near";
    usedMe = Boolean(where.me);
    const chosen = filters.value();
    const when = EatsSearchBar.describeWhen(where.at);
    view = { when: EatsSearchBar.describeWhen(where.at, { brief: true }), nearName: where.nearName };
    byId("open-label").textContent = `Open ${view.when}`;
    byId("results-title").textContent = chosen.open ? `Open ${when}, near ${where.nearName}` : `Places to eat near ${where.nearName}`;
    map.showMe(where.me);
    byId("near-me").setAttribute("aria-pressed", String(Boolean(where.me)));
    browse.update({ ...chosen, near: where.near, at: where.at || undefined });
  };
  search.onChange(refresh);
  // The map's own "Near me" does what picking it under Where does, and shows the answer there too.
  byId("near-me").addEventListener("click", () => search.findMe());
  filters.onChange(refresh);

  new PlanList(byId("my-plan"), {
    service, plan, open: (id) => detail.open(id),
    onChange: (entries) => { byId("plan-count").textContent = entries.length ? String(entries.length) : ""; },
  }).render();
  // A saved place gets its star in the list without losing the guest's place in it.
  plan.onChange(() => {
    for (const row of byId("results").querySelectorAll("[data-id]")) {
      const item = browse.items.find((i) => i.id === row.dataset.id);
      if (item) row.replaceChildren(results.renderItem(item));
    }
  });

  // Photos: hero, dish postcards and their credits.
  // Not the phở photo: a soft drink's logo is in it, and the hero is in the video (no third-party
  // brands, docs/challenge-overview.md 4). It stays among the dish postcards.
  const heroPhotos = ["seafood", "bun-cha", "coffee", "banh-mi", "hotpot", "desserts"].map((id) => photos.get(id)).filter(Boolean);
  new HeroSlideshow(byId("hero-stage"), heroPhotos, { credit: byId("hero-credit") });
  const counts = new Map(service.cuisines().map((c) => [c.cuisine, c.count]));
  renderPostcards(byId("dish-cards"), SIGNATURE_DISHES.filter((d) => d.postcard !== false && counts.has(d.cuisine)).map((d) => ({ id: d.cuisine, photo: photos.get(cuisineSlug(d.cuisine)), title: d.vi, subtitle: `${d.en} · ${plural(counts.get(d.cuisine), "place")}` })), {
    label: (card) => `Where to eat ${card.title}`,
    onOpen: (cuisine) => { filters.chooseCuisine(cuisine); byId("browse").scrollIntoView({ behavior: "smooth" }); },
  });
  byId("search-bar").addEventListener("submit", () => byId("browse").scrollIntoView({ behavior: "smooth" }));
  byId("photo-credits").replaceChildren(...photos.all().map((photo) => el("li", {}, `${SIGNATURE_DISHES.find((d) => cuisineSlug(d.cuisine) === photo.id)?.vi ?? photo.id}: `, photoCredit(photo))));

  const total = dataset.items.length.toLocaleString("en");
  byId("hero-lead").textContent = `${total} real places to eat and drink, from OpenStreetMap and the Wikivoyage guide, with opening hours where they're known. Save the ones you like to a plan for each day.`;
  byId("source-note").replaceChildren(sourceNote(dataset.source, "Places to eat"));
  refresh();

  // The assistant works through the same service, plan and "Near me" as the page.
  App.page = new EatsPage({ service, visitor: () => search.value().me ?? null, download: downloadText });
  started.resolve(App.page);
  // A partner's trip board links here with ?open=<place>&date=&time=: that place's own drawer.
  openFromLink(params, { resolve: (name) => App.page.resolve(name), open: (found) => detail.open(found.eatery.id) });

  // The living itinerary: a calm banner when a saved place is at risk; it changes nothing.
  watchPlan(doc, { items: () => eatsItems(service), subscribe: (check) => plan.onChange(check), Client: await bridgeClient() });
}

// Node tests import this module for App; only a browser starts the page.
if (typeof document !== "undefined") {
  start(document).catch((error) => {
    document.documentElement.classList.add("app-failed");
    console.error("Hanoi Eats couldn't start:", error);
    started.reject(error);
  });
}
