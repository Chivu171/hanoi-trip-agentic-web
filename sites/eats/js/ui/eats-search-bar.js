import { el } from "../shared/ui/dom.js";
import { Calendar } from "../shared/core/calendar.js";
import { LANDMARKS, landmark } from "../domain/landmarks.js";

const HERE = "here";
const FIRST_TIME = 6 * 60;
const LAST_TIME = 23 * 60 + 30;

/**
 * The Where / When / People bar. Where is a landmark (or, when another site linked here
 * with ?near=lat,lng, "where you'll be"); When is a date and an optional time; People is
 * the party size. It only reads and reports the guest's choice: no filtering here.
 */
export class EatsSearchBar {
  constructor({ form, where, date, time, people }, params = new URLSearchParams()) {
    this.where = where;
    this.date = date;
    this.time = time;
    this.people = people;
    this.here = EatsSearchBar.parseNear(params.get("near"));
    this.listeners = new Set();

    where.replaceChildren(
      ...(this.here ? [el("option", { value: HERE }, "Where you'll be")] : []),
      ...LANDMARKS.map((l) => el("option", { value: l.id }, l.name)));
    const today = Calendar.today();
    date.min = today;
    date.value = Calendar.isDate(params.get("date")) && params.get("date") >= today ? params.get("date") : today;
    time.replaceChildren(el("option", { value: "" }, "Now"), ...EatsSearchBar.times().map((t) => el("option", { value: t }, t)));
    if (Calendar.isTime(params.get("time"))) time.value = params.get("time");
    people.replaceChildren(...Array.from({ length: 10 }, (_, i) => el("option", { value: String(i + 1) }, i ? `${i + 1} people` : "1 person")));
    people.value = String(Math.min(10, Math.max(1, Number(params.get("people")) || 2)));
    this.labelTimes();

    const emit = () => { this.labelTimes(); for (const listener of this.listeners) listener(this.value()); };
    for (const control of [where, date, time, people]) control.addEventListener("change", emit);
    form.addEventListener("submit", (event) => { event.preventDefault(); emit(); });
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

  /** {near: {lat, lng}, nearName, at: null | {date, time}, date, people} */
  value() {
    const today = Calendar.today();
    const date = Calendar.isDate(this.date.value) && this.date.value >= today ? this.date.value : today;
    const time = this.time.value;
    const at = time ? { date, time } : date === today ? null : { date, time: "" };
    const place = this.where.value === HERE && this.here ? { ...this.here, name: "where you'll be" } : landmark(this.where.value);
    return { near: { lat: place.lat, lng: place.lng }, nearName: place.name, at, date, people: Number(this.people.value) };
  }

  onChange(listener) {
    this.listeners.add(listener);
  }

  /** "Now" only makes sense today; another day it means "any time". */
  labelTimes() {
    this.time.options[0].textContent = this.date.value === Calendar.today() ? "Now" : "Any time";
  }
}
