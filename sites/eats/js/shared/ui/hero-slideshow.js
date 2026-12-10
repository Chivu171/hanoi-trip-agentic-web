import { el } from "./dom.js";
import { photoCredit } from "./photos.js";

/**
 * Background photos for a hero that fade from one to the next, with a slow zoom. Keeps the
 * credit line in step with the photo showing. Stays on the first photo for people who ask
 * for less motion, and doesn't change while the tab is hidden.
 */
export class HeroSlideshow {
  constructor(stage, photos, { credit = null, interval = 7000, win = globalThis.window } = {}) {
    this.photos = photos;
    this.credit = credit;
    this.index = 0;
    this.slides = photos.map((photo, i) => el("div", {
      class: `hero-slide${i === 0 ? " is-active" : ""}`, "aria-hidden": "true",
      style: `background-image:url("${photo.src}")`,
    }));
    stage.replaceChildren(...this.slides);
    this.showCredit();
    const still = win?.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!still && photos.length > 1) {
      this.timer = setInterval(() => { if (!win.document?.hidden) this.next(); }, interval);
    }
  }

  next() {
    this.show((this.index + 1) % this.slides.length);
  }

  show(index) {
    this.slides[this.index]?.classList.remove("is-active");
    this.index = index;
    this.slides[index]?.classList.add("is-active");
    this.showCredit();
  }

  showCredit() {
    const photo = this.photos[this.index];
    if (this.credit && photo) this.credit.replaceChildren(photoCredit(photo));
  }

  stop() {
    clearInterval(this.timer);
  }
}
