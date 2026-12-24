/**
 * Chat tables on a phone (shared/css/base.css, max-width 600px): each row becomes a small block,
 * so each cell needs its column's name. The runtime draws the tables (runtime/cruse-render.js,
 * never edited); this puts the head's words on the cells as data-label, once per table. A table
 * whose first column is "#" (the trip board) is marked ns-numbered. Look only: no text changes.
 *
 * @param list  the chat's message list (#ns-msgs)
 */
export function labelChatTables(list) {
  if (!list || typeof MutationObserver === "undefined") return;
  const label = () => {
    for (const table of list.querySelectorAll("table:not([data-labelled])")) {
      table.dataset.labelled = "1";
      const heads = [...table.querySelectorAll("thead th")].map((th) => th.textContent.trim());
      if (heads[0] === "#") table.classList.add("ns-numbered");
      for (const row of table.querySelectorAll("tbody tr")) {
        [...row.children].forEach((cell, i) => { if (heads[i]) cell.dataset.label = heads[i]; });
      }
    }
  };
  new MutationObserver(label).observe(list, { childList: true, subtree: true });
  label();
}
