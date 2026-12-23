// The reads Hanoi Events shares with other agent sites, through its action bridge. When the
// directory asks Hanoi Events for a visitor, the bridge loads this module in a hidden frame on
// this site's origin and builds its own EventsService on the same data.
import { EventsService } from "../js/services/events-service.js";
import { EventsActions } from "../js/agent/events-actions.js";

/**
 * Every site on the web. The records are what the public page shows, each with its source, and
 * the bridge checks the page the visitor is on, which may be any member's page (linking.md).
 */
export const EVERY_SITE = ["*"];

const DATA = new URL("../data/events.json", import.meta.url).href;

/** The bridge calls this export. `data` is for tests, which have no server to fetch from. */
export async function registerActions(actions, data) {
  if (!data) {
    const response = await fetch(DATA);
    if (!response.ok) throw new Error(`Hanoi Events' data answered ${response.status}.`);
    data = await response.json();
  }
  const service = new EventsService(data);
  const shared = { availability: "bridge", callerOrigins: EVERY_SITE };
  actions.register(EventsActions.find(service, shared));
  actions.register(EventsActions.day(service, shared));
}
