// The hub page: points its links at each site, draws one card per member of the directory from
// members.json, and, when the visitor presses Check now, whether each member's site answers. Not on
// load: reading a member's agent-manifest.json contacts that site, and the spec asks the visitor
// first (3.2). site-actions.js waits for
// App.ready, so the assistant reads the same members list the page shows.
import { linkSites } from "./shared/core/sites.js";
import { entriesOf, listMembers, modeFor } from "./domain/members.js";

export const App = {
  /** Resolves to {members} once members.json is read. Tests set it themselves. */
  ready: null,
};

const MEMBERS = new URL("../members.json", import.meta.url).href;

/** One member card: name, what it offers, its tool, its status, a link to its page. */
export function memberCard(doc, member) {
  const card = doc.createElement("a");
  card.className = `member-card${member.founding ? "" : " new"}`;
  card.href = member.link;
  const status = doc.createElement("span");
  status.className = `status ${member.status.replace(/\s+/g, "-")}`;
  status.textContent = member.status;
  const title = doc.createElement("h3");
  title.textContent = member.name;
  const offers = doc.createElement("p");
  offers.textContent = member.offers;
  const meta = doc.createElement("p");
  meta.className = "member-meta";
  const tool = doc.createElement("code");
  tool.textContent = member.tool;
  meta.append(tool, doc.createTextNode(member.founding ? " · founding member" : ` · joined ${member.joined}`));
  card.append(status, title, offers, meta);
  return card;
}

/** The count line: how many members, and how many answer once they were checked. */
export function countText(list) {
  const checked = list.filter((m) => m.status !== "not checked" && m.status !== "checking");
  return checked.length ? `${list.length} member sites · ${checked.filter((m) => m.status === "up").length} answering now` : `${list.length} member sites`;
}

/** Read members.json and draw the cards; Check now asks each member's site and redraws them. */
async function start(doc) {
  linkSites(doc);
  const file = await (await fetch(MEMBERS, { cache: "no-store" })).json();
  const grid = doc.querySelector("#member-grid");
  const count = doc.querySelector("#member-count");
  const draw = (list) => {
    if (!grid) return;
    grid.replaceChildren(...list.map((m) => memberCard(doc, m)));
    if (count) count.textContent = countText(list);
  };
  const mode = modeFor();
  // Cards of members that are not in shared/js/core/sites.js point at their page here.
  for (const link of doc.querySelectorAll("a[data-member]")) {
    const member = file.members.find((m) => m.id === link.dataset.member);
    if (member) link.setAttribute("href", `${modeFor() === "deploy" ? member.deployed : member.dev}/`);
  }
  draw(entriesOf(file.members, mode));
  const check = doc.querySelector("#member-check");
  check?.addEventListener("click", async () => {
    check.disabled = true;
    draw(entriesOf(file.members, mode).map((m) => ({ ...m, status: "checking" })));
    draw(await listMembers(file.members, { mode }));
    check.disabled = false;
  });
  return { members: file.members };
}

if (typeof document !== "undefined") {
  App.ready = start(document);
}
