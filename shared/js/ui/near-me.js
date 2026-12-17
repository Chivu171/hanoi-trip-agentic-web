import { locate as browserLocate, inHanoi } from "./locator.js";

/**
 * A "📍 Near me" button: the first press asks the browser where the visitor is, the next one
 * turns it off. `note` says what happened (finding, found, or why not). onChange(point | null).
 */
export class NearMe {
  constructor(button, { note = null, locate = browserLocate, onChange = () => {} }) {
    this.button = button;
    this.note = note;
    this.locate = locate;
    this.onChange = onChange;
    this.point = null;
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => this.toggle());
  }

  async toggle() {
    if (this.point) return this.set(null, "");
    this.say("Finding you…");
    try {
      const point = await this.locate();
      if (!inHanoi(point)) throw new Error("You seem to be outside Hà Nội, so distances stay measured from Hoàn Kiếm Lake.");
      this.set(point, "Found you. Distances are from where you are; press Near me again to turn it off.");
    } catch (error) {
      this.say(error.message);
    }
  }

  set(point, text) {
    this.point = point;
    this.button.setAttribute("aria-pressed", String(Boolean(point)));
    this.say(text);
    this.onChange(point);
  }

  say(text) {
    if (this.note) this.note.textContent = text;
  }
}
