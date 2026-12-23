// The reads the Hanoi Trip Directory shares with other agent sites, through its action bridge.
// When a member's assistant calls the directory, the bridge loads this module in a hidden frame
// on the hub's origin. It reads members.json itself: there is no page there.
import { DirectoryActions } from "../js/agent/directory-actions.js";

/**
 * Every site on the web. The member list is public (the hub page shows it), and the bridge
 * checks the page the visitor is on, which may be any member's page (linking.md "Site tools").
 */
export const EVERY_SITE = ["*"];

const MEMBERS = new URL("../members.json", import.meta.url).href;

/** The bridge calls this export. `file` and `options` are for tests, which have no server. */
export async function registerActions(actions, file, options = {}) {
  if (!file) {
    const response = await fetch(MEMBERS);
    if (!response.ok) throw new Error(`The directory's members.json answered ${response.status}.`);
    file = await response.json();
  }
  const shared = { availability: "bridge", callerOrigins: EVERY_SITE };
  actions.register(DirectoryActions.list(file.members, options, shared));
  actions.register(DirectoryActions.find(file.members, shared));
}
