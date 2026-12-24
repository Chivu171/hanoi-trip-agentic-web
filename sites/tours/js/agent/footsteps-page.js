import { Calendar } from "../shared/core/calendar.js";
import { Geo } from "../shared/core/geo.js";
import { Money } from "../shared/core/money.js";
import { OpeningHours } from "../shared/core/opening-hours.js";
import { ContactRules } from "../shared/core/contact-rules.js";
import { HOLDING } from "../shared/core/request-ledger.js";
import { hasErrors } from "../shared/core/result.js";
import { siteUrl } from "../shared/core/sites.js";
import { dayOf, spanOf, words, todayLine } from "../shared/core/day-words.js";
import { SIGHT_PLACES, sightNames, sightPlaceIn } from "../shared/core/sight-places.js";
import { STAY_PLACES, stayPlaceIn } from "../shared/core/stay-places.js";
import { streetPointIn } from "../shared/core/street-points.js";
import { askPartnerHint } from "../shared/core/partner-hint.js";
import { WeatherService } from "../shared/core/weather.js";
import { AirQualityService } from "../shared/core/air-quality.js";
import { TourRules } from "../domain/tour-rules.js";
import { TourSchedule } from "../domain/tour-schedule.js";

/** Places a search returns to the assistant: enough to choose from, small enough to read fast. */
export const PLACE_LIMIT = 8;
/** How far ahead a tour search looks when the visitor names one day only: that day. Else a week. */
const WEEK = 7;
/** Areas visitors name that are no sight: their middle. */
const AREAS = [
  { names: ["old quarter", "pho co", "36 pho phuong"], name: "the Old Quarter", point: { lat: 21.0345, lng: 105.851 } },
  { names: ["french quarter", "khu pho phap", "opera house", "nha hat lon"], name: "the French Quarter (Opera House)", point: { lat: 21.0245, lng: 105.8575 } },
  { names: ["west lake", "ho tay", "truc bach", "ho truc bach"], name: "West Lake (Trúc Bạch)", point: { lat: 21.047, lng: 105.84 } },
  { names: ["ba dinh"], name: "Ba Đình", point: { lat: 21.0368, lng: 105.8346 } },
];
/** Words that only say "a tour" or "a sight": dropped before matching names. */
const FILLER = new Set(["the", "a", "of", "tour", "tours", "di", "dia", "diem", "cho", "toi", "me", "please", "ha", "noi", "hanoi", "va", "and", "&"]);
/** What visitors call each tour, besides its name. */
const TOUR_ALIASES = {
  "street-food-night": ["street food", "food tour", "food night", "an dem", "an vat", "am thuc", "pho am thuc", "tour an"],
  "dawn-lake-walk": ["dawn", "binh minh", "sunrise walk", "dawn walk", "lake walk", "di bo ho guom", "sang som"],
  "thirty-six-streets": ["36 streets", "36 pho", "thirty six streets", "old quarter walk", "pho co di bo", "36 phuong"],
  "heritage-morning": ["imperial", "half day", "heritage", "lang bac tour", "hoang thanh tour", "nua ngay"],
  "long-bien-sunset": ["long bien", "sunset ride", "sunset", "hoang hon", "cau long bien"],
  "west-lake-bike": ["west lake", "ho tay", "bike", "cycling", "dap xe", "xe dap"],
  "puppets-and-dinner": ["water puppet", "puppets", "mua roi", "dinner", "bua toi", "an toi"],
  "ethnology-afternoon": ["ethnology", "54 peoples", "54 dan toc", "dan toc hoc", "bao tang dan toc"],
};

/**
 * The page object the assistant works through (agentify-website: one page object, the same
 * rules as the page's own buttons). It wraps PlaceService and TourService, which the page's
 * place list, tour search, request form and "My requests" already call, and the forecast
 * services, and gives answers a model can read: sights and tours by name, dates as
 * "2026-12-25 (Fri, 25 Dec 2026)", hours on that day, prices in đồng, seats in words.
 *
 * Two things never reach the model: the guest's contact details, which they type in the
 * booking dialog (rememberContact), and the request's code, which goes back as private
 * context (sly_data tour_code) and shows only to the visitor. Requests are named by their
 * tour and date instead; they are this browser's, as on the page.
 *
 * Refusals come back as {ok: false, reason, field, errors, choices?}, never as a throw.
 */
export class FootstepsPage {
  /**
   * @param {object} o
   * @param {import("../services/place-service.js").PlaceService} o.places
   * @param {import("../services/tour-service.js").TourService} o.tours
   * @param {WeatherService} [o.weather]
   * @param {AirQualityService} [o.air]
   */
  /** `bridged`: built by the bridge for another site's assistant, which a partner hint cannot help. */
  constructor({ places, tours, weather = new WeatherService(), air = new AirQualityService(), bridged = false }) {
    this.bridged = bridged;
    this.places = places;
    this.tours = tours;
    this.weather = weather;
    this.air = air;
    this.contact = null;
  }

  /** Place categories, tour categories and diets in the data, for the actions' enums. */
  placeCategories() {
    return this.places.categories();
  }

  tourCategories() {
    return [...new Set(this.tours.tours.all().map((t) => t.category))];
  }

  diets() {
    return [...new Set(this.tours.tours.all().flatMap((t) => t.diets))];
  }

  /**
   * Sights with their hours on a day, nearest first when `near` is given.
   * Criteria: {date, category, near, freeOnly, indoorOnly, openNow}.
   */
  searchPlaces({ date = "today", category = "", near = "", freeOnly = false, indoorOnly = false, openNow = false } = {}) {
    const day = this.dayOf(date, "date");
    if (!day.ok) return day;
    const from = near ? this.locate(near) : null;
    if (from && !from.ok) return from;
    const isToday = day.date === Calendar.today();
    if (openNow && !isToday) return refuse({ openNow: `"Open now" is about today only. For ${Calendar.format(day.date)}, ask without it: each place has its hours that day.` });
    const found = this.places.search({ category, freeOnly: Boolean(freeOnly) });
    if (!found.ok) return refuse(found.errors);
    let items = found.items.map((item) => item.place);
    if (indoorOnly) items = items.filter(isIndoor);
    if (openNow) items = items.filter((p) => OpeningHours.isOpenNow(p.hours));
    if (from) items = Geo.byDistance(items, from.point);
    const places = items.slice(0, PLACE_LIMIT).map((place) => ({
      name: place.name, nameVi: place.nameVi, category: place.category,
      // The day in the hours too: a small model once said "closed today" for a Monday.
      // F8 live, 22/12: a separate note was left out; the hours themselves now say it.
      hours: `${Calendar.short(day.date)}: ${hoursOn(place, day.date)}${place.verified ? "" : UNCHECKED}`,
      ...(isToday ? { openNow: OpeningHours.isOpenNow(place.hours) } : {}),
      ticket: ticketOf(place),
      ...(from ? { walk: Geo.howFar(place.location, from.point, from.name) } : { toLake: Geo.fromLake(place.location) }),
      ...(isIndoor(place) ? { indoor: true } : {}),
      ...(place.settingNote ? { settingNote: place.settingNote } : {}),
      ...(place.verified ? {} : { note: UNVERIFIED }),
    }));
    return {
      ok: true, today: todayText(), date: dayText(day.date), ...(isToday ? { now: Calendar.toTime(Calendar.nowMinutes()) } : {}),
      found: items.length, places,
      ...(places.length ? {} : { note: "No sight matches. Offer other filters or another day." }),
      // FS4 live, 23/12: "Is Lantern Lane House free on 26/12?" became free sights near it.
      ...(from?.stay ? { homestay: `${from.stay} is a Hanoi Stays homestay: for its rooms, prices or free nights, ask hanoi_stays.` } : {}),
    };
  }

  /**
   * One sight in full: summary, address, hours on a day and for the week, ticket, time to
   * allow, tips, the tours that visit it, the street to ask about food near it.
   */
  place({ place, date = "" }) {
    const found = this.resolvePlace(place);
    if (!found.ok) return found;
    const p = found.place;
    const day = date ? this.dayOf(date, "date") : null;
    if (day && !day.ok) return day;
    const sight = SIGHT_PLACES.find((s) => s.id === p.id);
    const tours = this.places.place(p.id).tours ?? [];
    return {
      ok: true, today: todayText(),
      name: p.name, nameVi: p.nameVi, category: p.category, address: p.address, street: sight?.street ?? p.address,
      summary: p.summary,
      ...(day ? { date: dayText(day.date), hoursThatDay: `${hoursOn(p, day.date)}${p.verified ? "" : UNCHECKED}` } : {}),
      // F8 again: at the end of the week the note was still dropped; first, it is read.
      week: `${p.verified ? "" : "Our own note, not checked with the site (confirm at the gate): "}${OpeningHours.week(p.hours, { nextDay: true }).map((d) => `${d.day} ${d.text}`).join("; ")}`,
      ticket: ticketOf(p), allow: `about ${p.minutes} min`, tips: p.tips,
      ...(p.verified ? {} : { note: UNVERIFIED }),
      ...(isIndoor(p) ? { indoor: true } : {}),
      ...(p.settingNote ? { settingNote: p.settingNote } : {}),
      toursHere: tours.map((t) => `${t.name} (${TourSchedule.describeDays(t)}, ${t.start})`),
      ...(p.website ? { website: p.website } : {}),
      links: partnerLinks(),
    };
  }

  /**
   * Tours with their departures from a day: seats left on each, in words, full ones too.
   * Criteria: {date, until, people, category}. One day named → that day; none → a week.
   */
  searchTours({ date = "today", until = "", people = 1, category = "" } = {}) {
    const span = this.span(date, until, { days: WEEK });
    if (!span.ok) return span;
    const { from, last } = span;
    const count = Number(people) || 1;
    const errors = { ...TourRules.checkRange(from.date, last.date), ...TourRules.checkPeople(count) };
    if (hasErrors(errors)) return refuse(errors, this.operatorsLine(errors));
    const tours = [];
    const notRunning = [];
    for (const tour of this.tours.tours.all().filter((t) => !category || t.category === category)) {
      const departures = this.tours.departures(tour, from.date, last.date);
      if (!departures.length) {
        notRunning.push(`${tour.name}: runs ${TourSchedule.describeDays(tour)} at ${tour.start}`);
        continue;
      }
      tours.push({
        // X13 live, 22/12: "bánh mì near the meeting point" needs the street without another call.
        name: tour.name, category: tour.category, start: tour.start, hours: tour.hours, meetingPoint: meetingPointOf(tour),
        ...(isIndoor(tour) ? { indoor: true } : {}),
        pricePerPerson: Money.vnd(tour.price), totalFor: `${count} × ${Money.vnd(tour.price)} = ${Money.vnd(tour.price * count)}`,
        departures: departures.map((d) => `${Calendar.short(d.date)}: ${seatsText(d.seatsLeft, count)}`),
        ...(tour.diets.length > 1 ? { diets: tour.diets } : {}),
        // A departure too full for the group: the next days with room, so the visitor has a choice.
        ...(departures.some((d) => d.seatsLeft < count) ? { otherDaysWithRoom: this.nextDepartures(tour, Calendar.addDays(last.date, 1), count).slice(0, 2).join("; ") || "none in the next two weeks" } : {}),
      });
    }
    return {
      ok: true, today: todayText(), from: dayText(from.date), until: dayText(last.date), people: count, tours,
      ...(notRunning.length ? { notRunningThen: notRunning } : {}),
    };
  }

  /**
   * One tour in full: what it includes, meeting point, days, diets, the operator. With a
   * date (and people), whether it runs then, the seats left and the total: the quote.
   */
  tour({ tour, date = "", people = 0, diet = "" }) {
    const found = this.resolveTour(tour);
    if (!found.ok) return found;
    const t = found.tour;
    const view = {
      ok: true, today: todayText(),
      name: t.name, category: t.category, summary: t.summary, operator: `${t.operator.name} (a sample operator on this site; guides speak ${t.operator.languages.join(", ")})`,
      runs: `${TourSchedule.describeDays(t)}, ${t.start}, ${t.hours} h`, pricePerPerson: Money.vnd(t.price),
      meetingPoint: meetingPointOf(t), includes: t.includes, diets: t.diets, maxGroup: TourRules.MAX_PEOPLE,
      visits: t.placeIds.map((id) => this.places.places.byId(id)?.name).filter(Boolean),
    };
    if (!date) return { ...view, next: this.nextDepartures(t, Calendar.today(), people || 1).join("; ") || "no seats in the next two weeks" };
    const day = this.dayOf(date, "date");
    if (!day.ok) return day;
    const count = Number(people) || 1;
    const quoted = this.quote(t, day.date, count, diet);
    if (!quoted.ok) return { ...view, date: dayText(day.date), people: count, available: false, why: quoted.reason };
    return {
      ...view, date: dayText(day.date), people: count, available: true,
      seatsLeft: quoted.seatsLeft, total: `${count} × ${Money.vnd(t.price)} = ${Money.vnd(quoted.total)}`, totalUsd: Money.usd(quoted.total),
      ...(diet ? { diet } : {}),
    };
  }

  /**
   * The weather on a day or a few (up to two weeks), with sunrise, sunset and the air:
   * the worst hour's US AQI from 06:00 to 21:00, for the next 7 days. Either service may fail
   * alone; the other still answers.
   */
  async weatherOn({ date = "today", until = "" } = {}) {
    const span = this.span(date, until, { days: 1, forecast: true });
    if (!span.ok) return span;
    const { from, last } = span;
    const forecast = await this.weather.forecast({ date: from.date, until: last.date });
    if (!forecast.ok && (forecast.errors.date || forecast.errors.until)) return refuse(forecast.errors);
    const airDays = AirQualityService.within(from.date, last.date);
    const air = airDays ? await this.air.forDays(airDays) : null;
    const airOn = new Map(air?.ok ? air.days.map((d) => [d.date, d]) : []);
    const days = forecast.ok ? forecast.days : [];
    const dates = days.length ? days.map((d) => d.date) : [...airOn.keys()];
    return {
      ok: true, today: todayText(),
      days: dates.map((date) => {
        const w = days.find((d) => d.date === date);
        const a = airOn.get(date);
        return {
          date: dayText(date),
          ...(w ? { weather: WeatherService.describe(w).replace(/^[^:]*: /, ""), rainMm: w.rainMm, sunrise: w.sunrise, sunset: w.sunset } : {}),
          ...(w ? this.sunTours(date, w) : {}),
          air: a?.usAqi != null ? { usAqi: a.usAqi, level: a.level, pm25: a.pm25 === null ? null : `${a.pm25} µg/m³`, worstHour: a.worstHour, advice: a.advice } : "no air-quality forecast for that day (it reaches 7 days)",
        };
      }),
      ...(forecast.ok ? {} : { weatherError: Object.values(forecast.errors).join(" ") }),
      ...(air && !air.ok ? { airError: Object.values(air.errors).join(" ") } : {}),
      source: "Weather and air: Open-Meteo.com (CC BY 4.0); air quality from Copernicus CAMS forecasts.",
    };
  }

  /**
   * The tours out at sunrise or sunset that day, with their times, so "will the dawn tour see
   * the sunrise?" is answered by one call (a small model asked the weather and stopped there).
   */
  sunTours(date, day) {
    const out = [];
    for (const tour of this.tours.tours.all().filter((t) => TourSchedule.runsOn(t, date))) {
      const start = Calendar.toMinutes(tour.start);
      const end = start + tour.hours * 60;
      const at = (time) => time && start <= Calendar.toMinutes(time) && Calendar.toMinutes(time) <= end;
      if (at(day.sunrise)) out.push(`${tour.name}: ${tour.start}–${Calendar.toTime(end)}, sunrise ${day.sunrise} is during it`);
      else if (at(day.sunset)) out.push(`${tour.name}: ${tour.start}–${Calendar.toTime(end)}, sunset ${day.sunset} is during it`);
    }
    return out.length ? { toursAtSunriseOrSunset: out } : {};
  }

  /** This browser's tour requests, newest first: no codes, no contact details. */
  myRequests() {
    const requests = this.tours.ledger.all().map(requestView);
    return {
      ok: true, today: todayText(), requests,
      about: "Only the requests made in this browser. Nobody else's can be looked up. Each request's code is shown to the visitor under My requests on this page, never to you.",
      ...(requests.length ? {} : { note: "No tour requests in this browser yet." }),
    };
  }

  /**
   * What a tour request would send, checked as the page's form checks it, without the
   * guest's details: the dialog asks for those. Used by the dialog and by requestTour.
   */
  checkBooking({ tour, date, people, diet = "", note = "" }) {
    const found = this.resolveTour(tour);
    if (!found.ok) return found;
    const t = found.tour;
    if (!date) return refuse({ date: `Ask the visitor which day. ${t.name} runs ${TourSchedule.describeDays(t)}.` });
    const day = this.dayOf(date, "date");
    if (!day.ok) return day;
    const count = Number(people);
    const quoted = this.quote(t, day.date, count, diet);
    if (!quoted.ok) return quoted;
    const chosenDiet = diet || t.diets[0];
    return {
      ok: true, request: { tourId: t.id, date: day.date, people: count, diet: chosenDiet }, note: note ? String(note).slice(0, 500) : "",
      view: {
        tour: t.name, operator: t.operator.name, date: dayText(day.date), start: t.start, hours: t.hours, people: count, diet: chosenDiet,
        meetingPoint: meetingPointOf(t), total: Money.vnd(quoted.total), totalUsd: Money.usd(quoted.total),
        paying: "Nothing to pay now: the guest pays the operator on the day. The operator confirms each request.",
      },
    };
  }

  /**
   * The guest's details from the booking dialog, checked as the page's form checks them.
   * Kept for the one request that comes next; they never go to the model.
   */
  rememberContact(contact) {
    const errors = ContactRules.check(contact);
    if (hasErrors(errors)) return { ok: false, errors };
    this.contact = ContactRules.clean(contact);
    return { ok: true };
  }

  forgetContact() {
    this.contact = null;
  }

  /** The details the guest gave last time in this browser, to fill the dialog in. */
  lastContact() {
    const [latest] = this.tours.ledger.all();
    return latest ? { ...latest.contact, message: "" } : null;
  }

  /** Send a tour request to the operator, with the details the guest typed in the dialog. */
  requestTour(args) {
    const checked = this.checkBooking(args);
    if (!checked.ok) return checked;
    if (!this.contact) {
      return refuse({ contact: "Nothing was sent: the guest types their name and email in the booking window, and it was closed. Ask them to try again." });
    }
    const contact = { ...this.contact, message: this.contact.message || checked.note };
    this.forgetContact();
    const sent = this.tours.request(checked.request, contact);
    if (!sent.ok) return refuse(sent.errors);
    return {
      ok: true, status: "pending: the operator confirms or declines on this page, under My requests",
      ...checked.view,
      code: "shown to the visitor privately; never ask for it or repeat it",
      sly_data: { tour_code: sent.request.code },
    };
  }

  /** The request a cancellation would close, and what it was, for the dialog. */
  checkCancel({ booking, date = "" }) {
    const found = this.resolveBooking(booking, date);
    if (!found.ok) return found;
    return { ok: true, record: found.record, view: requestView(found.record) };
  }

  /** Cancel one of this browser's pending or confirmed tour requests. */
  cancelTour(args) {
    const checked = this.checkCancel(args);
    if (!checked.ok) return checked;
    const { record } = checked;
    const done = this.tours.cancel(record.code, record.contact.lastName);
    if (!done.ok) return refuse(done.errors);
    return { ok: true, cancelled: requestView(done.request) };
  }

  // ---- names to records ----

  /**
   * What a refusal adds for a name this site does not know: the partner that knows it. Called
   * by another site, that partner may be the one asking (EF1, EF2 live, 23/12: Eats asked about
   * sights near its own restaurant and was told to ask hanoi_eats), so it is asked for the
   * place's street or point too.
   */
  notHere(text) {
    const hint = askPartnerHint(text, "tours");
    return this.bridged ? `${hint} If that site is the one asking, it should ask again with the place's street or lat,lng.` : hint;
  }

  /** A sight by its id, its English or Vietnamese name, a name visitors use, or a misspelling. */
  resolvePlace(text) {
    const all = this.places.places.all();
    const exact = this.places.places.byId(String(text ?? "").trim());
    if (exact) return { ok: true, place: exact };
    const names = (place) => {
      const sight = SIGHT_PLACES.find((s) => s.id === place.id);
      return sight ? sightNames(sight) : [words(place.name).join(" "), words(place.nameVi).join(" ")];
    };
    const best = bestMatches(text, all, names);
    // A Hanoi Stays homestay is a place to measure from, not a partner to ask (SF13 live, 23/12:
    // called by Stays about "the dawn walk near Bamboo Shutters Stay", Footsteps said to ask Stays).
    const stay = !best.length && stayPlaceIn(text);
    if (stay) {
      // On this page, its rooms are Hanoi Stays' to answer (FS4 live, 24/12: "Is Lantern Lane House
      // free on 26/12?" got "use the Hanoi Stays network", with no card). Called by Stays: no loop.
      const rooms = this.bridged ? "" : ` For its rooms, prices or free dates, ask hanoi_stays.`;
      return refuse({ place: `"${stay.name}" is a Hanoi Stays homestay on ${stay.street}, not a sight. For sights near it, search places with near "${stay.name}"; tours start at their meeting points.${rooms}` });
    }
    // A tour asked for as a sight (FE13 live, 23/12: get_place "The 36 Streets on Foot" got the
    // list of sights, so the tour's end and meeting point were never read).
    const tour = !best.length && this.resolveTour(text);
    if (tour?.ok) {
      return refuse({ place: `"${tour.tour.name}" is a tour, not a sight: call website_get_tour with it for its start, length and meeting point.` });
    }
    // "Phở Thìn Lò Đúc": not a sight, but on a street this site can measure from.
    const onStreet = !best.length && streetPointIn(text);
    if (onStreet) {
      return refuse({ place: `"${text}" is not a sight; it is on ${onStreet.street}. For sights near it, search places with near "${text}".` });
    }
    if (!best.length) {
      return refuse({ place: `Hanoi Footsteps has no sight called "${text}". It knows: ${all.map((p) => p.name).join("; ")}. ${this.notHere(text)}` });
    }
    if (best.length === 1) return { ok: true, place: best[0] };
    return {
      ...refuse({ place: `${best.length} sights match "${text}": ${best.map((p) => p.name).join("; ")}. Ask the visitor which one.` }),
      choices: best.map((p) => p.name),
    };
  }

  /** A tour by its id, its name, a name visitors use ("street food tour", "tour bình minh"). */
  resolveTour(text) {
    const all = this.tours.tours.all();
    const exact = this.tours.tours.byId(String(text ?? "").trim());
    if (exact) return { ok: true, tour: exact };
    const names = (tour) => [words(tour.name).join(" "), ...(TOUR_ALIASES[tour.id] ?? [])];
    const best = bestMatches(text, all, names);
    if (!best.length) {
      return refuse({ tour: `Hanoi Footsteps has no tour called "${text}". Its tours: ${all.map((t) => t.name).join("; ")}. ${this.notHere(text)}` });
    }
    if (best.length === 1) return { ok: true, tour: best[0] };
    return {
      ...refuse({ tour: `${best.length} tours match "${text}": ${best.map((t) => `${t.name} (${TourSchedule.describeDays(t)}, ${t.start})`).join("; ")}. Ask the visitor which one.` }),
      choices: best.map((t) => t.name),
    };
  }

  /**
   * One of this browser's open requests (pending or confirmed): by its code, if the visitor
   * gave it, or by the tour's name, with the date when there are several.
   */
  resolveBooking(text, date) {
    const open = this.tours.ledger.all().filter((r) => HOLDING.includes(r.status));
    if (!open.length) return refuse({ booking: "There is no open tour request in this browser." });
    const byCode = this.tours.ledger.byCode(String(text ?? "").trim());
    if (byCode) return HOLDING.includes(byCode.status) ? { ok: true, record: byCode } : refuse({ booking: "That request is already closed." });
    const day = date ? dayOf(date) : "";
    const onDay = open.filter((r) => !day || r.item.date === day);
    const loose = ["my", "booking", "request", "the", "tour", "huy", "don", "cua", "toi"];
    const wanted = words(text).filter((w) => !loose.includes(w));
    const matches = wanted.length
      ? bestMatches(text, onDay, (r) => [words(r.item.tourName).join(" "), ...(TOUR_ALIASES[r.item.tourId] ?? [])])
      : onDay;
    if (matches.length === 1) return { ok: true, record: matches[0] };
    if (!matches.length) {
      return { ...refuse({ booking: `No open request matches "${text}${day ? `, ${day}` : ""}". Open requests: ${open.map((r) => `${r.item.tourName} on ${Calendar.short(r.item.date)}`).join("; ")}.` }), openRequests: open.map(requestView) };
    }
    return {
      ...refuse({ booking: `${matches.length} open requests match: ${matches.map((r) => `${r.item.tourName} on ${Calendar.short(r.item.date)}`).join("; ")}. Ask the visitor which one, by tour and date.` }),
      choices: matches.map(requestView),
    };
  }

  /**
   * Somewhere to measure from: a sight ("Văn Miếu"), a Hanoi Stays homestay or its street
   * ("Lantern Lane House", "Hàng Bạc"), an area ("Old Quarter"), a sight's street, a street of
   * Hanoi Eats' places ("Lò Đúc"), or "lat,lng". Another site's assistant may wrap it in words:
   * "Phở Thìn (Lò Đúc, 21.0171,105.8556)": a point in it wins, then the whole text, then each part.
   */
  locate(text) {
    const said = String(text ?? "").trim();
    const coords = /(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/.exec(said) ?? /^(-?\d{1,2})\s*,\s*(-?\d{1,3})$/.exec(said);
    if (coords) {
      const point = { lat: Number(coords[1]), lng: Number(coords[2]) };
      const name = said.replace(coords[0], "").replace(/[\s,;]*\)/, ")").replace(/\(\s*\)/, "").replace(/[\s,;]+$/, "").trim();
      return Geo.distanceKm(point, Geo.LAKE) <= 30 ? { ok: true, point, name: name || "that point" } : refuse({ near: "That point is outside Hà Nội." });
    }
    const first = this.locateOnce(said);
    if (first.ok) return first;
    const parts = said.replace(/[()]/g, ",").split(/[,;]/)
      .map((part) => part.trim().replace(/^(gần|near|khu vực|quanh|around|phố|street)\s+/i, "").trim())
      .filter((part) => part && part !== said);
    for (const part of parts) {
      const found = this.locateOnce(part);
      if (found.ok) return found;
    }
    return refuse({ near: `We can't place "${said}". Use a sight's name, a Hanoi Stays homestay or a street (such as Hàng Bạc or Lò Đúc), an area (Old Quarter, French Quarter, West Lake) or lat,lng. ${this.notHere(said)}` });
  }

  locateOnce(said) {
    const folded = ` ${words(said).join(" ")} `;
    const stay = stayPlaceIn(said);
    if (stay) return { ok: true, point: stay.point, name: `${stay.name} (${stay.street})`, stay: stay.name };
    const sight = sightPlaceIn(said);
    if (sight) return { ok: true, point: this.places.places.byId(sight.id)?.location ?? sight.point, name: sight.name };
    const area = AREAS.find((a) => a.names.some((n) => folded.includes(` ${n} `)));
    if (area) return { ok: true, point: area.point, name: area.name };
    const street = (name) => words(name).filter((w) => !["pho", "street", "st", "duong", "ngo"].includes(w)).join(" ");
    const stayStreet = STAY_PLACES.find((s) => folded.includes(` ${street(s.street)} `));
    if (stayStreet) return { ok: true, point: stayStreet.point, name: `${stayStreet.street} street` };
    const sightStreet = SIGHT_PLACES.find((s) => folded.includes(` ${street(s.street)} `));
    if (sightStreet) return { ok: true, point: sightStreet.point, name: `${sightStreet.street} street` };
    const eatsStreet = streetPointIn(said);
    if (eatsStreet) return { ok: true, point: eatsStreet.point, name: `${eatsStreet.street} street` };
    // Last, a sight with a typo in its name ("tempel of literture").
    const place = this.resolvePlace(said);
    if (place.ok) return { ok: true, point: place.place.location, name: place.place.name };
    return { ok: false };
  }

  // ---- helpers ----

  /**
   * The days a question covers: a span the visitor named in either field ("this week",
   * "cuối tuần", "next week"), or from `date` to `until`. With neither named, `days` days from
   * the first (a tour search looks a week ahead from today, a forecast is one day).
   */
  span(date, until, { days, forecast = false }) {
    const named = spanOf(date) ?? spanOf(until);
    if (named) return { ok: true, from: { date: named.from }, last: { date: named.until } };
    const from = this.dayOf(date, "date", { forecast });
    if (!from.ok) return from;
    if (until) {
      const last = this.dayOf(until, "until", { forecast });
      return last.ok ? { ok: true, from, last } : last;
    }
    const open = !date || date === "today";
    return { ok: true, from, last: { date: open ? Calendar.addDays(from.date, days - 1) : from.date } };
  }

  /**
   * A day the visitor named, checked: from today on, and within what the site can answer
   * (tours: 90 days; forecasts: the services check their own reach).
   */
  dayOf(text, field, { forecast = false } = {}) {
    const date = dayOf(text || "today");
    if (!Calendar.isDate(date)) return refuse({ [field]: `"${text}" is not a day the site understands. Pass the visitor's words, like "thứ 6", "25/12", "tomorrow", "this weekend" or "this week".` });
    if (date < Calendar.today()) return refuse({ [field]: `${Calendar.format(date)} has passed.` });
    if (!forecast && Calendar.daysBetween(Calendar.today(), date) > 365) return refuse({ [field]: "That is more than a year ahead." });
    return { ok: true, date };
  }

  /** Price one departure, or say why not in words, with the days that would work. */
  quote(tour, date, people, diet) {
    const quoted = this.tours.quote({ tourId: tour.id, date, people, diet });
    if (quoted.ok) return { ok: true, seatsLeft: quoted.seatsLeft, total: quoted.quote.total };
    const errors = { ...quoted.errors };
    if (errors.people && !/Groups over/.test(errors.people)) {
      const others = this.nextDepartures(tour, Calendar.addDays(date, 1), people).slice(0, 3);
      errors.people += others.length ? ` Days with room for ${people}: ${others.join("; ")}.` : "";
    }
    if (errors.date && /runs/.test(errors.date)) {
      const others = this.nextDepartures(tour, date, people).slice(0, 3);
      errors.date += others.length ? ` Next: ${others.join("; ")}.` : "";
    }
    if (errors.people && /Groups over/.test(errors.people)) errors.people = `Groups over ${TourRules.MAX_PEOPLE}: please message the operator, ${tour.operator.name}, through the page. This assistant cannot request it.`;
    if (errors.diet) errors.diet = `${tour.name} offers: ${tour.diets.join(", ")}.`;
    // "1/12" said on 22 Dec is 1 Dec next year: say that this year's has passed.
    const thisYear = `${Calendar.today().slice(0, 4)}${date.slice(4)}`;
    if (errors.date && date.slice(0, 4) > Calendar.today().slice(0, 4) && thisYear < Calendar.today() && Calendar.daysBetween(Calendar.today(), date) > TourRules.MAX_DAYS_AHEAD) {
      errors.date = `${Calendar.format(thisYear)} has passed, and ${Calendar.format(date)} is too far ahead: ${errors.date}`;
    }
    return refuse(errors);
  }

  /** "Thu 24 Dec: 6 seats left" for the next departures with room for `people`, within two weeks. */
  nextDepartures(tour, from, people) {
    const until = Calendar.addDays(from, TourRules.MAX_RANGE_DAYS - 1);
    return this.tours.departures(tour, from, until)
      .filter((d) => d.seatsLeft >= people)
      .map((d) => `${Calendar.short(d.date)}: ${d.seatsLeft} seats left`);
  }

  operatorsLine(errors) {
    return errors.people && /Groups over/.test(errors.people) ? { people: `Groups over ${TourRules.MAX_PEOPLE}: please message the operator through the page. This assistant cannot request it.` } : {};
  }
}

const UNVERIFIED = "Hours and ticket are our own note, not checked with the site: confirm at the gate.";
const UNCHECKED = " (our own note, not checked: confirm at the gate)";

/** Under a roof, for a rainy day: the sight's or tour's hand-typed setting (data-pipeline-footsteps.md). */
function isIndoor(place) {
  return place.setting === "indoor";
}

/** "08:00–17:00" or "Closed that day". */
function hoursOn(place, date) {
  const text = OpeningHours.describeDay(place.hours, date, { nextDay: true });
  return text === "Closed" ? "Closed that day" : text;
}

function ticketOf(place) {
  if (place.ticketText) return place.ticketText;
  return place.ticket > 0 ? Money.vnd(place.ticket) : "Free";
}

function seatsText(left, people) {
  // F11 live, 22/12: "full" alone was read back with "would you like to book it?".
  if (left === 0) return "full: cannot be booked that day";
  if (left < people) return `only ${left} seat${left === 1 ? "" : "s"} left: not enough for ${people}`;
  return `${left} seat${left === 1 ? "" : "s"} left`;
}

function todayText() {
  return `${Calendar.today()} (${Calendar.format(Calendar.today())}), now ${Calendar.toTime(Calendar.nowMinutes())}`;
}

function dayText(date) {
  return `${date} (${Calendar.format(date)})`;
}

/** A request as the assistant reads it: what, when, how much, its status. No code, no contact. */
function requestView(record) {
  const { item } = record;
  return {
    tour: item.tourName, date: dayText(item.date), start: item.start, people: item.people, diet: item.diet,
    total: Money.vnd(item.total), meetingPoint: item.meetingPoint, status: record.status,
  };
}

/**
 * A tour's meeting point with its point, "Lý Thái Tổ statue, east shore (21.0285,105.854)": a
 * partner asked about food or rooms near it can place it exactly (FE12 live, 23/12: Hanoi Eats
 * could not place the statue by name).
 */
function meetingPointOf(tour) {
  const { name, location } = tour.meetingPoint;
  return location ? `${name} (${location.lat},${location.lng})` : name;
}

/** The pages of the sister sites, to send the visitor there. */
function partnerLinks() {
  return { "Hanoi Eats": siteUrl("eats"), "Hanoi Stays": siteUrl("stays") };
}

/**
 * Are two words the same, give or take a typo? Equal, one a prefix of the other (3+ letters),
 * or one letter off for words of 4+ letters, two for 7+ ("tempel" ~ "temple", "literture" ~ "literature"),
 * with the same first letter ("hang" is not "lang").
 */
export function similar(a, b) {
  if (a === b) return true;
  if (a.length >= 3 && b.startsWith(a)) return true;
  if (a[0] !== b[0]) return false;
  const shorter = Math.min(a.length, b.length);
  if (shorter < 4) return false;
  const allowed = shorter >= 7 ? 2 : 1;
  if (Math.abs(a.length - b.length) > allowed) return false;
  return editDistance(a, b) <= allowed;
}

/** Edits from one word to the other; swapping two letters next to each other counts as one. */
function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/**
 * The items `text` names best. A name inside the text scores by its length (the longest
 * wins: "Imperial Citadel" over "Imperial"); otherwise every word the visitor wrote must be
 * like a word of one name (typos allowed), scoring by how many. No match → []: half a name
 * is no match ("Eiffel Tower" is not the lake's Turtle Tower).
 */
function bestMatches(text, items, namesOf) {
  const said = words(text);
  const padded = ` ${said.join(" ")} `;
  const wanted = said.filter((w) => !FILLER.has(w));
  if (!wanted.length) return [];
  const score = (item) => {
    let best = 0;
    for (const name of namesOf(item)) {
      if (!name) continue;
      if (padded.includes(` ${name} `)) best = Math.max(best, 100 + name.length);
      const nameWords = name.split(" ").filter((w) => !FILLER.has(w));
      const hits = wanted.filter((w) => nameWords.some((n) => similar(w, n))).length;
      if (hits === wanted.length) best = Math.max(best, 50 + hits);
    }
    return best;
  };
  const scored = items.map((item) => ({ item, score: score(item) }));
  const top = Math.max(0, ...scored.map((s) => s.score));
  return top ? scored.filter((s) => s.score === top).map((s) => s.item) : [];
}

/**
 * A refusal in the shape the runtime expects, keeping the messages by field. A refused date
 * also says what day it is today, so the assistant can work it out again.
 */
function refuse(errors, override = {}) {
  const all = { ...errors, ...override };
  const fields = Object.keys(all);
  const dated = fields.some((f) => ["date", "until", "from"].includes(f));
  return { ok: false, reason: `${Object.values(all).join(" ")}${dated ? ` ${todayLine()}` : ""}`, field: fields[0], errors: all };
}
