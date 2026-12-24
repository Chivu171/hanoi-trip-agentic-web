import { KINDS } from "../services/events-service.js";

/**
 * The assistant's actions on Hanoi Events, as runtime action definitions. site-actions.js
 * registers both for the page; bridge/bridge-actions.js shares the same two with every site,
 * because every record is public page data and a visitor reaches Events through the directory
 * from any member's page. Both only read: they wrap EventsService, where the rules are.
 */
const DAY = { type: "string", maxLength: 40, description: "The visitor's words (\"this weekend\", \"tháng 1\", \"31/12\", \"Tết\", \"giao thừa\", \"thứ 7\") or YYYY-MM-DD." };

export const EventsActions = {
  find(service, extra = {}) {
    return {
      name: "find_events",
      description: "Events, festivals, holidays and weekly street life in Hà Nội in a date range (24 Dec 2026 – 21 Feb 2027), nearest first when near is given, each with its time (or not announced), place, status and source. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          from: { ...DAY, description: `First day. ${DAY.description} Alone, a span word ("this weekend") or one day.` },
          to: { ...DAY, description: "Last day, if a range. Leave out for one day or a span word." },
          near: { type: "string", maxLength: 80, description: "Measure from a homestay, a sight, a street or \"lat,lng\"." },
          area: { type: "string", maxLength: 40, description: "A district, e.g. \"Hoàn Kiếm\"." },
          kind: { type: "string", enum: KINDS, description: "Only one kind of record." },
          query: { type: "string", maxLength: 60, description: "Words such as \"fireworks\", \"cathedral\"." },
        },
      },
      execute: (args) => service.findEvents(args),
      ...extra,
    };
  },

  day(service, extra = {}) {
    return {
      name: "day_info",
      description: "What one date holds in Hà Nội: whether it is a public holiday, what closes (from the source), notes, and that day's events. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, required: ["date"], properties: { date: DAY } },
      execute: (args) => service.dayInfo(args),
      ...extra,
    };
  },
};
