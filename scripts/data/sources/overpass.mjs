/** Runs an Overpass QL query, trying each public server in turn until one answers with JSON. */
import { fetchText, isJson } from "../lib/http.mjs";

/**
 * A usable Overpass answer: JSON without a runtime "remark". On a timeout or memory limit Overpass
 * still answers 200 with JSON, adds a remark, and leaves the element list cut short.
 */
export function complete(text) {
  if (!isJson(text)) return false;
  const remark = JSON.parse(text).remark ?? "";
  return !/error|timed out|out of memory/i.test(remark);
}

export const SERVERS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

export async function overpass(query, { servers = SERVERS, log = () => {}, ...options } = {}) {
  const errors = [];
  for (const server of servers) {
    log(`  Overpass: ${new URL(server).host}`);
    try {
      return await fetchText(server, {
        method: "POST",
        body: new URLSearchParams({ data: query }),
        accept: complete,
        log,
        ...options,
      });
    } catch (error) {
      errors.push(error.message);
    }
  }
  throw new Error(`every Overpass server failed:\n  ${errors.join("\n  ")}`);
}
