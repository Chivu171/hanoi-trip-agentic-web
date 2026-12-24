import { PartnerLedger } from "../core/partner-ledger.js";

/**
 * The trip board's part in the chat (docs/cruse-trip-board.md 5 and 6): the page's ledger of
 * partner answers listens to the engine, New chat empties it, and a board that the assistant
 * changed after the page checked it gets one line under it. The runtime's widget itself is
 * never edited or hidden.
 *
 * @param doc  the page's document
 * @param engine  the runtime's engine (its trace bus carries the partners' answers)
 * @param site  {name, network} of this page
 * @return the page's PartnerLedger
 */
export function startBoardChat(doc, engine, site) {
  const ledger = PartnerLedger.page.attach(engine.trace, site.network);
  doc.querySelector("#ns-newchat")?.addEventListener("click", () => ledger.clear());
  const list = doc.querySelector("#ns-msgs");
  let changed = 0;
  ledger.onChanged = () => { changed += 1; };
  // The proposal is noted before the widget is drawn: add the line once the board shows.
  if (list && typeof MutationObserver !== "undefined") {
    new MutationObserver(() => {
      if (!changed) return;
      const boards = [...list.querySelectorAll('.ns-presentation [data-component-id="trip-board"]')]
        .map((el) => el.closest(".ns-presentation")).filter((p) => !p.dataset.boardNoted);
      for (const board of boards.slice(-changed)) {
        board.dataset.boardNoted = "1";
        const note = doc.createElement("div");
        note.className = "ns-msg bot ns-private-note board-changed";
        note.textContent = `This board was changed after ${site.name} checked it. Ask again for a checked board.`;
        board.after(note);
      }
      changed = 0;
    }).observe(list, { childList: true });
  }
  return ledger;
}
