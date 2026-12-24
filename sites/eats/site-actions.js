// Registers Hanoi Eats' operations with the agent runtime. agent-manifest.json loads this
// module through "actions.module"; only the names in "actions.agentTools" become model
// tools, called website_<name>.
//
// Each action wraps the running page's EatsPage (App.page), which wraps the same
// EatsService the page's own search, detail and plan list use: the rules stay there.
// js/app.js is imported by the same URL index.html loads it from, so there is one page state.
import { App } from "./js/app.js";
import { EatsActions } from "./js/agent/eats-actions.js";
import { eatsBoard, withFoodDayBoard } from "./js/agent/eats-board.js";
import { PartnerLedger } from "./js/shared/core/partner-ledger.js";

/**
 * Register the actions once the page has its data: three reads other sites may also use
 * (bridge/bridge-actions.js: search, one place, a food day), the plan read, the calendar
 * file, and saving to or removing from the plan, which the browser asks the visitor first.
 * Last, the trip board (docs/cruse-trip-board.md): its buttons use the refs register() returns
 * for the two save actions, so each one opens this page's own save dialog.
 *
 * @param actions  the runtime's registry, with register(definition)
 */
export async function registerActions(actions) {
  const page = await App.ready;
  actions.register(EatsActions.search(page, page.cuisineNames()));
  actions.register(EatsActions.eatery(page));
  actions.register(EatsActions.plan(page));
  const refs = {};
  refs.save = actions.register(EatsActions.save(page));
  actions.register(EatsActions.remove(page));
  // A food day comes with its board ready (eats-board.js), once the board knows the refs.
  let board = null;
  actions.register(EatsActions.foodDay(page, { execute: (args) => withFoodDayBoard(page.foodDay(args), board) }));
  refs.saveDay = actions.register(EatsActions.saveDay(page));
  actions.register(EatsActions.exportPlan(page));
  board = eatsBoard(page, refs, PartnerLedger.page);
  actions.register(board);
}
