import { el } from "./dom.js";

function field(id, label, input) {
  return el("div", { class: "field" }, el("label", { for: id }, label), input);
}

/** The guest's contact fields, the same on every request form. */
export function contactFields(prefix, { messageLabel = "Message to the host (optional)", messageHint = "" } = {}) {
  const id = (name) => `${prefix}-${name}`;
  return el("fieldset", { class: "contact" },
    el("legend", {}, "Your details"),
    el("div", { class: "field-row" },
      field(id("firstName"), "First name", el("input", { id: id("firstName"), name: "firstName", autocomplete: "given-name", maxlength: "60", required: true })),
      field(id("lastName"), "Last name", el("input", { id: id("lastName"), name: "lastName", autocomplete: "family-name", maxlength: "60", required: true }))),
    el("div", { class: "field-row" },
      field(id("email"), "Email", el("input", { id: id("email"), name: "email", type: "email", autocomplete: "email", maxlength: "120", required: true })),
      field(id("phone"), "Phone or WhatsApp (optional)", el("input", { id: id("phone"), name: "phone", type: "tel", autocomplete: "tel", maxlength: "24", placeholder: "+44 7700 900123" }))),
    field(id("message"), messageLabel, el("textarea", { id: id("message"), name: "message", rows: "2", maxlength: "500", placeholder: messageHint })));
}
