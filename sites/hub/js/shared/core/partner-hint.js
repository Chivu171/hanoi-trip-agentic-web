// Which sister site knows a place a visitor names, by its name or the words around it.
// 23/12 (the owner's bug): on Footsteps, "15h nhà tù hoả lò sau đó 17h đi cf katinat" was
// answered without asking Hanoi Eats: the model invented a walk to Katinat and moved 17:00.
// A read that cannot find a name now says which partner to ask instead of only "not found",
// so the assistant asks that partner (after the card) rather than guessing.
import { words } from "./day-words.js";
import { STAY_PLACES, stayPlaceIn } from "./stay-places.js";
import { sightPlaceIn } from "./sight-places.js";

/** Folded words that say "a place to eat or drink" ("cf" is how Vietnamese visitors write cà phê). */
const FOOD = ["cf", "cafe", "coffee", "ca phe", "caphe", "cafe sua", "tra sua", "milk tea", "tea", "bun cha", "bun bo", "bun", "banh mi",
  "quan", "nha hang", "restaurant", "bar", "pub", "beer", "bia", "bia hoi", "an sang", "an trua", "an toi", "breakfast", "lunch", "dinner",
  "food", "eat", "eatery", "kem", "lau", "hotpot", "nuong", "bbq", "pizza", "katinat", "highlands", "phuc long", "starbucks",
  "cong caphe", "the note"];
/** Folded words that say "somewhere to stay". */
const STAY = ["homestay", "home stay", "hotel", "hostel", "khach san", "nha nghi", "room", "rooms", "phong", "guesthouse", "guest house"];
/** Folded words that say "a sight or a tour". */
// Not "chùa", "đền", "chợ": folded they are "chua", "den", "cho", everyday words ("chưa", "đến", "cho").
const SIGHT = ["tour", "tours", "museum", "bao tang", "pagoda", "temple", "di tich", "cathedral", "nha tho", "market", "sight", "sights"];

/** The partners, by site key: the tool each assistant calls them with and what they know. */
export const PARTNERS = {
  eats: { tool: "hanoi_eats", name: "Hanoi Eats", knows: "places to eat and drink (cafés, restaurants, street food)" },
  stays: { tool: "hanoi_stays", name: "Hanoi Stays", knows: "homestays and free rooms" },
  tours: { tool: "hanoi_footsteps", name: "Hanoi Footsteps", knows: "sights, tours, weather" },
};

const has = (said, list) => list.some((word) => said.includes(` ${word} `));

/** The site key ("eats", "stays", "tours") that knows what `text` names, other than `self`, or null. */
export function siteFor(text, self) {
  const raw = String(text ?? "").toLowerCase();
  const said = ` ${words(text).join(" ")} `;
  // A known name first, then the words around it. "phở" folds to "pho", which is also "phố"
  // (street): look at the accents for it.
  const guesses = [
    stayPlaceIn(text) && "stays", sightPlaceIn(text) && "tours",
    (has(said, FOOD) || /phở/.test(raw)) && "eats", has(said, STAY) && "stays", has(said, SIGHT) && "tours",
  ];
  return guesses.find((key) => key && key !== self) ?? null;
}

/**
 * The words a refusal adds when a name is not this site's: which partner to ask, and that the
 * visitor's own times stay as they said them. Without a clue, it names both partners.
 */
export function askPartnerHint(text, self) {
  const key = siteFor(text, self);
  const keep = "Keep the visitor's own times and order, and never invent a route or a walk.";
  if (key) {
    const partner = PARTNERS[key];
    return `"${String(text ?? "").trim()}" is not on this site: ${partner.name} knows ${partner.knows}. Ask ${partner.tool} about it (the visitor agrees on a card) instead of guessing. ${keep}`;
  }
  const others = Object.entries(PARTNERS).filter(([k]) => k !== self).map(([, p]) => `${p.tool} for ${p.knows}`);
  return `If it is somewhere another site knows, ask ${others.join(", or ")} instead of guessing. ${keep}`;
}

/** Every homestay name, for tests and for the sites that list them. */
export const STAY_NAMES = STAY_PLACES.map((s) => s.name);
