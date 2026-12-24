// Registers Hanoi Stays' operations with the agent runtime. agent-manifest.json loads this
// module through "actions.module"; only the names in "actions.agentTools" become model
// tools, called website_<name>.
//
// Each action wraps the running page's StaysPage (App.page), which wraps the same
// StayService the page's own search, listing panel, request form and "My requests" use: the
// rules stay there. js/app.js is imported by the same URL index.html loads it from, so there
// is one page state.
import { App } from "./js/app.js";
import { StaysActions } from "./js/agent/stays-actions.js";
import { staysBoard } from "./js/agent/stays-board.js";
import { PartnerLedger } from "./js/shared/core/partner-ledger.js";

/**
 * Register the actions once the page has its data: three reads other sites may also use
 * (bridge/bridge-actions.js: search, one homestay, a price), this browser's requests, and
 * sending or cancelling a request, which the browser asks the visitor first. Last, the trip
 * board (docs/cruse-trip-board.md): its "Request this stay" uses the ref register() returns for
 * request_booking, so it opens this page's own request dialog.
 *
 * @param actions  the runtime's registry, with register(definition)
 */
export async function registerActions(actions) {
  const page = await App.ready;
  actions.register(StaysActions.search(page));
  actions.register(StaysActions.homestay(page));
  actions.register(StaysActions.quote(page));
  actions.register(StaysActions.myRequests(page));
  const refs = { request: actions.register(StaysActions.request(page)) };
  actions.register(StaysActions.cancel(page));
  actions.register(staysBoard(page, refs, PartnerLedger.page));
}
