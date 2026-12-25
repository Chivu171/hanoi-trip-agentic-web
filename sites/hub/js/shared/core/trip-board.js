import { Calendar } from "./calendar.js";
import { CardPrivacy } from "./card-privacy.js";
import { dayOf, fold } from "./day-words.js";
import { SITES, siteUrl } from "./sites.js";

/**
 * The trip board (docs/cruse-trip-board.md): the rows an assistant sends for a plan over
 * several sites or days, checked one by one and turned into one CRUSE presentation that the
 * assistant passes to render_cruse unchanged. Pure: the site gives its own lookup (`own`),
 * the partner answers it heard in this chat (`ledger`) and what the visitor typed.
 *
 * - A row of this site must resolve in this site's data; its button comes from the site.
 * - A partner's row is kept only when its place is in an answer from that partner in this
 *   chat, and it is shown in the partner's own spelling, with a link and no button.
 * - No row may hold an email, a phone number, the visitor's own name or a booking code.
 * - The model never writes the source: it comes from the data or the answer (the footer says
 *   which partner answer each partner's rows come from, and the site's own notes per row).
 * - Short, because the model copies the whole result into render_cruse: no Day column when every
 *   row is on one day (the title says the day), no Site column when every row is this site's.
 */

export const BOARD_ID = "trip-board";
/**
 * What the model does with a board: a render_cruse call with the result, then one sentence. Stage 6
 * finish had it write the result in a cruse-ui block instead, to save a model call when one took
 * 25–35 s; on the fixed home model (26/12) every board agent's block could not be parsed (6 of 6)
 * and the food day's lost its buttons, while render_cruse kept them on 24/12. A call now costs seconds.
 */
export const NEXT = "Call render_cruse with this result as the presentation, unchanged; then one sentence.";
export const MAX_ROWS = 12;
/** Where a part of the day sorts, and the words for it (English and Vietnamese, folded). */
const PARTS = [
  { word: "all day", at: "00:00", names: ["all day", "ca ngay"] },
  { word: "morning", at: "09:00", names: ["morning", "sang", "buoi sang", "breakfast", "an sang"] },
  { word: "noon", at: "12:00", names: ["noon", "midday", "lunch", "an trua"] },
  { word: "afternoon", at: "14:00", names: ["afternoon", "chieu", "buoi chieu", "trua"] },
  { word: "evening", at: "19:00", names: ["evening", "toi", "buoi toi", "dinner", "an toi"] },
  { word: "night", at: "21:00", names: ["night", "dem", "ban dem"] },
];
const CODE = /\bH[SF]-[A-Z0-9]{4}\b/i;
const REQUIRED = ["day", "time", "place", "site", "why"];
const SIZES = { day: 30, time: 10, place: 80, site: 40, why: 80, until: 30 };

/** The parts of a row line, in order (lever F, stage 6 finish). */
export const ROW_PARTS = ["day", "time", "place", "site", "why", "people", "until"];
/**
 * The rows the model sends, as an action's inputSchema: one line per row, its parts split by "|".
 * A small model sent `people: null` for an object field it did not know, which the runtime's
 * argument check refuses before the page sees it (live F3, run 4); in a line it leaves a part empty.
 */
export const ROWS_SCHEMA = {
  type: "array",
  maxItems: 16,
  items: { type: "string", description: "day | time (HH:MM, morning, afternoon, evening, night, all day) | place | site | why | people | until (check-out day). Leave a part you do not know empty." },
};

/** A row line → a row: "Sat 26 Dec | 19:00 | Uu Dam Chay | Hanoi Eats | dinner | 2 | " → {day, time, …, people: 2}. Objects pass as they are. */
export function rowOf(line) {
  if (typeof line !== "string") return line;
  const parts = (line.includes("|") ? line.split("|") : line.split(";")).map((p) => p.trim());
  const row = {};
  ROW_PARTS.forEach((key, i) => {
    const value = parts[i] ?? "";
    if (!value || /^(-|null|none|undefined|n\/a|\?)$/i.test(value)) return;
    if (key === "people") { const n = /\d+/.exec(value); if (n) row.people = Number(n[0]); return; }
    row[key] = value;
  });
  return row;
}

/** "Hanoi Eats" matches "hanoi eats", "Eats", "hanoi_eats", "Hanoi Eats Assistant". */
export function sameSite(text, { name = "", network = "" }) {
  const said = fold(text).replace(/[^a-z0-9]+/g, " ").trim();
  if (!said) return false;
  const full = fold(name).replace(/[^a-z0-9]+/g, " ").trim();
  const names = [full, full.replace(/^hanoi /, ""), fold(network).replace(/_/g, " "), fold(network).replace(/^hanoi_/, "")].filter((n) => n.length >= 3);
  return names.some((n) => said === n || said === `${n} assistant` || (n.includes(" ") && said.includes(n)));
}

/**
 * Where `place` stands in `text`, compared without accents or case at word boundaries, in
 * the text's own spelling: ("hoa lo", "Visit Hỏa Lò Prison") → "Hỏa Lò". Tries the part before
 * a comma, bracket or dash (the name), then the whole text. Null when it is not there.
 */
export function findIn(text, place) {
  const source = String(text ?? "");
  // Fold character by character, so each folded character points back to the original.
  let folded = "";
  const at = [];
  for (let i = 0; i < source.length; i++) {
    const f = fold(source[i]);
    for (const c of f) { folded += c; at.push(i); }
  }
  const tries = [String(place ?? "").split(/[,(–-]/)[0], String(place ?? "")];
  for (const attempt of tries) {
    const needle = fold(attempt).replace(/[^a-z0-9]+/g, " ").trim();
    if ((needle.match(/[a-z]/g) ?? []).length < 3) continue;
    const pattern = new RegExp(`(?<![a-z0-9])${needle.split(" ").map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^a-z0-9]+")}(?![a-z0-9])`);
    const m = pattern.exec(folded);
    if (m) return source.slice(at[m.index], at[m.index + m[0].length - 1] + 1);
  }
  return null;
}

/** A time cell: "19:00" → {text: "19:00", at: "19:00"}; "tối" → {text: "evening", at: "19:00"}; else null. */
export function timeOf(text) {
  const t = String(text ?? "").trim();
  const clock = /^(\d{1,2})[:h.](\d{2})$/.exec(t) ?? /^(\d{1,2})h?$/.exec(t);
  if (clock) {
    const time = `${clock[1].padStart(2, "0")}:${clock[2] ?? "00"}`;
    return Calendar.isTime(time) ? { text: time, at: time } : null;
  }
  const key = fold(t).replace(/[^a-z ]+/g, " ").trim();
  const part = PARTS.find((p) => p.names.includes(key));
  return part ? { text: part.word, at: part.at } : null;
}

/** Text that cannot break a Markdown table cell or make a link: no bars, brackets, stars, line breaks. */
export function cell(text) {
  return String(text ?? "").replace(/[\r\n]+/g, " ").replace(/[[\]`*_<>]/g, "").replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
}

/** Why a row must not be shown, or "": contact details or a booking code. */
export function privacyProblem(row, visitorSaid = []) {
  // A place id from OpenStreetMap ("osm-node-10044381092") is not a phone number.
  const text = ["day", "time", "place", "site", "why", "until"].map((k) => String(row?.[k] ?? "")).join(" · ").replace(/\bosm-(?:node|way|relation)-\d+\b/g, " ");
  if (CODE.test(text)) return "a row held a booking code";
  if (CardPrivacy.leak(text, visitorSaid)) return "a row held contact details";
  return "";
}

/**
 * The partner's page: its own address on this machine or when deployed, with ?open=<place> and the
 * day, so the page opens that place's own detail (shared/js/ui/deep-link.js). A member not in
 * sites.js → the hub, with nothing more.
 */
export function partnerLink(network, { place = "", date = "", time = "" } = {}, location = globalThis.location) {
  const key = Object.keys(SITES).find((k) => SITES[k].network === network && k !== "hub") ?? "hub";
  if (key === "hub" || !place) return siteUrl(key, location);
  const day = key === "stays" ? { checkIn: date } : { date, ...(/^\d{2}:\d{2}$/.test(time) ? { time } : {}) };
  // Letters outside ASCII stay as they are ("Hỏa Lò", not "H%E1%BB%8Fa"): the model copies this link
  // into render_cruse, and a shorter one is copied right more often. Spaces and signs stay encoded.
  const value = (v) => encodeURIComponent(v).replace(/(?:%[C-F][0-9A-F](?:%[89AB][0-9A-F])+)+/g, (m) => decodeURIComponent(m)).replace(/%20/g, "+").replace(/%3A/g, ":");
  const query = Object.entries({ open: place, ...day }).filter(([, v]) => v).map(([k, v]) => `${k}=${value(v)}`).join("&");
  return `${siteUrl(key, location)}?${query}`;
}

/**
 * The time guard (docs/cruse-trip-board.md 11): when a partner answered in this same message, a
 * board asked for later than this many seconds after the visitor's message is refused, because the
 * runtime ends every message at 90 s and a timeout loses the whole answer, partner reply included.
 * The visitor asks for the board in the next message, which needs no partner call. A message that
 * only asks for the board is never refused: on a slow model even that one takes most of the 90 s.
 */
export const LATE_AFTER = 45;
export const LATE = "Little time is left in this message: answer the visitor now with what you have, and tell them the board comes when they ask for it next.";

/** When the visitor's current message was sent, in ms (the runtime's trace on the page; null in Node). */
function messageStart() {
  const events = globalThis.window?.__nsweb?.trace?.events;
  if (!Array.isArray(events)) return null;
  for (let i = events.length - 1; i >= 0; i--) if (events[i].kind === "run" && events[i].phase === "start") return events[i].wall ?? null;
  return null;
}

/** What the visitor typed in this chat, oldest first (the page's chat; none in Node). */
function visitorMessages() {
  if (typeof document === "undefined") return [];
  return [...document.querySelectorAll("#ns-msgs .ns-msg.user")].map((el) => el.textContent);
}

export class TripBoard {
  /**
   * The website_trip_board action: local-only, never in a bridge. `ledger` is the page's
   * PartnerLedger; each board built is kept in it for the copy check.
   */
  static action({ site, own, more, ledger, visitorSaid = visitorMessages, description = "", startedAt = messageStart, now = Date.now, lateAfter = LATE_AFTER }) {
    return {
      name: "trip_board",
      description: `One checked board for a plan over sites or days. place: as in a result, or as the partner's answer named it; site: whose it is. Pass the result to render_cruse unchanged.${description}`,
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, required: ["rows"], properties: { rows: ROWS_SCHEMA } },
      execute: ({ rows }) => {
        // Late in a message that also asked a partner: refuse, keep nothing, answer in time.
        const start = startedAt();
        const partnerNow = start !== null && ledger.entries().some((e) => new Date(e.at).getTime() >= start);
        if (partnerNow && now() - start > lateAfter * 1000) return { ok: false, reason: LATE };
        const out = TripBoard.build({ rows, site, own, more, ledger: ledger.entries(), visitorSaid: visitorSaid() });
        if (out.ok) ledger.keep(out.presentation);
        return out;
      },
    };
  }

  /**
   * Check the rows and build the presentation.
   *
   * :param rows: What the model sent ({day, time, place, site, why, people?, until?}).
   * :param site: This site, {name, network}.
   * :param own: (row, date) → {ok, place, note?, button?: {action, label, arguments}} or {ok: false, reason}.
   * :param ledger: Partner answers in this chat, [{network, name, text, at}].
   * :param visitorSaid: What the visitor typed in this chat, oldest first.
   * :param more: (accepted own rows) → extra components (Eats: "Save all").
   * :param now: The time the check runs (the footer says it).
   * :return: {ok, shown, left_off?, next, version, components} (a presentation itself, with its
   *   `presentation` for code) or {ok: false, reason, left_off}.
   */
  static build({ rows = [], site, own, ledger = [], visitorSaid = [], more = () => [], now = new Date() }) {
    const kept = [];
    const leftOff = [];
    const today = Calendar.today();
    const refuse = (i, row, reason) => leftOff.push({ row: i + 1, place: cell(row?.place).slice(0, 80) || "(no place)", reason: String(reason).slice(0, 200) });
    // Each field cut to its size here: the schema stays short, to fit the model call's budget.
    const sized = (row) => (row && typeof row === "object"
      ? Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === "string" ? v.slice(0, SIZES[k] ?? 80) : v]))
      : row);
    // Live run 7 (25/12): a stay row with no time, and this site's own rows with the site left empty
    // or named after the place, refused whole boards. A row with no time is "all day"; a row with
    // no site is this site's, and is checked against this site's data like any own row.
    const filled = (row) => (row && typeof row === "object"
      ? { ...row, time: row.time?.trim() ? row.time : "all day", site: row.site?.trim() ? row.site : site.name }
      : row);
    (Array.isArray(rows) ? rows : []).map(rowOf).map(filled).map(sized).forEach((row, i) => {
      const missing = REQUIRED.filter((k) => typeof row?.[k] !== "string" || !row[k].trim());
      if (missing.length) return refuse(i, row, `missing ${missing.join(", ")}`);
      const privacy = privacyProblem(row, visitorSaid);
      // The place is left out too: it may be what held the data.
      if (privacy) return leftOff.push({ row: i + 1, place: "(hidden)", reason: privacy });
      const time = timeOf(row.time);
      if (!time) return refuse(i, row, `time "${cell(row.time)}" is not HH:MM or morning, afternoon, evening, night, all day`);
      const date = dayOf(row.day);
      if (!Calendar.isDate(date)) return refuse(i, row, `day "${cell(row.day)}" is not a date`);
      if (date < today) return refuse(i, row, `${Calendar.short(date)} is in the past`);
      const base = { n: 0, index: i, date, time, why: cell(row.why), row };
      const ownRow = (found) => kept.push({ ...base, own: true, place: cell(found.place), siteCell: site.name, note: found.note ? cell(found.note) : "", button: found.button ?? null, found });
      if (sameSite(row.site, site)) {
        const found = own(row, date);
        if (!found?.ok) return refuse(i, row, found?.reason || `not found in ${site.name}`);
        return ownRow(found);
      }
      // "near Hoàn Kiếm Lake" is where, not a place (live S6, 24/12: it matched Eats' answer).
      if (/^(near|around|by|gan|quanh|ben|canh)\b/.test(fold(row.place).trim())) return refuse(i, row, "not a place's name");
      const answers = ledger.filter((e) => sameSite(row.site, { name: e.name, network: e.network }));
      // The split over two messages (docs/cruse-trip-board.md 11): ask the partner first.
      if (!answers.length) {
        // A "site" that is no member at all ("Temple of Literature") is a slip for this site's own
        // place: the place must then be in this site's data. A member's row needs its answer.
        const member = Object.values(SITES).some((m) => sameSite(row.site, m));
        const found = member ? null : own(row, date);
        if (found?.ok) return ownRow(found);
        return refuse(i, row, `No answer from ${cell(row.site)} in this chat yet: ask it first, then ask for the board again.`);
      }
      // The newest answer that names the place wins.
      for (const answer of [...answers].reverse()) {
        const spelled = findIn(answer.text, row.place);
        if (!spelled) continue;
        // The link's text is the partner's name; the URL holds no bracket or space (Markdown).
        const href = partnerLink(answer.network, { place: spelled, date, time: time.text }).replace(/[()]/g, encodeURIComponent);
        return kept.push({ ...base, own: false, place: cell(spelled), siteCell: `[${cell(answer.name)} ↗](${href})`,
          partner: cell(answer.name), at: clock(answer.at), button: null });
      }
      return refuse(i, row, `not in an answer from ${cell(answers[0].name)} in this chat`);
    });
    kept.sort((a, b) => a.date.localeCompare(b.date) || a.time.at.localeCompare(b.time.at));
    for (const extra of kept.splice(MAX_ROWS)) leftOff.push({ row: extra.index + 1, place: extra.place, reason: `the board holds ${MAX_ROWS} rows` });
    if (!kept.length) {
      return { ok: false, reason: "No row could go on the board. Tell the visitor why, from left_off, and ask for what is missing.", left_off: leftOff };
    }
    kept.forEach((r, i) => { r.n = i + 1; });
    // Each footer sentence only when it is about something on the board: the result stays short.
    const extras = more(kept.filter((r) => r.own));
    const partners = new Map();
    for (const r of kept) if (!r.own) partners.set(r.partner, r.at);
    const footer = [`Checked by ${site.name} at ${clock(now)}.`,
      ...[...partners].map(([name, at]) => `${name} rows: from its answer in this chat at ${at}.`),
      ...kept.filter((r) => r.note).map((r) => `Row ${r.n}: ${r.note}.`),
      kept.some((r) => r.button) || extras.length ? "Nothing is saved or sent until you confirm in this site's own dialog." : ""].filter(Boolean);
    const oneDay = new Set(kept.map((r) => r.date)).size === 1;
    const allOwn = kept.every((r) => r.own);
    const columns = [["#", (r) => r.n], ...(oneDay ? [] : [["Day", (r) => Calendar.short(r.date)]]), ["Time", (r) => r.time.text], ["Place", (r) => r.place],
      ...(allOwn ? [] : [["Site", (r) => r.siteCell]]), ["Why", (r) => r.why]];
    const line = (cells) => `| ${cells.join(" | ")} |`;
    const lines = [line(columns.map(([name]) => name)), line(columns.map(() => "---")).replace(/ /g, ""),
      ...kept.map((r) => line(columns.map(([, value]) => value(r)))),
      "",
      footer.join(" ")];
    // The footer keeps each reason short; the whole reason goes back to the model in left_off.
    const short = (text) => (text.length > 90 ? `${text.slice(0, 89).trimEnd()}…` : text);
    if (leftOff.length) lines.push("", `Not on the board: ${leftOff.map((l) => `${short(l.place)} (${short(cell(l.reason))})`).join("; ")}.`);
    const components = [{ kind: "report", id: BOARD_ID, title: oneDay ? `Your trip board · ${Calendar.short(kept[0].date)}` : "Your trip board", markdown: lines.join("\n") }];
    for (const r of kept) {
      if (!r.button) continue;
      components.push({
        kind: "action", id: `row-${r.n}`, title: `Row ${r.n} · ${r.place.split(",")[0]}`,
        action: r.button.action, label: r.button.label, arguments: r.button.arguments,
      });
    }
    components.push(...extras);
    // The result is itself the presentation (version and components at the top): live F3 and P1
    // (24/12) passed the whole result to render_cruse, which refused it as an "info" component.
    // `presentation` stays for the page's code; it is not enumerable, so the model never sees it twice.
    // The short keys first, so a small model reads what to do before the long components; left_off
    // only when a row was left off.
    const out = { ok: true, shown: kept.length, ...(leftOff.length ? { left_off: leftOff } : {}), next: NEXT, version: 1, components };
    return Object.defineProperty(out, "presentation", { value: { version: 1, components }, enumerable: false });
  }

  /** The board's Markdown in a presentation, or null. */
  static markdownOf(presentation) {
    const board = presentation?.components?.find?.((c) => c?.id === BOARD_ID || /^Your trip board/.test(c?.title ?? ""));
    return board ? String(board.markdown ?? "") : null;
  }

  /** True when `presentation` carries a board that is none of the boards this page built. */
  static changed(presentation, built = []) {
    const shown = TripBoard.markdownOf(presentation);
    return shown !== null && !built.includes(shown);
  }
}

/** HH:MM in Hà Nội. */
function clock(at) {
  const d = at instanceof Date ? at : new Date(at ?? Date.now());
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: Calendar.ZONE }).format(d);
}
