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
import { siteUrl } from "../js/shared/core/sites.js";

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
  for (const action of [EatsActions.search(page, page.cuisineNames(), shared), EatsActions.eatery(page, shared), EatsActions.foodDay(page, shared)]) {
    actions.register(savedOnlyHere(action));
  }
}

/**
 * A read shared with another site says where a place is saved to a plan: only on this site's
 * page, and no site books a table (SE14 live, 24/12: asked from Stays to save Phở Thìn, Eats
 * listed the branches and never said where saving is done). As Stays' and Footsteps' bookOn.
 */
export function savedOnlyHere(action) {
  const saveOn = `Places are saved to a food plan only on the Hanoi Eats page, ${siteUrl("eats")}: the site asking cannot save one, and no site books tables. Give the visitor this link.`;
  return { ...action, execute: async (args) => { const result = await action.execute(args); return result?.ok === false ? result : { ...result, saveOn }; } };
}
