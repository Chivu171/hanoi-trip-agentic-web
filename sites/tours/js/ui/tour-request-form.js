import { el } from "../shared/ui/dom.js";
import { Calendar } from "../shared/core/calendar.js";
import { firstError } from "../shared/core/result.js";
import { readForm, showErrors } from "../shared/ui/forms.js";
import { contactFields } from "../shared/ui/contact-fields.js";
import { quoteTable } from "../shared/ui/quote-table.js";

/** The request form in a tour's panel: date, people, diet, a live price and contact details. */
export class TourRequestForm {
  constructor({ service, tour, departures, people, onSent }) {
    this.service = service;
    this.tour = tour;
    this.onSent = onSent;
    const first = departures.find((d) => d.seatsLeft >= people) || departures[0];
    this.quoteBox = el("div", { class: "quote", "aria-live": "polite" });
    this.form = el("form", { class: "request-form", novalidate: true, onsubmit: (e) => this.submit(e), onchange: () => this.updateQuote() },
      el("fieldset", {},
        el("legend", {}, "Your tour"),
        el("div", { class: "field-row" },
          el("div", { class: "field" }, el("label", { for: "req-date" }, "Date"),
            el("select", { id: "req-date", name: "date" }, departures.map((d) => el("option", { value: d.date, selected: d === first, disabled: d.seatsLeft === 0 },
              `${Calendar.short(d.date)} · ${d.seatsLeft ? `${d.seatsLeft} seats left` : "full"}`)))),
          el("div", { class: "field" }, el("label", { for: "req-people" }, "People"),
            el("select", { id: "req-people", name: "people" }, [1, 2, 3, 4, 5, 6, 7, 8].map((n) => el("option", { selected: n === people }, String(n))))),
          tour.diets.length > 1
            ? el("div", { class: "field" }, el("label", { for: "req-diet" }, "Diet"), el("select", { id: "req-diet", name: "diet" }, tour.diets.map((d) => el("option", {}, d))))
            : null)),
      this.quoteBox,
      contactFields("req", { messageLabel: "Message to the guide (optional)", messageHint: "Allergies, mobility, where you're staying…" }),
      el("p", { class: "note" }, `${tour.operator.name} confirms seats, usually within the hour. Pay your guide on the day. Free cancellation until the day before.`),
      el("button", { type: "submit", class: "button wide" }, "Send request"));
    this.updateQuote();
  }

  request() {
    const data = readForm(this.form);
    return { tourId: this.tour.id, date: data.date, people: Number(data.people), diet: data.diet || this.tour.diets[0] };
  }

  updateQuote() {
    const result = this.service.quote(this.request());
    this.quoteBox.replaceChildren(result.ok ? quoteTable(result.quote) : el("p", { class: "field-error" }, firstError(result)));
  }

  /** Pick a date from outside the form (the departure chips). */
  chooseDate(date) {
    this.form.elements.date.value = date;
    this.updateQuote();
  }

  submit(event) {
    event.preventDefault();
    const result = this.service.request(this.request(), readForm(this.form));
    showErrors(this.form, result.ok ? {} : result.errors);
    if (result.ok) this.onSent(result.request);
  }
}
