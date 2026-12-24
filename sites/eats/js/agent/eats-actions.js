import { NEAR_CHOICES } from "./eats-page.js";
import { MEAL_NAMES } from "../domain/food-day.js";

/**
 * The assistant's actions on Hanoi Eats, as runtime action definitions. site-actions.js
 * registers all five for the page; bridge/bridge-actions.js registers the two reads for
 * other agent sites, with the same names and input, so the network's instructions fit both.
 * Each one only wraps EatsPage: the rules stay in EatsService.
 */
const DATE = { type: "string", maxLength: 30, description: "The visitor's words as said (\"thứ 6\", \"24/12\", \"tomorrow\") or YYYY-MM-DD; 1/8 = 1 August; never guess a year." };
const TIME = { type: "string", maxLength: 5, description: "HH:MM, Hà Nội time." };
const PLACE = { type: "string", minLength: 1, maxLength: 80, description: "Its id from a result, or its name and street, e.g. \"Phở 24, Trần Kim Xuyến\"." };

const NEAR_PLACE = { type: "string", maxLength: 80, description: "Instead of near: a place to eat (name and street, or id), sight (\"Văn Miếu\"), homestay, street (\"Hàng Bè\"), district or \"lat,lng\"." };
const NEAR = { type: "string", enum: NEAR_CHOICES, description: "A landmark to measure from (lake: Hoàn Kiếm, the default); me only with Near me on." };

export const EatsActions = {
  /** @param {import("./eats-page.js").EatsPage} page  @param {string[]} cuisines */
  search(page, cuisines, extra = {}) {
    return {
      name: "search_eateries",
      description: "Find real places to eat or drink in Hà Nội, nearest first, at most 8, each with its id, food, where, walk, and whether open at the time asked: \"open\", \"closed\" or \"hours unknown\" (never call it open). Changes nothing. \"Open at a time\": date, time and openOnly true.",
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
          openOnly: { type: "boolean", description: "true: only places known to be open then (now, if no date or time). Ignored with query." },
          vegetarian: { type: "boolean", description: "true keeps only vegetarian or veggie-friendly places." },
          noOutdoor: { type: "boolean", description: "true leaves out street stalls and outdoor-only seating (rain, bad air)." },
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
      description: "Read one place in full: address, point, every day's hours (or not listed), price, phone, website, the guide's words, a Google Maps link, sources. Changes nothing.",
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
      description: "Save a place to the visitor's plan for a day, optional time; saving it again that day changes the time. The browser asks the visitor first. Kept in this browser only: nothing is sent, no table booked.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["place", "date"],
        properties: { place: PLACE, date: DATE, time: TIME, replaces: { type: "string", maxLength: 80, description: "A place saved that day to swap out in the same step." } },
      },
      execute: (args) => page.savePlace(args),
    };
  },

  remove(page) {
    return {
      name: "remove_from_plan",
      description: "Remove a place from the visitor's plan for one day. The browser asks the visitor first. Name the place and the day it is saved for.",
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
      description: "Save several places for one day, each with its time, after one confirmation in the browser: the visitor's picks from plan_food_day. All or none. Kept in this browser only; nothing booked.",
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
      description: "The plan as a calendar file (.ics) the browser downloads, for Google, Apple or Outlook Calendar. Changes nothing. date: one day only.",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, properties: { date: DATE } },
      execute: (args) => page.exportPlan(args),
    };
  },
};
