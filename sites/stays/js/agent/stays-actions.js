import { AMENITIES } from "../domain/amenities.js";

/**
 * The assistant's actions on Hanoi Stays, as runtime action definitions. site-actions.js
 * registers all six for the page; bridge/bridge-actions.js registers the three reads for
 * other agent sites, with the same names and input, so the network's instructions fit both.
 * Each one only wraps StaysPage: the rules stay in StayService.
 */
const DATE = { type: "string", maxLength: 30, description: "The visitor's words, unchanged (\"Jan 8\", \"thứ 6\", \"15/1\", \"tomorrow\") or YYYY-MM-DD. 1/8 is 1 August. The site works out the year: never ask for it." };
const DATES = {
  checkIn: { ...DATE, description: `Check-in day. ${DATE.description}` },
  checkOut: { ...DATE, description: "Check-out day, if given. Or nights." },
  nights: { type: "integer", minimum: 1, description: "Nights, if given instead of a check-out day. Neither: 1 night." },
  guests: { type: "integer", minimum: 1, maximum: 30, description: "Everyone staying, children too. Default 2." },
};
const HOMESTAY = { type: "string", minLength: 1, maxLength: 60, description: "Its name (\"Lantern Lane House\") or id from a result." };
const ROOM = { type: "string", maxLength: 40, description: "The room's name (\"Family Attic\") or id. Leave out if the visitor did not choose one." };

export const StaysActions = {
  /** @param {import("./stays-page.js").StaysPage} page */
  search(page, extra = {}) {
    return {
      name: "search_stays",
      description: "Find homestays in Hà Nội with a room free for the dates and guests, with the cheapest free room's total for the whole stay, the walk to Hoàn Kiếm Lake (or from near) and amenities. Changes nothing. Call it before naming any homestay or price.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          ...DATES,
          checkIn: { ...DATES.checkIn, description: `${DATES.checkIn.description} None given: tonight, 1 night.` },
          near: { type: "string", maxLength: 80, description: "Nearest first from here: a sight, a street, a place to eat with its street, or lat,lng." },
          area: { type: "string", enum: page.areas(), description: "Only when the visitor names an area." },
          amenities: { type: "array", items: { type: "string", enum: Object.keys(AMENITIES).filter((id) => page.amenities().includes(id)) }, maxItems: 4, description: "Must-haves the visitor asked for." },
          maxNightly: { type: "integer", minimum: 0, description: "Most per weeknight, in đồng (800000 for 800k)." },
          sort: { type: "string", enum: ["recommended", "price", "lake"], description: "price: cheapest first; lake: nearest Hoàn Kiếm Lake first." },
        },
      },
      execute: (args) => page.searchStays(args),
      ...extra,
    };
  },

  homestay(page, extra = {}) {
    return {
      name: "get_homestay",
      description: "Read one homestay in full: rooms with beds and rates, amenities, check-in and check-out times, cancelling terms, host languages, a map link. With dates, each room says if it is free and its total. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, required: ["homestay"], properties: { homestay: HOMESTAY, ...DATES } },
      execute: (args) => page.homestay(args),
      ...extra,
    };
  },

  quote(page, extra = {}) {
    return {
      name: "quote_stay",
      description: "Price one room for a stay, night by night (Friday and Saturday nights cost more), with the free-cancellation deadline. Changes nothing. With no room, it picks the only free one or lists the free rooms to choose from.",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, required: ["homestay", "checkIn"], properties: { homestay: HOMESTAY, room: ROOM, ...DATES } },
      execute: (args) => page.quoteStay(args),
      ...extra,
    };
  },

  myRequests(page) {
    return {
      name: "get_my_requests",
      description: "Read the booking requests made in this browser, newest first: homestay, room, dates, total, status (pending, confirmed, declined, cancelled) and the free-cancellation deadline. Changes nothing. Call it for \"my booking\" or before cancelling.",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      execute: () => page.myRequests(),
    };
  },

  request(page) {
    return {
      name: "request_booking",
      description: "Send a booking request for one room to the host. The browser shows the stay and price and the visitor types their own name and email there, so never ask for them. Nothing is paid now. Returns the request, or ok false with the reason. Its code is private: never ask for it or make one up.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["homestay", "checkIn", "guests"],
        properties: {
          homestay: HOMESTAY, room: ROOM, ...DATES,
          note: { type: "string", maxLength: 200, description: "Arrival time or a wish for the host, only if the visitor gave one. No names or contact details." },
        },
      },
      // The request's code goes back as private context: the chat shows it to the visitor
      // ("Private to you"), the model never reads it, and no partner site gets it.
      slyData: { writes: ["stay_code"] },
      execute: (args) => page.requestBooking(args),
    };
  },

  cancel(page) {
    return {
      name: "cancel_booking",
      description: "Cancel one of this browser's pending or confirmed booking requests. The browser asks the visitor first. Name it by its homestay, with its room and check-in day if the visitor gave them.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["booking"],
        properties: {
          booking: { type: "string", minLength: 1, maxLength: 60, description: "The homestay's name, or the request's code if the visitor gave it." },
          room: { type: "string", maxLength: 40, description: "Its room, if the visitor named one." },
          checkIn: { ...DATE, description: "Its check-in day, if the visitor gave one." },
        },
      },
      execute: (args) => page.cancelBooking(args),
    };
  },
};
