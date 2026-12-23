/**
 * The assistant's actions on Hanoi Footsteps, as runtime action definitions. site-actions.js
 * registers all eight for the page; bridge/bridge-actions.js registers the five public reads
 * for other agent sites, with the same names and input, so the network's instructions fit
 * both. Each one only wraps FootstepsPage: the rules stay in PlaceService and TourService.
 */
const DATE = { type: "string", maxLength: 30, description: "The visitor's words, unchanged (\"thứ 6\", \"25/12\", \"tomorrow\", \"Sunday\") or YYYY-MM-DD. 1/8 is 1 August. The site works out the year: never ask for it." };
const PLACE = { type: "string", minLength: 1, maxLength: 60, description: "The sight's name as the visitor said it, English or Vietnamese (\"Văn Miếu\", \"Ho Chi Minh Mausoleum\")." };
const TOUR = { type: "string", minLength: 1, maxLength: 60, description: "The tour's name as the visitor said it (\"street food tour\", \"The 36 Streets on Foot\")." };
const PEOPLE = { type: "integer", minimum: 1, maximum: 30, description: "Everyone going, children too." };

export const FootstepsActions = {
  /** @param {import("./footsteps-page.js").FootstepsPage} page */
  searchPlaces(page, extra = {}) {
    return {
      name: "search_places",
      description: "Find sights in Hà Nội with their opening hours on a day (\"Closed that day\" when shut), ticket, and the walk from a place. Changes nothing. Call it before naming any sight, hours or ticket.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          date: { ...DATE, description: `The day to visit. Default today. ${DATE.description}` },
          near: { type: "string", maxLength: 80, description: "Where to measure walks from, if said: a sight, a homestay, a street, a place to eat with its street, an area or lat,lng." },
          category: { type: "string", enum: page.placeCategories(), description: "Only when the visitor asks for that kind of place." },
          freeOnly: { type: "boolean", description: "Only free sights." },
          indoorOnly: { type: "boolean", description: "Only sights under a roof (rain)." },
          openNow: { type: "boolean", description: "Only sights open right now (today only)." },
        },
      },
      execute: (args) => page.searchPlaces(args),
      ...extra,
    };
  },

  place(page, extra = {}) {
    return {
      name: "get_place",
      description: "Read one sight in full: summary, address and street, hours on a day and for the week, ticket and student prices, time to allow, tips, tours that visit it. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, required: ["place"], properties: { place: PLACE, date: { ...DATE, description: `The day to visit, if given. ${DATE.description}` } } },
      execute: (args) => page.place(args),
      ...extra,
    };
  },

  searchTours(page, extra = {}) {
    return {
      name: "search_tours",
      description: "List the small-group tours running from a day, with seats left on each departure (full ones too) and the total for the group. Changes nothing. Call it before naming any tour, seat or price.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          date: { ...DATE, description: `First day, or a span ("this week", "cuối tuần"). Default today, for a week. ${DATE.description}` },
          until: { ...DATE, description: "Last day, if the visitor gave a range." },
          people: { ...PEOPLE, description: "How many are going. Default 1." },
          category: { type: "string", enum: page.tourCategories(), description: "Only when the visitor asks for that kind of tour." },
        },
      },
      execute: (args) => page.searchTours(args),
      ...extra,
    };
  },

  tour(page, extra = {}) {
    return {
      name: "get_tour",
      description: "Read one tour: what it includes, meeting point, days it runs, diets, operator. With a date and people: whether it runs then, seats left and the total price. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["tour"],
        properties: {
          tour: TOUR,
          date: { ...DATE, description: `The day, if given. ${DATE.description}` },
          people: PEOPLE,
          diet: { type: "string", enum: page.diets(), description: "Only if the visitor named one." },
        },
      },
      execute: (args) => page.tour(args),
      ...extra,
    };
  },

  weather(page, extra = {}) {
    return {
      name: "get_weather",
      description: "Forecast for Hà Nội by day: sky, temperatures, chance of rain, sunrise and sunset, and air quality (US AQI with advice, next 7 days). Weather reaches 16 days ahead. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          date: { ...DATE, description: `The day, or a span ("this weekend", "cuối tuần"). Default today. ${DATE.description}` },
          until: { ...DATE, description: "Last day, for a few days." },
        },
      },
      execute: (args) => page.weatherOn(args),
      ...extra,
    };
  },

  myRequests(page) {
    return {
      name: "get_my_tour_requests",
      description: "Read the tour requests made in this browser, newest first: tour, date, people, total, status (pending, confirmed, declined, cancelled). Changes nothing. Call it for \"my tours\" or before cancelling.",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      execute: () => page.myRequests(),
    };
  },

  request(page) {
    return {
      name: "request_tour_booking",
      description: "Only when the visitor asks to book: send a request for seats on one tour departure to its operator. The browser shows the tour and price and the visitor types their own name and email there, so never ask for them. Nothing is paid now. Returns the request, or ok false with the reason. Its code is private: never ask for it or make one up.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["tour", "date", "people"],
        properties: {
          tour: TOUR,
          date: DATE,
          people: PEOPLE,
          diet: { type: "string", enum: page.diets(), description: "Only if the visitor named one." },
          note: { type: "string", maxLength: 200, description: "A wish for the operator, only if the visitor gave one. No names or contact details." },
        },
      },
      // The request's code goes back as private context: the chat shows it to the visitor
      // ("Private to you"), the model never reads it, and no partner site gets it.
      slyData: { writes: ["tour_code"] },
      execute: (args) => page.requestTour(args),
    };
  },

  cancel(page) {
    return {
      name: "cancel_tour_booking",
      description: "Only when the visitor asks to cancel: cancel one of this browser's pending or confirmed tour requests. The browser asks the visitor first. Name it by its tour, with its date if the visitor gave one.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["booking"],
        properties: {
          booking: { type: "string", minLength: 1, maxLength: 60, description: "The tour's name, or the request's code if the visitor gave it." },
          date: { ...DATE, description: "Its date, if the visitor gave one." },
        },
      },
      execute: (args) => page.cancelTour(args),
    };
  },
};
