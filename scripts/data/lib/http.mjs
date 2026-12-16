/**
 * Polite HTTP for the data pipeline: one request at a time, a generic User-Agent (never any
 * personal details), and retries with a growing wait when a server is busy.
 */

export const USER_AGENT = "HanoiTripDataPipeline/0.1 (static travel demo; one request at a time)";
const BUSY = new Set([429, 500, 502, 503, 504]);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Fetch `url` and return its body as text once `accept(text, response)` says it is good.
 * Busy answers and rejected bodies are retried after `waits` (ms), then the error is thrown.
 */
export async function fetchText(url, { method = "GET", body, headers = {}, accept = () => true, waits = [5000, 15000, 45000], log = () => {}, fetchImpl = globalThis.fetch } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= waits.length; attempt++) {
    if (attempt > 0) {
      log(`  waiting ${waits[attempt - 1] / 1000}s before retry ${attempt}…`);
      await sleep(waits[attempt - 1]);
    }
    let response, text;
    try {
      response = await fetchImpl(url, { method, body, headers: { "User-Agent": USER_AGENT, ...headers }, signal: AbortSignal.timeout(180000) });
      text = await response.text();
    } catch (error) {
      lastError = error; // network error or timeout: worth another try
      log(`  ${url} → ${error.message}`);
      continue;
    }
    if (response.ok && accept(text)) return text;
    const snippet = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
    lastError = new Error(`${url} → HTTP ${response.status}: ${snippet}`);
    log(`  ${lastError.message}`);
    if (!response.ok && !BUSY.has(response.status)) throw lastError; // 4xx: retrying will not help
  }
  throw lastError;
}

/** True when `text` parses as JSON (some Overpass mirrors answer 200 with an HTML error page). */
export function isJson(text) {
  try { JSON.parse(text); return true; } catch { return false; }
}
