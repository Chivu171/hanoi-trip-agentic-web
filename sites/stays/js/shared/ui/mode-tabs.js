/**
 * Tabs that switch the browse area between modes (e.g. places and tours). Each tab is a
 * <button data-mode="..."> and shows the panel with the same data-mode.
 */
export class ModeTabs {
  constructor(tabList, panels, initial) {
    this.tabs = [...tabList.querySelectorAll("[data-mode]")];
    this.panels = panels;
    this.listeners = new Set();
    tabList.setAttribute("role", "tablist");
    for (const tab of this.tabs) {
      tab.setAttribute("role", "tab");
      tab.addEventListener("click", () => this.select(tab.dataset.mode));
    }
    this.select(initial, { quiet: true });
  }

  select(mode, { quiet = false } = {}) {
    this.mode = mode;
    for (const tab of this.tabs) tab.setAttribute("aria-selected", String(tab.dataset.mode === mode));
    for (const panel of this.panels) panel.hidden = panel.dataset.mode !== mode;
    if (!quiet) for (const listener of this.listeners) listener(mode);
  }

  onChange(listener) {
    this.listeners.add(listener);
  }
}
