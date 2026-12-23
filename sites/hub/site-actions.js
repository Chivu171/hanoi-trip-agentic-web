// Registers the Hanoi Trip Directory's operations with the agent runtime. agent-manifest.json
// loads this module through "actions.module"; only the names in "actions.agentTools" become
// model tools, called website_<name>. Both read the same members list the hub page shows.
import { App } from "./js/app.js";
import { DirectoryActions } from "./js/agent/directory-actions.js";

/**
 * Register the two reads once the page has the members list.
 *
 * @param actions  the runtime's registry, with register(definition)
 */
export async function registerActions(actions) {
  const { members } = await App.ready;
  actions.register(DirectoryActions.list(members));
  actions.register(DirectoryActions.find(members));
}
