import { el } from "./dom.js";

/**
 * A side panel for details, built on <dialog> so focus, Escape and the backdrop work
 * the way people expect. One drawer per page; open() replaces what it shows.
 */
export class Drawer {
  constructor(doc) {
    this.title = el("h2", { id: "drawer-title" });
    this.body = el("div", { class: "drawer-body" });
    this.dialog = el("dialog", { class: "drawer", "aria-labelledby": "drawer-title" },
      el("header", { class: "drawer-head" },
        this.title,
        el("button", { type: "button", class: "icon-button", "aria-label": "Close", onclick: () => this.close() }, "✕")),
      this.body);
    // A click on the backdrop (the dialog itself, outside the panel) closes it.
    this.dialog.addEventListener("click", (event) => { if (event.target === this.dialog) this.close(); });
    this.closeListeners = new Set();
    this.dialog.addEventListener("close", () => { for (const listener of this.closeListeners) listener(); });
    doc.body.append(this.dialog);
  }

  open(title, ...content) {
    this.title.textContent = title;
    this.body.replaceChildren(...content);
    if (!this.dialog.open) this.dialog.showModal();
    this.body.scrollTop = 0;
  }

  close() {
    if (this.dialog.open) this.dialog.close();
  }

  onClose(listener) {
    this.closeListeners.add(listener);
  }
}
