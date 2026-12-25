import { words } from "../shared/core/day-words.js";
import { SITES } from "../shared/core/sites.js";

/**
 * The members of the Hanoi Trip Directory, from sites/hub/members.json: the rules an entry
 * must meet, which member answers a topic, and whether a member's site answers right now.
 * Plain functions on plain data, so the hub page, its bridge, scripts/directory.mjs and the
 * tests all use the same rules (docs/agent-directory.md).
 */

/** Hosts where a member may use http on this machine, as the skill's build_network.mjs. */
export const LOOPBACK_HOSTS = ["localhost", "127.0.0.1", "[::1]"];
/** The directory's own origins: no member may be the hub. */
export const HUB_ORIGINS = [SITES.hub.dev, SITES.hub.deployed];
/** The only routing text the directory's model gets for a member, so keep it short. */
export const OFFERS_MAX = 120;
/** The consent card shows the label; the runtime cuts long ones. */
export const LABEL_MAX = 60;
/** The suffix of every member's card label: the card never says that a partner is asking. */
export const VIA = " · via Hanoi Trip Directory";
/** How long the status check waits for a member's agent-manifest.json. */
export const STATUS_TIMEOUT_MS = 3000;

const ID = /^[a-z][a-z0-9-]{1,30}$/;
const NETWORK = /^[a-z][a-z0-9_]{2,40}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Everything wrong with a members file, as plain sentences. Empty when it is fine.
 *
 * :param file: The parsed members.json, {members: [...]}.
 * :return: A list of problems.
 */
export function problems(file) {
  const out = [];
  const members = Array.isArray(file?.members) ? file.members : null;
  if (!members || members.length === 0) return ["members.json needs a non-empty \"members\" list."];
  const seen = { id: new Set(), network: new Set(), dev: new Set(), deployed: new Set() };
  for (const [i, m] of members.entries()) {
    const at = `members[${i}] (${m?.id ?? "no id"})`;
    if (!ID.test(m?.id ?? "")) out.push(`${at}: id must be lower case letters, digits or "-".`);
    if (typeof m?.name !== "string" || !m.name.trim()) out.push(`${at}: name is required.`);
    else if ((m.name + VIA).length > LABEL_MAX) out.push(`${at}: name is too long for a card label ("${m.name}${VIA}" > ${LABEL_MAX}).`);
    if (!NETWORK.test(m?.network ?? "")) out.push(`${at}: network must be the network's name, such as hanoi_events.`);
    const dev = originOrNull(m?.dev);
    if (!dev || new URL(dev).protocol !== "http:" || !LOOPBACK_HOSTS.includes(new URL(dev).hostname) || !new URL(dev).port) {
      out.push(`${at}: dev must be http on localhost, 127.0.0.1 or [::1] with a port, with no path.`);
    }
    const deployed = originOrNull(m?.deployed);
    if (!deployed || new URL(deployed).protocol !== "https:") out.push(`${at}: deployed must be an https origin with no path.`);
    if (HUB_ORIGINS.includes(dev) || HUB_ORIGINS.includes(deployed)) out.push(`${at}: the hub cannot be its own member.`);
    if (typeof m?.offers !== "string" || !m.offers.trim()) out.push(`${at}: offers is required: what the member answers.`);
    else if (m.offers.length > OFFERS_MAX) out.push(`${at}: offers is ${m.offers.length} characters (at most ${OFFERS_MAX}).`);
    if (m?.words !== undefined && !(Array.isArray(m.words) && m.words.every((w) => typeof w === "string" && w.trim()))) out.push(`${at}: words must be a list of search words.`);
    if (m?.founding !== undefined && typeof m.founding !== "boolean") out.push(`${at}: founding is true or left out.`);
    if (m?.shares !== undefined && !(Array.isArray(m.shares) && m.shares.every((s) => typeof s === "string" && /^[a-z_]+$/.test(s)))) out.push(`${at}: shares must be a list of shared read names, such as day_info.`);
    if (!DAY.test(m?.joined ?? "")) out.push(`${at}: joined must be YYYY-MM-DD.`);
    for (const key of Object.keys(seen)) {
      const value = key === "dev" ? dev : key === "deployed" ? deployed : m?.[key];
      if (!value) continue;
      if (seen[key].has(value)) out.push(`${at}: ${key} ${value} is used by another member.`);
      seen[key].add(value);
    }
  }
  return out;
}

/** "http://127.0.0.1:8004" for an origin with no path, else null. */
function originOrNull(text) {
  try {
    const url = new URL(text);
    return url.origin === String(text) ? url.origin : null;
  } catch {
    return null;
  }
}

/** A member's origin in this mode: "dev" (this machine) or "deploy" (https). */
export function originOf(member, mode = "dev") {
  return mode === "deploy" ? member.deployed : member.dev;
}

/** A member's network URL in this mode, as a partner tool: its origin, then its network. */
export function networkUrlOf(member, mode = "dev") {
  return `${originOf(member, mode)}/${member.network}`;
}

/** The consent card's label for a member: its name, then " · via Hanoi Trip Directory". */
export function labelOf(member) {
  return `${member.name}${VIA}`;
}

/** "dev" on this machine (or another device on the tailnet), "deploy" on the web. */
export function modeFor(hostname = globalThis.location?.hostname ?? "") {
  return /\.workers\.dev$|\.pages\.dev$/.test(hostname) || (hostname.includes(".") && !/^[\d.]+$/.test(hostname)) ? "deploy" : "dev";
}

/**
 * The members whose name, offers or search words share a word with the topic, best first.
 *
 * :param members: The members list.
 * :param topic: The visitor's words, English or Vietnamese, accents or not.
 * :return: [{member, score}] with score > 0.
 */
export function find(members, topic) {
  const asked = words(topic);
  const phrase = ` ${asked.join(" ")} `;
  return members
    .map((member) => {
      const own = new Set(words(`${member.name} ${member.offers}`));
      let score = asked.filter((w) => w.length > 2 && own.has(w)).length;
      // A search word may be two words ("bun cha", "ca phe"): match it as a phrase.
      for (const word of member.words ?? []) if (phrase.includes(` ${words(word).join(" ")} `)) score += 2;
      return { member, score };
    })
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score);
}

/**
 * Whether a member's site answers now: its agent-manifest.json within the timeout.
 *
 * :param member: The member.
 * :param options: {fetch, mode, timeoutMs}.
 * :return: "up", "down" (refused or an error status) or "slow or down" (no answer in time).
 */
export async function statusOf(member, { fetch = globalThis.fetch, mode = "dev", timeoutMs = STATUS_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  try {
    const response = await fetch(`${originOf(member, mode)}/agent-manifest.json`, { signal: controller.signal, cache: "no-store" });
    return response.ok ? "up" : "down";
  } catch {
    return timedOut ? "slow or down" : "down";
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Every member as the directory tells a visitor, without asking any member's site: name, what
 * it offers, its page and its network. Status "not checked": the visitor checks on the hub page
 * (Check now), because reading a member's file contacts that site (spec 3.2: ask first).
 */
export function entriesOf(members, mode = "dev") {
  return members.map((m) => ({
    name: m.name,
    tool: m.network,
    offers: m.offers,
    link: `${originOf(m, mode)}/`,
    status: "not checked",
    founding: Boolean(m.founding),
    joined: m.joined,
  }));
}

/**
 * Every member as entriesOf, with whether it answers now. All status checks run at once, so
 * the list takes at most the timeout. Only the hub page's Check now button calls it.
 */
export async function listMembers(members, options = {}) {
  const mode = options.mode ?? "dev";
  const statuses = await Promise.all(members.map((m) => statusOf(m, { ...options, mode })));
  return entriesOf(members, mode).map((entry, i) => ({ ...entry, status: statuses[i] }));
}
