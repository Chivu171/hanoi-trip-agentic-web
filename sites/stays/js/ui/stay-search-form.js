import { Calendar } from "../shared/core/calendar.js";
import { readForm, showErrors, clearErrors } from "../shared/ui/forms.js";

/**
 * The dates-and-guests bar at the top. Reads the stay the guest wants and tells listeners
 * when it changes. Starts from ?checkIn=&checkOut=&guests= when another site links here.
 */
export class StaySearchForm {
  constructor(form, params = new URLSearchParams()) {
    this.form = form;
    this.listeners = new Set();
    const today = Calendar.today();
    for (const input of form.querySelectorAll('input[type="date"]')) input.min = today;
    const friday = Calendar.nextWeekday(5, Calendar.addDays(today, 1));
    const checkIn = Calendar.isDate(params.get("checkIn")) ? params.get("checkIn") : friday;
    const checkOut = Calendar.isDate(params.get("checkOut")) ? params.get("checkOut") : Calendar.addDays(checkIn, 2);
    this.set({ checkIn, checkOut, guests: Number(params.get("guests")) || 2 });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.emit();
    });
    form.addEventListener("change", (event) => {
      // Keep check-out after check-in when the guest moves check-in forward.
      if (event.target.name === "checkIn" && form.elements.checkOut.value <= form.elements.checkIn.value && Calendar.isDate(form.elements.checkIn.value)) {
        form.elements.checkOut.value = Calendar.addDays(form.elements.checkIn.value, 1);
      }
      this.emit();
    });
  }

  value() {
    const data = readForm(this.form);
    return { checkIn: data.checkIn, checkOut: data.checkOut, guests: Number(data.guests) };
  }

  set({ checkIn, checkOut, guests }) {
    this.form.elements.checkIn.value = checkIn;
    this.form.elements.checkOut.value = checkOut;
    this.form.elements.guests.value = String(Math.min(Math.max(guests, 1), 6));
  }

  showErrors(errors) {
    if (errors) showErrors(this.form, errors);
    else clearErrors(this.form);
  }

  onChange(listener) {
    this.listeners.add(listener);
  }

  emit() {
    for (const listener of this.listeners) listener(this.value());
  }
}
