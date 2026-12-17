import { el } from "../shared/ui/dom.js";
import { Calendar } from "../shared/core/calendar.js";
import { LANDMARKS, landmark } from "../domain/landmarks.js";
import { inHanoi } from "../shared/ui/locator.js";

const HERE = "here";
const ME = "me";
const FIRST_TIME = 6 * 60;
const LAST_TIME = 23 * 60 + 30;

/**
 * The Where / When bar. Where is a landmark, "Near me" (the visitor's own position, asked
 * from the browser through `locate`), or, when another site linked here with ?near=lat,lng,
 * "where you'll be". When is a date and an optional time. It only reads and reports the
 * guest's choice: no filtering here. `status` (one line or a list) shows what happened to "Near me".
 */
export class EatsSearchBar {
  constructor({ form, where, date, time, status = null }, params = new URLSearchParams(), { locate = null } = {}) {
    this.where = where;
    this.date = date;
    this.time = time;
    this.here = EatsSearchBar.parseNear(params.get("near"));
    this.status = status;
    this.locate = locate;
    this.me = null;
    this.listeners = new Set();

    where.replaceChildren(
      ...(locate ? [el("option", { value: ME }, "📍 Near me")] : []),
      ...(this.here ? [el("option", { value: HERE }, "Where you'll be")] : []),
      ...LANDMARKS.map((l) => el("option", { value: l.id }, l.name)));
    const today = Calendar.today();
    date.min = today;
    date.value = Calendar.isDate(params.get("date")) && params.get("date") >= today ? params.get("date") : today;
    time.replaceChildren(el("option", { value: "" }, "Now"), ...EatsSearchBar.times().map((t) => el("option", { value: t }, t)));
    if (Calendar.isTime(params.get("time"))) time.value = params.get("time");
    where.value = this.here ? HERE : LANDMARKS[0].id;
    this.lastPlace = where.value;
    this.labelTimes();

    const emit = () => { this.labelTimes(); for (const listener of this.listeners) listener(this.value()); };
    this.emit = emit;
    where.addEventListener("change", () => (where.value === ME ? this.findMe() : this.placeChosen()));
    for (const control of [date, time]) control.addEventListener("change", emit);
    form.addEventListener("submit", (event) => { event.preventDefault(); emit(); });
  }

  /** Use the visitor's own position (asks the browser). Back to the last place if it can't. */
  async findMe() {
    this.where.value = ME;
    this.say("Finding you…");
    try {
      const point = await this.locate();
      if (!inHanoi(point)) throw new Error("You seem to be outside Hà Nội, so walks are measured from the place picked instead.");
      this.me = point;
      this.say(point.accuracy > 500 ? `Found you, to within about ${(point.accuracy / 1000).toFixed(1)} km.` : "Found you. Walks are measured from where you are.");
      this.emit();
    } catch (error) {
      this.where.value = this.lastPlace;
      this.say(error.message);
    }
  }

  placeChosen() {
    this.lastPlace = this.where.value;
    this.say("");
    this.emit();
  }

  say(text) {
    for (const line of [this.status].flat().filter(Boolean)) line.textContent = text;
  }

  /** "21.03,105.85" → {lat, lng}, only for points in or near Hà Nội. */
  static parseNear(text) {
    const [lat, lng] = String(text || "").split(",").map(Number);
    return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat - 21) < 1 && Math.abs(lng - 105.8) < 1 ? { lat, lng } : null;
  }

  static times() {
    const times = [];
    for (let m = FIRST_TIME; m <= LAST_TIME; m += 30) times.push(Calendar.toTime(m));
    return times;
  }

  /**
   * How to say the time asked for: "now", "at 19:00", "on Sat 12 Dec", "at 19:00 on Sat 12 Dec".
   * `brief` drops the day when there is a time (for tags, where the heading already says the day).
   */
  static describeWhen(at, { brief = false } = {}) {
    if (!at) return "now";
    if (brief && at.time) return `at ${at.time}`;
    const day = at.date === Calendar.today() ? "" : `on ${Calendar.short(at.date)}`;
    return [at.time ? `at ${at.time}` : "", day].filter(Boolean).join(" ");
  }

  /** {near: {lat, lng}, nearName, me: null | {lat, lng}, at: null | {date, time}, date, time} */
  value() {
    const today = Calendar.today();
    const date = Calendar.isDate(this.date.value) && this.date.value >= today ? this.date.value : today;
    const time = this.time.value;
    const at = time ? { date, time } : date === today ? null : { date, time: "" };
    const me = this.where.value === ME && this.me ? this.me : null;
    const place = me ? { ...me, name: "you" }
      : this.where.value === HERE && this.here ? { ...this.here, name: "where you'll be" }
        : landmark(this.where.value);
    return { near: { lat: place.lat, lng: place.lng }, nearName: place.name, me, at, date, time };
  }

  onChange(listener) {
    this.listeners.add(listener);
  }

  /** "Now" only makes sense today; another day it means "any time". */
  labelTimes() {
    this.time.options[0].textContent = this.date.value === Calendar.today() ? "Now" : "Any time";
  }
}
