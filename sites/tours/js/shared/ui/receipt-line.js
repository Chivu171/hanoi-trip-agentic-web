/**
 * After a press on a board button (docs/cruse-trip-board.md 9), the runtime shows the raw receipt:
 * "<ref>: succeeded" and the whole JSON result. This puts one line in the page's words in its
 * place, for this page's own dialog actions only; anything it does not recognise stays as the
 * runtime wrote it. Look only: the receipt itself, and what the model reads next, do not change.
 */

const RECEIPT = /^(\S+)#([\w-]+): (\w+)\n([\s\S]+)$/;

/**
 * The line for one receipt bubble's text, or null to leave it alone.
 *
 * :param text: The bubble's text.
 * :param base: This page's network address, "<origin>/<network>".
 * :param lines: {action: (result) => line} for this page's dialog actions.
 */
export function receiptLine(text, base, lines) {
  const m = RECEIPT.exec(String(text ?? ""));
  if (!m || m[1] !== base || !Object.hasOwn(lines, m[2]) || m[3] !== "succeeded") return null;
  let result;
  try { result = JSON.parse(m[4]); } catch { return null; }
  if (result?.ok === false) return `Nothing changed: ${String(result.reason ?? "the site refused it").slice(0, 300)}`;
  try { return lines[m[2]](result) || null; } catch { return null; }
}

/**
 * Watch the chat and swap each of this page's receipt bubbles for its line.
 *
 * :param list: The chat's message list (#ns-msgs).
 * :param base: This page's network address, "<origin>/<network>".
 * :param lines: {action: (result) => line}.
 */
export function tidyReceipts(list, base, lines) {
  if (!list || typeof MutationObserver === "undefined") return;
  new MutationObserver((changes) => {
    for (const change of changes) for (const node of change.addedNodes) {
      if (!(node instanceof HTMLElement) || !node.matches(".ns-msg.bot")) continue;
      // The runtime adds the bubble empty and fills it next: look once it has text.
      queueMicrotask(() => {
        const line = receiptLine(node.textContent, base, lines);
        if (!line) return;
        node.textContent = line;
        node.classList.add("receipt-line");
      });
    }
  }).observe(list, { childList: true });
}
