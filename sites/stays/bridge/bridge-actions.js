// The reads Hanoi Stays shares with other agent sites, through its action bridge. When another
// site's assistant calls this site's network, the bridge loads this module in a hidden frame
// on this site's origin. There is no page there, so it builds its own StaysPage on the same
// homestays with an empty request list: a partner sees which rooms are free and what they
// cost, never a visitor's requests here, and can send none.

// The actions come first: some directories of agent sites read only a module's first few imports.
import { StaysActions } from "../js/agent/stays-actions.js";
import { Repository } from "../js/shared/core/repository.js";
import { MemoryStorage } from "../js/shared/core/storage.js";
import { RequestLedger } from "../js/shared/core/request-ledger.js";
import { RoomAvailability } from "../js/domain/room-availability.js";
import { StayService } from "../js/services/stay-service.js";
import { StaysPage } from "../js/agent/stays-page.js";
import { siteUrl } from "../js/shared/core/sites.js";

/**
 * Every site on the web. The reads return only what the public page shows (homestays, rooms,
 * rates, which nights are free), so the owner shares them with any site that calls this
 * network (docs/architecture.md). Requests and cancelling never use it.
 */
export const EVERY_SITE = ["*"];

/** This site's data, next to this folder. */
const DATA = new URL("../data/homestays.json", import.meta.url).href;

/** A StaysPage on the site's own homestays, with no visitor and no requests. */
export async function bridgePage(items) {
  if (!items) {
    const response = await fetch(DATA);
    if (!response.ok) throw new Error(`Hanoi Stays' data answered ${response.status}.`);
    items = (await response.json()).items;
  }
  const listings = new Repository(items);
  const ledger = new RequestLedger({ storage: new MemoryStorage(), prefix: "HS" });
  const availability = new RoomAvailability(listings, () => []);
  return new StaysPage({ service: new StayService({ listings, availability, ledger }), bridged: true });
}

/** The bridge calls this export. `items` is for tests, which have no server to fetch from. */
export async function registerActions(actions, items) {
  const page = await bridgePage(items);
  const shared = { availability: "bridge", callerOrigins: EVERY_SITE };
  for (const action of [StaysActions.search(page, shared), StaysActions.homestay(page, shared), StaysActions.quote(page, shared)]) {
    actions.register(bookedOnlyHere(action));
  }
}

/**
 * A read shared with another site says where the room is booked: only on this site's page
 * (FS13 live, 23/12: Footsteps passed on the rooms, then offered to send the request itself).
 */
export function bookedOnlyHere(action) {
  const bookOn = `Booking requests are sent only on the Hanoi Stays page, ${siteUrl("stays")}: the site asking cannot send one. Give the visitor this link.`;
  return { ...action, execute: async (args) => { const result = await action.execute(args); return result?.ok === false ? result : { ...result, bookOn }; } };
}
