import { el } from "./dom.js";

/** A form's named fields as a plain object. Checkboxes sharing a name become a list. */
export function readForm(form) {
  const data = {};
  for (const control of form.elements) {
    if (!control.name || control.disabled) continue;
    if (control.type === "checkbox") {
      if (!Array.isArray(data[control.name])) data[control.name] = [];
      if (control.checked) data[control.name].push(control.value);
    } else {
      data[control.name] = control.value.trim();
    }
  }
  return data;
}

export function clearErrors(form) {
  for (const note of form.querySelectorAll(".field-error")) note.remove();
  for (const control of form.querySelectorAll("[aria-invalid]")) control.removeAttribute("aria-invalid");
}

/**
 * Show each message under its field (matched by name) and focus the first one.
 * Messages for fields the form doesn't have go above the submit button.
 */
export function showErrors(form, errors = {}) {
  clearErrors(form);
  let first = null;
  for (const [field, message] of Object.entries(errors)) {
    const control = form.querySelector(`[name="${CSS.escape(field)}"]:not([type="hidden"])`);
    const note = el("p", { class: "field-error", role: "alert" }, message);
    if (control) {
      control.setAttribute("aria-invalid", "true");
      (control.closest(".field") || control.parentElement).append(note);
      first = first || control;
    } else {
      const submit = form.querySelector('[type="submit"]');
      submit ? submit.before(note) : form.append(note);
    }
  }
  if (first) first.focus();
}
