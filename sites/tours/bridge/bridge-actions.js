// The reads Hanoi Footsteps shares with other agent sites, through its action bridge. When
// another site's assistant calls this site's network, the bridge loads this module in a hidden
// frame on this site's origin. There is no page there, so it builds its own FootstepsPage on
// the same sights and tours with an empty request list: a partner sees hours, tickets, free
// seats and the forecast, never a visitor's requests here, and can send none.

// The actions come first: some directories of agent sites read only a module's first few imports.
import { FootstepsActions } from "../js/agent/footsteps-actions.js";
import { Repository } from "../js/shared/core/repository.js";
import { MemoryStorage } from "../js/shared/core/storage.js";
import { RequestLedger } from "../js/shared/core/request-ledger.js";
import { SeatInventory } from "../js/domain/seat-inventory.js";
import { PlaceService } from "../js/services/place-service.js";
import { TourService } from "../js/services/tour-service.js";
import { FootstepsPage } from "../js/agent/footsteps-page.js";
import { siteUrl } from "../js/shared/core/sites.js";

/**
 * Every site on the web. The reads return only what the public page shows (sights, hours,
 * tickets, tours, free seats) and a public forecast, so the owner shares them with any site
 * that calls this network (docs/architecture.md). Requests and cancelling never use it.
 */
export const EVERY_SITE = ["*"];

/** This site's data, next to this folder. */
const DATA = {
  places: new URL("../data/places.json", import.meta.url).href,
  tours: new URL("../data/tours.json", import.meta.url).href,
};

async function items(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Hanoi Footsteps' data answered ${response.status}.`);
  return (await response.json()).items;
}

/** A FootstepsPage on the site's own sights and tours, with no visitor and no requests. */
export async function bridgePage(data) {
  const { places: placeItems, tours: tourItems } = data ?? { places: await items(DATA.places), tours: await items(DATA.tours) };
  const places = new Repository(placeItems);
  const tours = new Repository(tourItems);
  const ledger = new RequestLedger({ storage: new MemoryStorage(), prefix: "HF" });
  const seats = new SeatInventory(() => []);
  return new FootstepsPage({ places: new PlaceService({ places, tours }), tours: new TourService({ tours, places, seats, ledger }), bridged: true });
}

/** The bridge calls this export. `data` ({places, tours}) is for tests, which have no server to fetch from. */
export async function registerActions(actions, data) {
  const page = await bridgePage(data);
  const shared = { availability: "bridge", callerOrigins: EVERY_SITE };
  actions.register(FootstepsActions.searchPlaces(page, shared));
  actions.register(FootstepsActions.place(page, shared));
  actions.register(bookedOnlyHere(FootstepsActions.searchTours(page, shared)));
  actions.register(bookedOnlyHere(FootstepsActions.tour(page, shared)));
  actions.register(FootstepsActions.weather(page, shared));
}

/**
 * A tour read shared with another site says where the tour is requested: only on this site's
 * page (X21 live, 23/12: Stays passed on the tour, then asked "proceed with booking?").
 */
export function bookedOnlyHere(action) {
  const bookOn = `Tour requests are sent only on the Hanoi Footsteps page, ${siteUrl("tours")}: the site asking cannot send one. Give the visitor this link.`;
  return { ...action, execute: async (args) => { const result = await action.execute(args); return result?.ok === false ? result : { ...result, bookOn }; } };
}
