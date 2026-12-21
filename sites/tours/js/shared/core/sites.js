/**
 * The three Hanoi Trip sites. Locally, scripts/serve.sh serves each on its own port, so
 * each is its own origin, as on the web. Fill in `deployed` once the sites are hosted.
 */
export const SITES = {
  stays: { name: "Hanoi Stays", what: "Homestays across Hà Nội, on a map", network: "hanoi_stays", port: 8001, deployed: "" },
  tours: { name: "Hanoi Footsteps", what: "Places worth seeing and tours to book", network: "hanoi_footsteps", port: 8002, deployed: "" },
  eats: { name: "Hanoi Eats", what: "Where to eat: street food to sit-down dinners", network: "hanoi_eats", port: 8003, deployed: "" },
};

const LOCAL_HOSTS = ["localhost", "127.0.0.1", ""];

export function siteUrl(key, location = globalThis.location) {
  const site = SITES[key];
  const host = location?.hostname || "localhost";
  if (site.deployed && !LOCAL_HOSTS.includes(location?.hostname ?? "")) return site.deployed;
  // Not deployed: same machine, the site's own port. Keeps working when the page is opened
  // from another device (e.g. http://100.x.y.z:8000 over Tailscale).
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
