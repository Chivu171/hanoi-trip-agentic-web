/**
 * The three Hanoi Trip sites, and the hub (the agent directory, sites/hub). New members of the
 * directory are not listed here: this file is copied into every site, and joining must not change
 * them. They are in sites/hub/members.json (docs/agent-directory.md).
 *
 * Locally, scripts/serve.mjs serves each on its own port, so each is its own origin, as on the
 * web. Fill in `deployed` once the sites are hosted.
 *
 * `dev` is the one address each site has on this machine, for its page and for its partners
 * alike: Stays on localhost, Footsteps on 127.0.0.1, Eats on [::1] (IPv6 loopback), the hub on
 * localhost:8000. With one
 * host name per site, the runtime's cycle check (folder + network name) knows the page the
 * visitor is on, so A → B → A never shows a card for A (linking.md, "Calls back" and
 * "Two linked sites"). scripts/partners.mjs writes these into the agents and manifests.
 */
export const SITES = {
  stays: { name: "Hanoi Stays", what: "Homestays across Hà Nội, on a map", network: "hanoi_stays", port: 8001, dev: "http://localhost:8001", deployed: "https://hanoi-stays.hanoi-trip-agentic-web.workers.dev" },
  tours: { name: "Hanoi Footsteps", what: "Places worth seeing and tours to book", network: "hanoi_footsteps", port: 8002, dev: "http://127.0.0.1:8002", deployed: "https://hanoi-footsteps.hanoi-trip-agentic-web.workers.dev" },
  eats: { name: "Hanoi Eats", what: "Where to eat: street food to sit-down dinners", network: "hanoi_eats", port: 8003, dev: "http://[::1]:8003", deployed: "https://hanoi-eats.hanoi-trip-agentic-web.workers.dev" },
  hub: { name: "Hanoi Trip Directory", what: "The front door: which Hanoi Trip site answers what", network: "hanoi_directory", port: 8000, dev: "http://localhost:8000", deployed: "https://hanoi-trip.hanoi-trip-agentic-web.workers.dev" },
};

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]", "::1", ""];

export function siteUrl(key, location = globalThis.location) {
  const site = SITES[key];
  const host = location?.hostname ?? "";
  if (site.deployed && !LOCAL_HOSTS.includes(host)) return site.deployed;
  // On this machine: the site's own address, the one its partners use too.
  if (LOCAL_HOSTS.includes(host)) return `${site.dev}/`;
  // Not deployed, opened from another device (e.g. http://100.x.y.z:8000 over Tailscale):
  // same host, the site's own port.
  return `http://${host}:${site.port}/`;
}

/** A link to another site with a trip's details, e.g. ?date=2026-12-12&people=2 */
export function tripUrl(key, params, anchor = "") {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== "")).toString();
  return `${siteUrl(key)}${query ? `?${query}` : ""}${anchor ? `#${anchor}` : ""}`;
}

/** Point every <a data-site="tours"> on the page at that site. */
export function linkSites(doc) {
  for (const link of doc.querySelectorAll("a[data-site]")) link.setAttribute("href", siteUrl(link.dataset.site)); // SVG <a> has a read-only .href
}
