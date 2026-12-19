// Registers Hanoi Eats' operations with the agent runtime. agent-manifest.json loads this
// module through "actions.module"; only the names in "actions.agentTools" become model
// tools, called website_<name>.
//
// Each action wraps the running page's EatsPage (App.page), which wraps the same
// EatsService the page's own search, detail and plan list use: the rules stay there.
// js/app.js is imported by the same URL index.html loads it from, so there is one page state.
import { App } from "./js/app.js";
import { EatsActions } from "./js/agent/eats-actions.js";

/**
 * Register the actions once the page has its data: three reads other sites may also use
 * (bridge/bridge-actions.js: search, one place, a food day), the plan read, the calendar
 * file, and saving to or removing from the plan, which the browser asks the visitor first.
 *
 * @param actions  the runtime's registry, with register(definition)
 */
export async function registerActions(actions) {
  const page = await App.ready;
  actions.register(EatsActions.search(page, page.cuisineNames()));
  actions.register(EatsActions.eatery(page));
  actions.register(EatsActions.plan(page));
  actions.register(EatsActions.save(page));
  actions.register(EatsActions.remove(page));
  actions.register(EatsActions.foodDay(page));
  actions.register(EatsActions.saveDay(page));
  actions.register(EatsActions.exportPlan(page));
}
