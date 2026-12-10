import { el } from "./dom.js";

/**
 * A row of toggle chips. Single choice by default; {multiple: true} for any number.
 * Options: [{value, label}]. value() is a string, or a list when multiple.
 */
export class ChipGroup {
  constructor(container, options, { multiple = false, selected = [], label = "" } = {}) {
    this.multiple = multiple;
    this.selected = new Set(selected);
    this.listeners = new Set();
    this.buttons = options.map((option) => el("button", {
      type: "button",
      class: "chip-toggle",
      "aria-pressed": String(this.selected.has(option.value)),
      dataset: { value: option.value },
      onclick: () => this.toggle(option.value),
    }, option.label));
    container.replaceChildren(...this.buttons);
    container.setAttribute("role", "group");
    if (label) container.setAttribute("aria-label", label);
  }

  toggle(value) {
    if (this.multiple) {
      if (this.selected.has(value)) this.selected.delete(value);
      else this.selected.add(value);
    } else {
      this.selected = new Set([value]);
    }
    for (const button of this.buttons) button.setAttribute("aria-pressed", String(this.selected.has(button.dataset.value)));
    for (const listener of this.listeners) listener(this.value());
  }

  value() {
    return this.multiple ? [...this.selected] : ([...this.selected][0] ?? "");
  }

  onChange(listener) {
    this.listeners.add(listener);
  }
}
