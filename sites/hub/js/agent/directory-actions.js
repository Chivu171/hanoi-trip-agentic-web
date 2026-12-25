import { entriesOf, find, modeFor } from "../domain/members.js";

/**
 * The directory's actions, as runtime action definitions. site-actions.js registers them for
 * the hub page; bridge/bridge-actions.js shares the same two with every site, because the
 * member list is public and a visitor reaches the directory from any member's page.
 * Both only read members.json and contact no member's site: that waits for the visitor's card
 * (spec 3.2), or for the hub page's Check now button.
 */
export const DirectoryActions = {
  /**
   * @param {object[]} members  members.json's list
   * @param {object} options    {mode}; extra: shared fields
   */
  list(members, options = {}, extra = {}) {
    return {
      name: "list_members",
      description: "List every member site of the directory: its name, its tool, what it offers, and its page link. Changes nothing and contacts no member's site.",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      execute: async () => {
        const list = entriesOf(members, options.mode ?? modeFor()).map(({ status, ...entry }) => entry);
        return { ok: true, members: list, note: "Each member answers only what it offers. A member that does not answer: give its link." };
      },
      ...extra,
    };
  },

  find(members, extra = {}) {
    return {
      name: "find_member",
      description: "Which member site answers a topic, best first, with its tool and what it offers. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["topic"],
        properties: { topic: { type: "string", minLength: 1, maxLength: 120, description: "The visitor's topic in their words, e.g. \"fireworks on New Year's Eve\", \"phở\"." } },
      },
      execute: ({ topic }) => {
        const hits = find(members, topic).slice(0, 3).map(({ member }) => ({ name: member.name, tool: member.network, offers: member.offers }));
        return hits.length
          ? { ok: true, topic, members: hits }
          : { ok: true, topic, members: [], note: "No member site answers that yet. Say so, and what the members offer (website_list_members)." };
      },
      ...extra,
    };
  },
};
