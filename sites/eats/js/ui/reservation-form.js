import { el } from "../shared/ui/dom.js";
import { Calendar } from "../shared/core/calendar.js";
import { firstError } from "../shared/core/result.js";
import { readForm, showErrors } from "../shared/ui/forms.js";
import { contactFields } from "../shared/ui/contact-fields.js";

/**
 * Table request form: pick a date and party size, tap a free time, add contact details.
 * Starts from the date and party size the page was opened with.
 */
export class ReservationForm {
  constructor({ service, eatery, date, people, onSent }) {
    this.service = service;
    this.eatery = eatery;
    this.onSent = onSent;
    this.time = "";
    const day = this.firstFreeDay(Calendar.isDate(date) && date >= Calendar.today() ? date : Calendar.today(), people);
    this.timesBox = el("div", { class: "time-grid", "aria-live": "polite" });
    this.picked = el("p", { class: "picked-time" }, "Pick a time above.");
    this.form = el("form", { class: "request-form", novalidate: true, onsubmit: (e) => this.submit(e) },
      el("fieldset", { onchange: () => this.showTimes() },
        el("legend", {}, "When"),
        el("div", { class: "field-row" },
          el("div", { class: "field" }, el("label", { for: "res-date" }, "Date"), el("input", { id: "res-date", name: "date", type: "date", min: Calendar.today(), value: day })),
          el("div", { class: "field" }, el("label", { for: "res-people" }, "People"),
            el("select", { id: "res-people", name: "people" }, Array.from({ length: eatery.reservations.maxParty }, (_, i) => i + 1).map((n) => el("option", { selected: n === people }, String(n))))))),
      this.timesBox,
      this.picked,
      contactFields("res", { messageLabel: "Allergies or notes (optional)", messageHint: "No peanuts, a high chair, a birthday…" }),
      el("p", { class: "note" }, "The restaurant confirms your table, usually within the hour. Cancelling is always free."),
      el("button", { type: "submit", class: "button wide" }, "Request table"));
    this.showTimes();
  }

  /** The wanted day if it still has a free time, else the next one within a week (e.g. tonight is over). */
  firstFreeDay(wanted, people) {
    for (let i = 0; i < 7; i += 1) {
      const day = Calendar.addDays(wanted, i);
      const found = this.service.availableTimes({ eateryId: this.eatery.id, date: day, people });
      if (found.ok && found.times.some((t) => t.free)) return day;
    }
    return wanted;
  }

  request() {
    const data = readForm(this.form);
    return { eateryId: this.eatery.id, date: data.date, people: Number(data.people), time: this.time };
  }

  showTimes() {
    const result = this.service.availableTimes(this.request());
    if (!result.ok) {
      this.timesBox.replaceChildren(el("p", { class: "field-error" }, firstError(result)));
      return;
    }
    if (!result.times.length) {
      this.timesBox.replaceChildren(el("p", { class: "muted" }, "No more seatings that day. Try another date."));
      return;
    }
    if (!result.times.some((t) => t.time === this.time && t.free)) this.pick("");
    this.timesBox.replaceChildren(...result.times.map((t) => el("button", {
      type: "button", class: `time-chip${t.time === this.time ? " picked" : ""}`, disabled: !t.free,
      "aria-pressed": String(t.time === this.time), "aria-label": `${t.time}${t.free ? "" : ", fully booked"}`,
      onclick: () => { this.pick(t.time); this.showTimes(); },
    }, t.time)));
  }

  pick(time) {
    this.time = time;
    this.picked.textContent = time ? `Table at ${time}` : "Pick a time above.";
  }

  submit(event) {
    event.preventDefault();
    const result = this.service.request(this.request(), readForm(this.form));
    showErrors(this.form, result.ok ? {} : result.errors);
    if (result.ok) this.onSent(result.request);
  }
}
