import { NEAR_CHOICES } from "./eats-page.js";
import { MEAL_NAMES } from "../domain/food-day.js";

/**
 * The assistant's actions on Hanoi Eats, as runtime action definitions. site-actions.js
 * registers all five for the page; bridge/bridge-actions.js registers the two reads for
 * other agent sites, with the same names and input, so the network's instructions fit both.
 * Each one only wraps EatsPage: the rules stay in EatsService.
 */
const DATE = { type: "string", maxLength: 30, description: "The visitor's words, unchanged (\"Jan 8\", \"thứ 6\", \"24/12\", \"tomorrow\") or YYYY-MM-DD. 1/8 is 1 August. The site works out the year." };
const TIME = { type: "string", maxLength: 5, description: "HH:MM, Hà Nội time." };
const PLACE = { type: "string", minLength: 1, maxLength: 80, description: "Its id from a result, or its name and street, e.g. \"Phở 24, Trần Kim Xuyến\"." };

const NEAR_PLACE = { type: "string", maxLength: 80, description: "Instead of near, measure from: a place to eat (name and street, or id), a sight (\"Train Street\", \"Văn Miếu\"), a homestay, a street or address (\"Hàng Bè\"), a district (\"Cầu Giấy\") or \"lat,lng\"." };
const NEAR = { type: "string", enum: NEAR_CHOICES, description: "A landmark to measure from: lake (Hoàn Kiếm Lake, default), old-quarter, french-quarter, temple-of-literature, mausoleum (Ba Đình), west-lake, or me (only if the visitor turned on Near me)." };

export const EatsActions = {
  /** @param {import("./eats-page.js").EatsPage} page  @param {string[]} cuisines */
  search(page, cuisines, extra = {}) {
    return {
      name: "search_eateries",
      description: "Find real places to eat or drink in Hà Nội, nearest first, at most 8. Each has an id, its food, where it is, the walk, and whether it is open at the time asked for: \"open\", \"closed\" or \"hours unknown\" (nobody listed its hours: never call it open). Changes nothing on the page. Call it before naming any place. For \"open at a time\", pass date and time with openOnly true.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: { type: "string", maxLength: 60, description: "Words from a place's name or street, e.g. \"bun cha\", \"Hàng Bạc\". Accents optional. Leave out to list all." },
          cuisine: { type: "string", enum: cuisines, description: "A kind of food or drink, only when the visitor asks for one." },
          nearPlace: NEAR_PLACE,
          near: NEAR,
          date: DATE,
          time: TIME,
          openOnly: { type: "boolean", description: "true keeps only places known to be open then (now, if no date or time). Ignored with query: a place asked for by name is always listed, with its open." },
          vegetarian: { type: "boolean", description: "true keeps only vegetarian or veggie-friendly places." },
          sort: { type: "string", enum: ["near", "picks"], description: "near (default) or picks: places the Wikivoyage guide writes about first." },
        },
      },
      execute: (args) => page.searchEateries(args),
      ...extra,
    };
  },

  eatery(page, extra = {}) {
    return {
      name: "get_eatery",
      description: "Read one place in full: address, every day's hours (or that they are not listed), price, phone, website, the guide's words, a Google Maps link and its sources. Changes nothing. Call it when the visitor asks about one place.",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, required: ["place"], properties: { place: PLACE } },
      execute: ({ place }) => page.eatery(place),
      ...extra,
    };
  },

  plan(page) {
    return {
      name: "get_plan",
      description: "Read today's date in Hà Nội and the visitor's plan: the places they saved for each day, with times. Changes nothing. Call it before saving or removing, and to answer \"what's in my plan\".",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      execute: () => page.plan(),
    };
  },

  save(page) {
    return {
      name: "save_to_plan",
      description: "Save a place to the visitor's plan for a day, with an optional time; saving it again for the same day changes the time. The browser shows the visitor what will be saved and asks them first. Kept only in this browser: nothing is sent to the place and no table is booked. Returns the saved entry and the plan, or ok false with the reason (a day that has passed, a wrong time).",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["place", "date"],
        properties: { place: PLACE, date: DATE, time: TIME },
      },
      execute: (args) => page.savePlace(args),
    };
  },

  remove(page) {
    return {
      name: "remove_from_plan",
      description: "Remove a place from the visitor's plan for one day. The browser asks the visitor first. Name the place and the day it is saved for. Returns the plan, or ok false if that place is not in the plan that day.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["place", "date"],
        properties: { place: PLACE, date: DATE },
      },
      execute: (args) => page.removePlace(args),
    };
  },

  foodDay(page, extra = {}) {
    return {
      name: "plan_food_day",
      description: "Plan a day of eating in one call: for each meal (breakfast 07:30, lunch 12:00, coffee 15:00, dinner 19:00, drinks 21:30), a real place of the right kind open then, a short walk from the stop before, with two other choices. Saves nothing. Call it for \"what should I eat tomorrow\" or a food day near somewhere.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          date: DATE,
          near: NEAR,
          nearPlace: NEAR_PLACE,
          meals: { type: "array", items: { type: "string", enum: MEAL_NAMES }, maxItems: 5, description: "Which meals, in order. Leave out for breakfast, lunch, coffee and dinner." },
          vegetarian: { type: "boolean", description: "true: vegetarian places for every meal but coffee." },
        },
      },
      execute: (args) => page.foodDay(args),
      ...extra,
    };
  },

  saveDay(page) {
    return {
      name: "save_day_to_plan",
      description: "Save several places for one day at once, each with its time, after one confirmation in the browser: use it for the places the visitor picked from plan_food_day. All are saved or none. Kept only in this browser; nothing is booked.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["date", "places"],
        properties: {
          date: DATE,
          places: {
            type: "array",
            minItems: 1,
            maxItems: 6,
            items: { type: "object", additionalProperties: false, required: ["place"], properties: { place: PLACE, time: TIME } },
          },
        },
      },
      execute: (args) => page.saveDay(args),
    };
  },

  exportPlan(page) {
    return {
      name: "export_plan",
      description: "Give the visitor their plan as a calendar file (.ics) that the browser downloads, to add to Google, Apple or Outlook Calendar. Changes nothing. Pass date for one day only.",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, properties: { date: DATE } },
      execute: (args) => page.exportPlan(args),
    };
  },
};
