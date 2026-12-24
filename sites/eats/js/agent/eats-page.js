import { Calendar } from "../shared/core/calendar.js";
import { dayOf, words } from "../shared/core/day-words.js";
import { Geo } from "../shared/core/geo.js";
import { stayPlaceIn } from "../shared/core/stay-places.js";
import { sightPlaceIn, sightNames } from "../shared/core/sight-places.js";
import { streetPointIn } from "../shared/core/street-points.js";
import { OpeningHours } from "../shared/core/opening-hours.js";
import { siteUrl } from "../shared/core/sites.js";
import { EateryFilter } from "../domain/eatery-filter.js";
import { EateryLinks } from "../domain/eatery-links.js";
import { LANDMARKS } from "../domain/landmarks.js";
import { FoodDay, DEFAULT_MEALS } from "../domain/food-day.js";
import { PlanCalendar } from "../domain/plan-calendar.js";

/** Places a search returns to the assistant: enough to choose from, small enough to read fast. */
export const SEARCH_LIMIT = 8;

/** This many places or more holding the words asked for: the words name a kind ("bia hơi"), not one place. */
const KIND_MATCHES = 5;

/** Farther than this from Hoàn Kiếm Lake is not Hà Nội any more (as the page's Near me). */
const HANOI_RADIUS_KM = 40;

/** Words around a sight's name in a query that name no food: "lunch near the …", "ăn trưa gần …". */
// What a visitor calls themself when they say where: "gần t", "near me", "chỗ mình".
const SELF = new Set(["t", "tao", "toi", "minh", "em", "anh", "chi", "me", "i", "myself", "my location", "here", "day", "cho toi", "cho t", "cho minh", "cho tao", "vi tri toi", "vi tri t", "vi tri minh", "where i am"]);
const NOT_FOOD = new Set(["near", "gan", "quanh", "around", "by", "the", "at", "a", "for", "to", "in", "of", "place", "places", "food", "eat",
  "eating", "lunch", "dinner", "breakfast", "an", "bua", "trua", "sang", "toi", "quan", "cho", "o", "dau", "today", "tonight", "tomorrow",
  "on", "after", "this", "nearby", "good", "some", "any", "street", "local", "best", "great", "nice", "tasty", "famous", "ngon", "nhat"]);

/** A meal in a query, and the time to check opening hours at when none is given. */
const MEAL_TIMES = [[/ (breakfast|an sang|bua sang) /, "07:00"], [/ (lunch|an trua|bua trua) /, "12:00"], [/ (dinner|supper|an toi|bua toi) /, "19:00"]];

/** "near": a landmark id, or "me" for where the visitor is when they turned on "Near me". */
export const NEAR_CHOICES = [...LANDMARKS.map((l) => l.id), "me"];

/**
 * The page object the assistant works through (agentify-website: one page object, the same
 * rules as the page's own buttons). It wraps EatsService, which the page's search, detail
 * and plan list already call, and gives answers a model can read: dates both as 2026-12-24
 * and "Thu, 24 Dec 2026", Hà Nội's time, and "hours unknown" where nobody knows them.
 *
 * Refusals come back as {ok: false, reason, field, errors}, never as a throw.
 */
export class EatsPage {
  /**
   * @param {object} o
   * @param {import("../services/eats-service.js").EatsService} o.service
   * @param {() => {lat: number, lng: number} | null} [o.visitor]  where the visitor is, when "Near me" is on
   * @param {(fileName: string, text: string) => void} [o.download]  hands the visitor a file; none in the bridge
   */
  constructor({ service, visitor = () => null, download = null }) {
    this.service = service;
    this.visitor = visitor;
    this.download = download;
  }

  /** Cuisine names, as the page's filter lists them (for the search action's enum). */
  cuisineNames() {
    return this.service.cuisines().map((c) => c.cuisine);
  }

  /** Today in Hà Nội, the visitor's plan, and what the page knows about where they are. */
  getState() {
    const today = Calendar.today();
    return {
      today,
      todayText: Calendar.format(today),
      timeNow: Calendar.toTime(Calendar.nowMinutes()),
      timeZone: "Hà Nội time (UTC+7)",
      nearMe: this.visitor() ? "on: the visitor shared where they are, so near \"me\" works" : "off: near \"me\" needs the page's Near me button",
      places: this.service.eateries.all().length,
      plan: this.planEntries(),
    };
  }

  /**
   * Places to eat, nearest first (or the guide's picks first), with whether each is open at
   * the time asked for: "open", "closed" or "hours unknown".
   */
  searchEateries({ query = "", cuisine = "", near = "", nearPlace = "", date = "", time = "", openOnly = false, vegetarian = false, noOutdoor = false, sort = "near" } = {}) {
    // 23/12: another site's assistant may write the whole ask in query ("Katinat coffee 17:00
    // Wed 23 Dec near Hỏa Lò Prison", "cf katinat"). The time, day and "coffee" come out of it,
    // so the place's name is what is searched, at the visitor's own time.
    ({ query, time, date, cuisine, vegetarian } = unpackQuery(query, { time, date, cuisine, vegetarian }, this.cuisineNames()));
    date = dayOf(date);
    // "Lunch near the Temple of Literature" (X1, 22/12) was checked against the time now, 04:28:
    // a meal named without a time means that meal's usual time.
    if (!time) time = MEAL_TIMES.find(([said]) => said.test(` ${words(query).join(" ")} `))?.[1] ?? "";
    // "Coffee near Train Street" from the Footsteps assistant: a small model may put the sight
    // in query, where no place to eat is called that. The sight is where to measure from, and
    // what is left ("coffee") is the query; meal words alone ("lunch near …") ask for anything.
    const sight = !nearPlace && sightPlaceIn(query);
    if (sight) {
      const named = sightNames(sight).filter((name) => ` ${words(query).join(" ")} `.includes(` ${name} `)).sort((a, b) => b.length - a.length)[0] ?? "";
      const rest = words(query).filter((w) => !named.split(" ").includes(w) && !NOT_FOOD.has(w));
      [nearPlace, query] = [sight.name, rest.join(" ")];
    }
    // "bánh mì gần góc Hàng Bạc và Mã Mây" all in query (X13 rerun, 23/12): the words after
    // "gần" / "near" are where to measure from, when this site can place them.
    const after = !nearPlace && !sight && /^(?:(.*?\S)\s+)?(?:gần|gan|near|quanh|around)\s+(.+)$/i.exec(query.trim());
    if (after && this.locate(after[2]).ok) [query, nearPlace] = [after[1] ?? "", after[2]];
    // A query that is only a kind of food ("bánh mì", "pho") is that kind, not a name: else the
    // nearest places merely called "Bánh mì" come first, 2 km away.
    // "good bánh mì", "phở ngon nhất" too (X13 live, 24/12: "good bánh mì" found nothing).
    const food = words(query).filter((w) => !NOT_FOOD.has(w)).join(" ");
    const kind = !cuisine && this.cuisineNames().find((name) => words(name).join(" ") === food);
    if (kind) [cuisine, query] = [kind, ""];
    // cuisine "Phở" and query "phở" both (N13 live, 24/12): names "Pho" 5–7 km away came before
    // phở places by the lake. The query only repeats the kind.
    if (cuisine && food === words(cuisine).join(" ")) query = "";
    // "lunch" alone names no place to eat: it is the time of day (time and date say when).
    if (words(query).every((w) => NOT_FOOD.has(w))) query = "";
    const where = nearPlace ? this.locate(nearPlace) : this.where(near);
    if (!where.ok) return where;
    if (date && !Calendar.isDate(date)) return refuse({ date: "Write the day like 2026-12-24." });
    if (time && !Calendar.isTime(time)) return refuse({ time: "Write the time like 19:00." });
    if (time && !date) date = Calendar.today();
    const at = date ? { date, time } : null;
    // A place asked for by name is shown even when it is closed or its hours are unknown:
    // "Is Phở Lâm open now?" needs Phở Lâm, with "hours unknown", not "nothing found".
    const byName = query.trim() !== "";
    let { items } = this.service.search({ query, cuisine, vegetarian, noOutdoor, open: openOnly && !byName, at, near: where.point, sort: sort === "picks" ? "picks" : "near" });
    // When some names hold the words asked for ("Phê La"), leave out places that matched only
    // by scattered words ("Cà Phê Runam" by "Hoàn Kiếm Lake"): a small model lists all it gets.
    if (byName && items.some((item) => EateryFilter.relevance(item.eatery, query) > 0)) {
      items = items.filter((item) => EateryFilter.relevance(item.eatery, query) > 0);
      // "Nearest bia hơi" (SE12 live, 24/12): names starting "Bia Hơi" 21 min away came before
      // "Cửa Hàng Bia Hơi" 15 min away. Words many names share, and no place is called just
      // that ("Phê La" is), are a kind: nearest first.
      const kind = items.length >= KIND_MATCHES && !items.some((item) => EateryFilter.relevance(item.eatery, query) === 3);
      if (kind && sort !== "picks") items = [...items].sort((a, b) => a.km - b.km);
    }
    // A partner's leftover words ("egg … east shore") name no place: with a kind of food or
    // "vegetarian" still asked for, show the nearest of those, and say so.
    let widened = "";
    if (byName && !items.length && (cuisine || vegetarian)) {
      ({ items } = this.service.search({ query: "", cuisine, vegetarian, noOutdoor, open: openOnly, at, near: where.point, sort: sort === "picks" ? "picks" : "near" }));
      widened = `No place is called "${query}": these are the nearest ${[vegetarian ? "vegetarian" : "", cuisine].filter(Boolean).join(" ")} places instead. Say so.`;
    }
    const result = { total: items.length, items: items.slice(0, SEARCH_LIMIT) };
    const day = date || Calendar.today();
    return {
      ok: true,
      today: `${Calendar.today()} (${Calendar.format(Calendar.today())})`,
      found: result.total,
      showing: result.items.length,
      near: where.name,
      ...(widened ? { note: widened } : {}),
      ...(openOnly && byName && !widened ? { note: "Searched by name, so closed places and places with hours unknown are listed too: see each place's open." } : {}),
      when: at ? `${Calendar.format(day)}${time ? ` at ${time}` : " (any time that day)"}` : `now (${Calendar.format(day)}, ${Calendar.toTime(Calendar.nowMinutes())} Hà Nội time)`,
      places: result.items.map((item) => ({
        id: item.id,
        name: item.eatery.name,
        ...(item.eatery.nameEn && item.eatery.nameEn !== item.eatery.name ? { alsoCalled: item.eatery.nameEn } : {}),
        food: item.eatery.cuisine === "Other" ? item.eatery.kind : item.eatery.cuisine,
        where: EateryLinks.where(item.eatery) ?? `no street listed (${item.eatery.area ?? item.eatery.district ?? "Hà Nội"})`,
        area: item.eatery.area,
        distance: distanceText(item.walk, item.km),
        open: openWord(item.openThen),
        hours: OpeningHours.known(item.eatery.hours) ? OpeningHours.describeDay(item.eatery.hours, day, { nextDay: true }) : "not listed",
        ...(item.eatery.priceLevel ? { price: EateryFilter.priceSymbol(item.eatery.priceLevel) } : {}),
        ...(EateryFilter.vegetarian(item.eatery) ? { vegetarian: true } : {}),
        ...(item.eatery.setting === "outdoor" ? { setting: "outdoor" } : {}),
        ...(item.eatery.summary ? { guide: firstSentence(item.eatery.summary) } : {}),
      })),
    };
  }

  /** One place in full: the week's hours, contact, the guide's words, links and sources. */
  eatery(place) {
    const found = this.resolve(place);
    if (!found.ok) return found;
    const e = found.eatery;
    const hoursKnown = OpeningHours.known(e.hours);
    return {
      ok: true,
      id: e.id,
      name: e.name,
      ...(e.nameEn && e.nameEn !== e.name ? { alsoCalled: e.nameEn } : {}),
      kind: e.kind,
      food: e.cuisine,
      area: e.area,
      district: e.district,
      address: e.address ?? (e.nearStreet ? `no house number listed; on or just off ${e.nearStreet}` : "not listed"),
      fromTheLake: Geo.fromLake(e.location),
      hours: hoursKnown ? OpeningHours.week(e.hours, { nextDay: true }).map((d) => `${d.day} ${d.text}`) : "not listed: say you don't know when it opens",
      ...(e.hoursText && !hoursKnown ? { hoursAsWritten: e.hoursText } : {}),
      price: e.priceLevel ? `${EateryFilter.priceSymbol(e.priceLevel)}${e.priceText ? ` (${e.priceText})` : ""}` : "not listed",
      phone: e.phone ?? "not listed",
      website: e.website ?? "not listed",
      vegetarian: EateryFilter.vegetarian(e) ? "yes" : "not listed",
      ...(e.summary ? { guide: e.summary, guideSource: "Wikivoyage, CC BY-SA 4.0" } : {}),
      // For a partner ("sights near Phở Thìn (Lò Đúc, 21.01706,105.85563)"): they place a point exactly.
      point: `${e.location.lat.toFixed(5)},${e.location.lng.toFixed(5)}`,
      googleMaps: EateryLinks.googleMaps(e),
      sources: e.sources.map((s) => `${s.name}${s.lastedit ? ` (edited ${s.lastedit})` : ""}`).join("; "),
      inYourPlan: this.service.savedDays(e.id).map((d) => Calendar.format(d)),
      links: partnerLinks(),
    };
  }

  /** The visitor's plan, by day. */
  plan() {
    const today = Calendar.today();
    const entries = this.planEntries();
    const check = entries.flatMap((entry) => (entry.warning ? [`${entry.name}, ${entry.dateText}: ${entry.warning}`] : []));
    return { ok: true, today, todayText: Calendar.format(today), entries, ...(check.length ? { check } : {}) };
  }

  /**
   * Would savePlace accept this? Changes nothing (the confirmation dialog's check). With
   * `replaces` (a place already in the plan that day: the living itinerary's swap), the new
   * place takes its slot: both must check out, and `swapping` names the one that goes.
   */
  checkSave({ place, eateryId, date, time = "", replaces = "" }) {
    date = dayOf(date);
    const found = this.resolve(place ?? eateryId);
    if (!found.ok) return found;
    const check = this.service.checkSave({ eateryId: found.eatery.id, date, time });
    if (!check.ok) return refuse(check.errors);
    let swapping = null;
    if (replaces) {
      const old = this.resolveSaved(replaces, date);
      if (!old.ok) return refuse({ replaces: `${old.reason} Nothing was saved or removed.` });
      if (old.eatery.id !== check.eatery.id) {
        const entry = this.service.checkRemove({ eateryId: old.eatery.id, date });
        if (!entry.ok) return refuse(entry.errors);
        swapping = { id: old.eatery.id, name: entry.entry.name, time: entry.entry.time };
      }
    }
    return { ok: true, id: check.eatery.id, name: check.eatery.name, where: EateryLinks.where(check.eatery) ?? check.eatery.area, date, dateText: Calendar.format(date), time, replaces: check.existing ? check.existing.time || "no time" : null, swapping };
  }

  savePlace({ place, eateryId, date, time = "", replaces = "" }) {
    date = dayOf(date);
    // All or nothing: every check first, then the save and the removal.
    const check = this.checkSave({ place, eateryId, date, time, replaces });
    if (!check.ok) return check;
    const result = this.service.savePlace({ eateryId: check.id, date, time });
    if (!result.ok) return refuse(result.errors);
    if (check.swapping) this.service.removePlace({ eateryId: check.swapping.id, date });
    const plan = this.planEntries();
    const saved = plan.find((entry) => entry.eateryId === result.entry.eateryId && entry.date === date);
    return { ok: true, saved, changedTime: result.changed, ...(check.swapping ? { replaced: `${check.swapping.name}${check.swapping.time ? ` (${check.swapping.time})` : ""}` } : {}), plan };
  }

  /** Would removePlace find this entry? Changes nothing (the confirmation dialog's check). */
  checkRemove({ place, eateryId, date }) {
    date = dayOf(date);
    const found = this.resolveSaved(place ?? eateryId, date);
    if (!found.ok) return found;
    const check = this.service.checkRemove({ eateryId: found.eatery.id, date });
    return check.ok ? { ok: true, ...entryView(check.entry) } : refuse(check.errors);
  }

  removePlace({ place, eateryId, date }) {
    date = dayOf(date);
    const found = this.resolveSaved(place ?? eateryId, date);
    if (!found.ok) return found;
    const result = this.service.removePlace({ eateryId: found.eatery.id, date });
    if (!result.ok) return refuse(result.errors);
    return { ok: true, removed: entryView(result.removed), plan: this.planEntries() };
  }

  /**
   * The plan, by day and time. Each entry says whether the place is open at the time saved
   * (or that day), its hours that day, the walk from the stop before it that day, and a
   * warning when it is closed then or nobody listed its hours.
   */
  planEntries() {
    let previous = null;
    return this.service.savedPlaces().entries.map((entry) => {
      const view = entryView(entry);
      const { open, hours } = this.service.entryStatus(entry);
      view.open = entry.time ? openWord(open) : open === null ? "hours unknown" : open ? "open that day" : "closed that day";
      view.hoursThatDay = hours ?? "not listed";
      if (open === false) view.warning = entry.time ? `closed at ${entry.time} (hours that day: ${view.hoursThatDay})` : "closed that day";
      else if (open === null) view.warning = "nobody listed its hours: check before going";
      if (previous?.date === entry.date && previous.location && entry.location) {
        view.walkFromPrevious = `${distanceText(Geo.walkMinutes(previous.location, entry.location), Geo.distanceKm(previous.location, entry.location))} from ${previous.name}`;
      }
      previous = entry;
      return view;
    });
  }

  /**
   * A day of eating near somewhere: for each meal, a place of the right kind open at that
   * time, a short walk from the stop before, and two other choices. Saves nothing.
   */
  foodDay({ date = "", near = "", nearPlace = "", meals = DEFAULT_MEALS, vegetarian = false } = {}) {
    const day = dayOf(date) || Calendar.today();
    if (!Calendar.isDate(day)) return refuse({ date: "Write the day like 2026-12-24." });
    if (day < Calendar.today()) return refuse({ date: "That day has passed." });
    const where = nearPlace ? this.locate(nearPlace) : this.where(near);
    if (!where.ok) return where;
    const chosen = [...new Set(meals)];
    const stops = FoodDay.plan(this.service.eateries.all(), { date: day, start: where.point, meals: chosen, vegetarian });
    let from = where.name;
    return {
      ok: true,
      date: day,
      dateText: Calendar.format(day),
      start: where.name,
      meals: stops.map(({ meal, time, pick, others }) => {
        const stop = { meal, time, place: pick ? this.stopView(pick, from) : "none open then nearby" };
        if (pick) {
          stop.otherChoices = others.map((other) => this.stopView(other, from, { brief: true }));
          from = pick.eatery.name;
        }
        return stop;
      }),
      note: "Nothing is saved yet. If the visitor likes the plan, save the places they pick with website_save_day_to_plan.",
    };
  }

  stopView({ eatery, walk, km, open }, from, { brief = false } = {}) {
    const view = {
      id: eatery.id,
      name: eatery.name,
      food: eatery.cuisine === "Other" ? eatery.kind : eatery.cuisine,
      where: EateryLinks.where(eatery) ?? eatery.area,
      walk: `${distanceText(walk, km)} from ${from}`,
      open: openWord(open),
    };
    if (brief) return view;
    return { ...view, ...(eatery.summary ? { guide: firstSentence(eatery.summary) } : {}) };
  }

  /** Would saveDay accept every place? Changes nothing (the confirmation dialog's check). */
  checkSaveDay({ date, places = [] }) {
    date = dayOf(date);
    if (!places.length) return refuse({ places: "Name at least one place." });
    const checks = this.nearestBranches(places.map(({ place, time = "" }) => ({ place, time, check: this.checkSave({ place, date, time }) })), date);
    const refused = checks.filter(({ check }) => !check.ok);
    if (refused.length) {
      const first = refused[0].check;
      return { ...first, reason: refused.map(({ place, check }) => `${place}: ${check.reason}`).join(" ") };
    }
    return { ok: true, date, dateText: Calendar.format(date), places: checks.map(({ check }) => check) };
  }

  /**
   * A day's places named without their street ("Bún Chả Đắc Kim") may match several branches.
   * Take the branch nearest the day's other places when it is clearly the nearest (within
   * 2 km, and half the distance of the next): the dialog shows its address before anything
   * is saved. Otherwise the refusal stands, with its choices.
   */
  nearestBranches(checks, date) {
    const placed = checks.filter(({ check }) => check.ok).map(({ check }) => this.service.eatery(check.id).eatery.location);
    if (!placed.length) return checks;
    const anchor = middle(placed);
    return checks.map((item) => {
      if (item.check.ok || !item.check.choices) return item;
      const [best, next] = item.check.choices
        .map((choice) => ({ choice, km: Geo.distanceKm(anchor, this.service.eatery(choice.id).eatery.location) }))
        .sort((a, b) => a.km - b.km);
      if (best.km > 2 || (next && next.km < best.km * 2)) return item;
      return { ...item, place: best.choice.id, check: this.checkSave({ place: best.choice.id, date, time: item.time }) };
    });
  }

  /** Save several places for one day at once, after one confirmation. All or nothing. */
  saveDay({ date, places = [] }) {
    date = dayOf(date);
    const check = this.checkSaveDay({ date, places });
    if (!check.ok) return check;
    for (const { id, time } of check.places) this.savePlace({ place: id, date, time });
    const plan = this.planEntries();
    return { ok: true, saved: plan.filter((entry) => entry.date === date), plan };
  }

  /** Hand the visitor the plan (or one day of it) as a calendar file for their phone. */
  exportPlan({ date = "" } = {}) {
    date = dayOf(date);
    if (date && !Calendar.isDate(date)) return refuse({ date: "Write the day as today, tomorrow or YYYY-MM-DD." });
    if (!this.download) return refuse({ date: "Calendar files are made on the Hanoi Eats page itself." });
    const entries = this.service.savedPlaces().entries.filter((entry) => !date || entry.date === date);
    if (!entries.length) return refuse({ plan: date ? `Nothing is saved for ${Calendar.format(date)}.` : "The plan is empty: save a place first." });
    const file = PlanCalendar.fileName(date);
    this.download(file, PlanCalendar.ics(entries, (id) => this.service.eatery(id).eatery));
    return { ok: true, file, events: entries.length, note: "The browser downloaded the file. Opening it adds the places to Google, Apple or Outlook Calendar." };
  }

  /**
   * Which place the assistant means: its id from a result, or its name (and street) as the
   * visitor said it, so a place named in an earlier message needs no id. One match → {ok,
   * eatery}; several → a refusal listing them, to ask the visitor; none → a refusal.
   */
  resolve(place) {
    const text = String(place ?? "").trim();
    if (!text) return refuse({ place: "Say which place: its name and street, or its id from a search." });
    const byId = this.service.eatery(text);
    if (byId.ok) return { ok: true, eatery: byId.eatery };
    const found = pick(this.service.search({ query: text }).items.map((item) => item.eatery), text,
      `No place called "${text}" is in Hanoi Eats' list. Search with fewer words, or tell the visitor it is not listed.`);
    // "Lưu Phở 24 Trần Kim Xuyến" (EA9 live, 24/12): the model passed the visitor's verb along
    // with the name. Only when nothing is called that: the name without the verb.
    const verb = /^(lưu|luu|save|add|thêm|them|xoá|xóa|xoa|remove|delete|bỏ|bo)\s+(.+)$/i.exec(text);
    if (!found.ok && !found.choices && verb) {
      const again = this.resolve(verb[2]);
      if (again.ok || again.choices) return again;
    }
    return found;
  }

  /** As resolve(), among the places saved for that day first: "remove Phở Lâm" means the one saved. */
  resolveSaved(place, date) {
    const text = String(place ?? "").trim();
    const saved = this.service.savedPlaces().entries
      .filter((entry) => entry.date === date)
      .map((entry) => this.service.eatery(entry.eateryId).eatery)
      .filter(Boolean);
    const matching = text ? saved.filter((eatery) => eatery.id === text || EateryFilter.mentions(eatery, text)) : [];
    if (matching.length) return pick(matching, text, "");
    return this.resolve(text);
  }

  /**
   * Somewhere to measure from that is not a landmark: "lat,lng", a district or area
   * ("Cầu Giấy"), a place to eat ("Phở 24, Trần Kim Xuyến"), or a street or address
   * ("Hàng Bè", "12 Hàng Bè": the middle of the places listed on it).
   */
  locate(text) {
    // A point inside the words wins: "Lý Thái Tổ statue, east shore (21.0285,105.854)" from the
    // Footsteps assistant (a tour's meeting point), "Phở Thìn (Lò Đúc, 21.01706,105.85563)".
    const point = /(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/.exec(String(text ?? ""));
    if (point && point[0] !== String(text).trim()) {
      const found = this.locateOnce(`${point[1]},${point[2]}`);
      const name = String(text).replace(point[0], "").replace(/[\s,;]*\)/, ")").replace(/\(\s*\)/, "").replace(/[\s,;]+$/, "").trim();
      return found.ok && name ? { ...found, name } : found;
    }
    const first = this.locateOnce(text);
    if (first.ok) return first;
    // Another site's assistant may wrap the place in words: "Quảng An (gần Lotus Pond House)",
    // "khu vực Hàng Gai, Hoàn Kiếm". Try the plain parts, and keep the first refusal if none works.
    const parts = String(text ?? "").replace(/[()]/g, ",").split(/[,;]/)
      .map((part) => part.trim().replace(/^(gần|near|khu vực|quanh|around|the area of|area)\s+/i, "").trim())
      .filter((part) => part && part !== String(text).trim());
    for (const part of parts) {
      const found = this.locateOnce(part);
      if (found.ok) return found;
    }
    // A tour's meeting point at a street corner: "Corner of Hàng Bạc and Mã Mây", "góc Hàng Bạc
    // – Mã Mây" (X13 live, 23/12: Eats found no place called that). Between the two streets.
    const corner = /^(?:(?:gần|gan|near|around|quanh)\s+)?(?:the\s+)?(?:corner of|g[óo]c(?:\s+(?:ph[ốo]|đường|duong))?|ng[ãa] (?:tư|tu|ba)|junction of)\s+(.+?)\s+(?:and|&|và|va|x|–|-|\/)\s+(.+?)$/i
      .exec(String(text ?? "").trim().replace(/[.,;]+$/, ""));
    if (corner) {
      const streets = [corner[1], corner[2]].map((s) => this.street(s.replace(/^(phố|pho|đường|duong|street)\s+/i, ""))).filter(Boolean);
      if (streets.length) return { ok: true, point: middle(streets.map((s) => s.point)), name: `${String(text).trim()} (street corner)` };
    }
    // A street in other words: "Đinh Tiên Hoàng street", "Tạ Hiện beer street", "Ta Hien St"
    // (FE5, ES5 live, 24/12: a partner wrote the street so, and Eats found no place called that).
    const onStreet = streetPointIn(text);
    if (onStreet) return { ok: true, point: onStreet.point, name: `${onStreet.street} (street)` };
    // A street the shared list lacks ("Đồng Xuân Street", X12 live, 24/12): once more without the word.
    const bare = String(text ?? "").trim().replace(/^(?:phố|pho|đường|duong|street)\s+|\s+(?:street|st\.?|road|rd\.?)$/i, "");
    if (bare && bare !== String(text ?? "").trim()) {
      const again = this.locateOnce(bare);
      if (again.ok) return again;
    }
    return first;
  }

  locateOnce(text) {
    const said = String(text ?? "").trim();
    if (!said) return refuse({ nearPlace: "Say where: a place to eat, a street, a district or lat,lng." });
    // "Gần t có quán phở nào", "near me", "chỗ mình": the visitor themself, not a place called
    // "t" (23/12: a small model searched names starting with T).
    const plain = words(said).filter((w) => !["gan", "near", "quanh", "around", "o", "cua", "of"].includes(w)).join(" ");
    if (SELF.has(plain)) return this.where("me");
    if (plain.replace(/\s/g, "").length < 3 && !/\d/.test(said)) return refuse({ nearPlace: `"${said}" is not a place. If the visitor means themself, use near "me"; else ask where.` });
    const coords = /^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/.exec(said);
    if (coords) {
      const point = { lat: Number(coords[1]), lng: Number(coords[2]) };
      return Geo.distanceKm(point, Geo.LAKE) <= HANOI_RADIUS_KM
        ? { ok: true, point, name: `${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}` }
        : refuse({ nearPlace: "That point is outside Hà Nội." });
    }
    const district = this.district(said);
    if (district) return district;
    const stay = stayPlaceIn(said);
    if (stay) return { ok: true, point: stay.point, name: `${stay.name} (a Hanoi Stays homestay on ${stay.street})` };
    // The Footsteps assistant asks "lunch near Văn Miếu": the 15 sights are known by name too.
    const sight = sightPlaceIn(said);
    if (sight) return { ok: true, point: sight.point, name: `${sight.name} (a sight on ${sight.street})` };
    const isAddress = /^(số\s*)?\d/i.test(said);
    const street = this.street(said);
    if (isAddress && street) return street;
    const found = this.resolve(said);
    if (found.ok) return { ok: true, point: found.eatery.location, name: `${found.eatery.name} (${EateryLinks.where(found.eatery) ?? found.eatery.area})` };
    if (street) return street;
    return { ...found, field: "nearPlace" };
  }

  /** "Cầu Giấy", "quận Đống Đa", "Tay Ho district" → the middle of its places. */
  district(text) {
    const wanted = EateryFilter.words(text).filter((w) => !["quan", "district", "khu", "area"].includes(w)).join(" ");
    if (!wanted) return null;
    const all = this.service.eateries.all();
    const inIt = all.filter((e) => [e.district, e.area].some((name) => name && EateryFilter.words(name).join(" ") === wanted));
    if (!inIt.length) return null;
    const name = inIt[0].district && EateryFilter.words(inIt[0].district).join(" ") === wanted ? inIt[0].district : inIt[0].area;
    return { ok: true, point: middle(inIt.map((e) => e.location)), name: `${name} (middle of its ${inIt.length} places)` };
  }

  /** "Hàng Bè", "12 Phố Hàng Bè" → the middle of the places listed on that street. */
  street(text) {
    const words = EateryFilter.words(text).filter((w, i, all) => !(i === 0 && /^\d/.test(w)) && !(w === "so" && i === 0));
    const phrase = words.filter((w, i) => !(i === 0 && ["pho", "duong", "street", "st", "ngo"].includes(w))).join(" ");
    if (phrase.split(" ").length < 2) return null;
    const on = this.service.eateries.all().filter((e) => [e.address, e.nearStreet].some((line) => line && ` ${EateryFilter.words(line).join(" ")} `.includes(` ${phrase} `)));
    if (!on.length) return null;
    return { ok: true, point: middle(on.map((e) => e.location)), name: `${text.replace(/^(số\s*)?\d+[a-z]?\s*/i, "")} (street)` };
  }

  /**
   * "lake" → the landmark; "me" → the visitor, if they shared where they are. Nothing said: the
   * visitor once they pressed Near me (N2 live, 23/12: "gần t có quán phở" with Near me on was
   * measured from the lake), else the lake.
   */
  where(near) {
    if (!near) near = this.visitor() ? "me" : "lake";
    if (near === "me") {
      const point = this.visitor();
      return point ? { ok: true, point, name: "you" } : refuse({ near: "The visitor has not shared where they are. Ask them to press Near me on the page, or to name a place." });
    }
    const landmark = LANDMARKS.find((l) => l.id === near);
    return landmark ? { ok: true, point: landmark, name: landmark.name } : refuse({ near: `Unknown place "${near}". Use one of: ${NEAR_CHOICES.join(", ")}.` });
  }
}

/**
 * One place out of those matching `text`: the best names first ("Phê La" before "Cà Phê La
 * Place"). Several equally good → a refusal with `choices`, so the assistant asks the visitor.
 */
function pick(eateries, text, none) {
  if (!eateries.length) return refuse({ place: none });
  const best = Math.max(...eateries.map((eatery) => EateryFilter.relevance(eatery, text)));
  const top = eateries.filter((eatery) => EateryFilter.relevance(eatery, text) === best);
  if (top.length === 1) return { ok: true, eatery: top[0] };
  const choices = top.slice(0, 8).map((eatery) => ({ id: eatery.id, name: eatery.name, where: EateryLinks.where(eatery) ?? eatery.area }));
  // The list goes in the reason too: a small model reads the reason back and skips `choices`.
  const list = choices.map((choice) => `${choice.name} (${choice.where})`).join("; ");
  return {
    ...refuse({ place: `${top.length} places match "${text}": ${list}. List them all and ask the visitor which one; then call again with its name and street, or its id.` }),
    choices,
  };
}

/**
 * A refusal in the shape the runtime expects, keeping the messages by field for the page's
 * forms. A refused date also says what day it is today, so the assistant can work it out
 * again (a small model guesses the year when no result has told it today yet).
 */
function refuse(errors) {
  const fields = Object.keys(errors);
  const today = errors.date ? ` Today is ${Calendar.today()} (${Calendar.format(Calendar.today())}).` : "";
  return { ok: false, reason: `${Object.values(errors).join(" ")}${today}`, field: fields[0], errors };
}

/** The middle of some points: the median of each coordinate, so one stray place moves it little. */
function middle(points) {
  const median = (values) => {
    const sorted = [...values].sort((a, b) => a - b);
    const half = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
  };
  return { lat: median(points.map((p) => p.lat)), lng: median(points.map((p) => p.lng)) };
}

/** Folded words that mean coffee: "cf" is how Vietnamese visitors write cà phê. */
const COFFEE = new Set(["cf", "coffee", "cafe", "caphe", "ca phe"]);
/** A time in a query: "17:00", "17h", "17h30", "5pm", "5 giờ". */
const TIME_IN = /(?<![\d:/.])(\d{1,2})\s*(?::(\d{2})|h(\d{2})?|giờ|gio|\s?(am|pm))(?![\d/])/i;
/** A day in a query: "Wed 23 Dec", "23/12", "tomorrow", "ngày mai", "tối nay". */
const DAY_IN = [
  /\b(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+\d{1,2}\s+[a-z]{3,9}(?:\s+\d{4})?\b/i,
  /(?<![\d:])\d{1,2}\/\d{1,2}(?:\/\d{2,4})?(?![\d:])/,
  /\b(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i,
  /(?:hôm nay|tối nay|ngày mai|sáng mai|trưa mai|tối mai|thứ\s*[2-7]|chủ nhật)/i,
];

/**
 * Take the time, the day and "coffee" out of a query a partner wrote as a sentence. What is
 * already in its own field stays; the rest of the query is the place's name or food.
 */
export function unpackQuery(query, { time = "", date = "", cuisine = "", vegetarian = false }, cuisines = []) {
  let text = String(query ?? "");
  if (!time) {
    const found = TIME_IN.exec(text);
    if (found) {
      let hours = Number(found[1]);
      const minutes = Number(found[2] ?? found[3] ?? 0);
      // "7h sáng", "5h chiều", "8 giờ tối": the part of the day goes too, and sets am or pm.
      const part = /^\s*(sáng|trưa|chiều|tối|đêm)(?!\s*(?:nay|mai))/i.exec(text.slice(found.index + found[0].length));
      const evening = /^\s*(chiều|tối|đêm)/i.test(text.slice(found.index + found[0].length));
      if ((found[4]?.toLowerCase() === "pm" || evening) && hours < 12) hours += 12;
      if (hours <= 23 && minutes <= 59) {
        time = `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
        text = text.replace(found[0] + (part?.[0] ?? ""), " ");
      }
    }
  }
  if (!date) {
    for (const pattern of DAY_IN) {
      const found = pattern.exec(text);
      if (found) {
        date = found[0];
        text = text.replace(found[0], " ");
        break;
      }
    }
  }
  // "vegetarian", "vegan", "chay": the filter, not a name.
  if (/\b(vegetarian|vegan)\b|(?:^|\s)(đồ chay|quán chay|ăn chay|chay)(?=\s|$)/i.test(text)) {
    vegetarian = true;
    text = text.replace(/\b(vegetarian|vegan)\b|(?:^|\s)(đồ chay|quán chay|ăn chay|chay)(?=\s|$)/gi, " ");
  }
  const folded = words(text);
  const coffee = folded.filter((w, i) => COFFEE.has(w) || (w === "ca" && folded[i + 1] === "phe") || (w === "phe" && folded[i - 1] === "ca"));
  if (coffee.length && cuisines.includes("Coffee")) {
    if (!cuisine) cuisine = "Coffee";
    const rest = folded.filter((w) => !coffee.includes(w));
    // Only when the coffee word is not part of the name the visitor gave ("Cộng Cà Phê" stays).
    if (rest.length !== folded.length && !/c[oộ]ng\s+c[aà]\s*ph[eê]/i.test(text)) text = rest.join(" ");
  }
  return { query: text.replace(/\s+/g, " ").trim(), time, date, cuisine, vegetarian };
}

/** The pages of the sister sites, to send the visitor there. */
function partnerLinks() {
  return { "Hanoi Footsteps": siteUrl("tours"), "Hanoi Stays": siteUrl("stays") };
}

/** "6 min walk" nearby, "3.2 km" further. */
function distanceText(minutes, km) {
  return minutes <= 30 ? `${minutes} min walk` : `${km.toFixed(1)} km`;
}

function openWord(open) {
  return open === true ? "open" : open === false ? "closed" : "hours unknown";
}

function entryView(entry) {
  return { eateryId: entry.eateryId, name: entry.name, where: entry.address ?? entry.area, date: entry.date, dateText: Calendar.format(entry.date), time: entry.time || "no time set" };
}

/** The guide's first sentence, so a search stays short. */
function firstSentence(text) {
  const end = text.search(/[.!?](\s|$)/);
  return end > 0 && end < 200 ? text.slice(0, end + 1) : text.length > 200 ? `${text.slice(0, 197).trimEnd()}…` : text;
}
