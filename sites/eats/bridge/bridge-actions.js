// The reads Hanoi Eats shares with other agent sites, through its action bridge. When another
// site's assistant calls this site's network, the bridge loads this module in a hidden frame
// on this site's origin. There is no page there, so it builds its own EatsPage on the same
// data with an empty plan: a partner never sees what one visitor saved here.
import { Repository } from "../js/shared/core/repository.js";
import { MemoryStorage } from "../js/shared/core/storage.js";
import { TripPlan } from "../js/domain/trip-plan.js";
import { EatsService } from "../js/services/eats-service.js";
import { EatsPage } from "../js/agent/eats-page.js";
import { EatsActions } from "../js/agent/eats-actions.js";

/**
 * Every site on the web. The reads return only what the public page shows (real places from
 * OpenStreetMap and Wikivoyage, their hours and links), so the owner shares them with any
 * site that calls this network (confirmed 19/12, docs/architecture.md). Writes never use it.
 */
export const EVERY_SITE = ["*"];

/** This site's data, next to this folder. */
const DATA = new URL("../data/eateries.json", import.meta.url).href;

/** An EatsPage on the site's own data, with no visitor and an empty plan. */
export async function bridgePage(items) {
  if (!items) {
    const response = await fetch(DATA);
    if (!response.ok) throw new Error(`Hanoi Eats' data answered ${response.status}.`);
    items = (await response.json()).items;
  }
  const service = new EatsService({ eateries: new Repository(items), plan: new TripPlan({ storage: new MemoryStorage() }) });
  return new EatsPage({ service });
}

/** The bridge calls this export. `items` is for tests, which have no server to fetch from. */
export async function registerActions(actions, items) {
  const page = await bridgePage(items);
  const shared = { availability: "bridge", callerOrigins: EVERY_SITE };
  actions.register(EatsActions.search(page, page.cuisineNames(), shared));
  actions.register(EatsActions.eatery(page, shared));
  actions.register(EatsActions.foodDay(page, shared));
}
