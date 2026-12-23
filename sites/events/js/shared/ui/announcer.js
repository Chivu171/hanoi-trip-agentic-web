/** Tells screen reader users what just changed, through one polite live region. */
export class Announcer {
  constructor(doc) {
    this.region = doc.createElement("p");
    this.region.className = "visually-hidden";
    this.region.setAttribute("role", "status");
    this.region.setAttribute("aria-live", "polite");
    doc.body.append(this.region);
  }

  say(message) {
    this.region.textContent = "";
    // A fresh text node makes screen readers repeat a message even if it is the same.
    requestAnimationFrame(() => { this.region.textContent = message; });
  }
}
