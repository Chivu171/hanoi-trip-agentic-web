// Registers Hanoi Footsteps' operations with the agent runtime. agent-manifest.json loads this
// module through "actions.module"; only the names in "actions.agentTools" become model
// tools, called website_<name>.
//
// Each action wraps the running page's FootstepsPage (App.page), which wraps the same
// PlaceService and TourService the page's own place list, tour search, request form and
// "My requests" use: the rules stay there. js/app.js is imported by the same URL index.html
// loads it from, so there is one page state.
import { App } from "./js/app.js";
import { FootstepsActions } from "./js/agent/footsteps-actions.js";
import { footstepsBoard } from "./js/agent/footsteps-board.js";
import { PartnerLedger } from "./js/shared/core/partner-ledger.js";

/**
 * Register the actions once the page has its data: five reads other sites may also use
 * (bridge/bridge-actions.js: sights, one sight, tours, one tour, the weather), this
 * browser's tour requests, and sending or cancelling a request, which the browser asks the
 * visitor first.
 *
 * @param actions  the runtime's registry, with register(definition)
 */
export async function registerActions(actions) {
  const page = await App.ready;
  actions.register(FootstepsActions.searchPlaces(page));
  actions.register(FootstepsActions.place(page));
  actions.register(FootstepsActions.searchTours(page));
  actions.register(FootstepsActions.tour(page));
  actions.register(FootstepsActions.weather(page));
  actions.register(FootstepsActions.myRequests(page));
  const refs = { request: actions.register(FootstepsActions.request(page)) };
  actions.register(FootstepsActions.cancel(page));
  actions.register(footstepsBoard(page, refs, PartnerLedger.page));
}
