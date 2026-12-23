// Registers Hanoi Events' operations with the agent runtime. agent-manifest.json loads this
// module through "actions.module"; only the names in "actions.agentTools" become model tools,
// called website_<name>. Both wrap the running page's EventsService (App.service).
import { App } from "./js/app.js";
import { EventsActions } from "./js/agent/events-actions.js";

/**
 * Register the two reads once the page has its data.
 *
 * @param actions  the runtime's registry, with register(definition)
 */
export async function registerActions(actions) {
  const service = await App.ready;
  actions.register(EventsActions.find(service));
  actions.register(EventsActions.day(service));
}
