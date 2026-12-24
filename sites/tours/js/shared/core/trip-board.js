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
 * - The model never writes the source: it comes from the data or the answer.
 */

export const BOARD_ID = "trip-board";
export const MAX_ROWS = 12;
/** Where a part of the day sorts, and the words for it (English and Vietnamese, folded). */
const PARTS = [
  { word: "all day", at: "00:00", names: ["all day", "ca ngay"] },
  { word: "morning", at: "09:00", names: ["morning", "sang", "buoi sang"] },
  { word: "afternoon", at: "14:00", names: ["afternoon", "chieu", "buoi chieu", "trua"] },
  { word: "evening", at: "19:00", names: ["evening", "toi", "buoi toi"] },
  { word: "night", at: "21:00", names: ["night", "dem", "ban dem"] },
];
const CODE = /\bH[SF]-[A-Z0-9]{4}\b/i;
const REQUIRED = ["day", "time", "place", "site", "why"];
const SIZES = { day: 30, time: 10, place: 80, site: 40, why: 80, until: 30 };

/** The rows the model sends, as an action's inputSchema. */
export const ROWS_SCHEMA = {
  type: "array",
  maxItems: 16,
  items: {
    type: "object",
    required: REQUIRED,
    properties: {
      day: { type: "string" },
      time: { type: "string", description: "HH:MM, morning, afternoon, evening, night, all day" },
      place: { type: "string" },
      site: { type: "string" },
      why: { type: "string" },
      people: { type: "integer" },
      until: { type: "string", description: "check-out day" },
    },
  },
};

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
  const query = new URLSearchParams(Object.entries({ open: place, ...day }).filter(([, v]) => v)).toString();
  return `${siteUrl(key, location)}?${query}`;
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
  static action({ site, own, more, ledger, visitorSaid = visitorMessages, description = "" }) {
    return {
      name: "trip_board",
      description: `One checked board for a plan over sites or days. place: as in a result, or as the partner's answer named it; site: whose it is. Pass the result to render_cruse unchanged.${description}`,
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, required: ["rows"], properties: { rows: ROWS_SCHEMA } },
      execute: ({ rows }) => {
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
   * :param own: (row, date) → {ok, place, source?, button?: {action, label, arguments}} or {ok: false, reason}.
   * :param ledger: Partner answers in this chat, [{network, name, text, at}].
   * :param visitorSaid: What the visitor typed in this chat, oldest first.
   * :param more: (accepted own rows) → extra components (Eats: "Save all").
   * :param now: The time the check runs (the footer says it).
   * :return: {ok, version, components, shown, left_off, next} (a presentation itself, with its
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
    (Array.isArray(rows) ? rows : []).map(sized).forEach((row, i) => {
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
      if (sameSite(row.site, site)) {
        const found = own(row, date);
        if (!found?.ok) return refuse(i, row, found?.reason || `not found in ${site.name}`);
        return kept.push({ ...base, own: true, place: cell(found.place), siteCell: site.name, source: found.source ?? `${site.name} data`, button: found.button ?? null, found });
      }
      // "near Hoàn Kiếm Lake" is where, not a place (live S6, 24/12: it matched Eats' answer).
      if (/^(near|around|by|gan|quanh|ben|canh)\b/.test(fold(row.place).trim())) return refuse(i, row, "not a place's name");
      const answers = ledger.filter((e) => sameSite(row.site, { name: e.name, network: e.network }));
      if (!answers.length) return refuse(i, row, `${cell(row.site)} has not answered in this chat`);
      // The newest answer that names the place wins.
      for (const answer of [...answers].reverse()) {
        const spelled = findIn(answer.text, row.place);
        if (!spelled) continue;
        // The link's text is the partner's name; the URL holds no bracket or space (Markdown).
        const href = partnerLink(answer.network, { place: spelled, date, time: time.text }).replace(/[()]/g, encodeURIComponent);
        return kept.push({ ...base, own: false, place: cell(spelled), siteCell: `[${cell(answer.name)} ↗](${href})`,
          source: `${cell(answer.name)}'s answer, ${clock(answer.at)}`, button: null });
      }
      return refuse(i, row, `not in an answer from ${cell(answers[0].name)} in this chat`);
    });
    kept.sort((a, b) => a.date.localeCompare(b.date) || a.time.at.localeCompare(b.time.at));
    for (const extra of kept.splice(MAX_ROWS)) leftOff.push({ row: extra.index + 1, place: extra.place, reason: `the board holds ${MAX_ROWS} rows` });
    if (!kept.length) {
      return { ok: false, reason: "No row could go on the board. Tell the visitor why, from left_off, and ask for what is missing.", left_off: leftOff };
    }
    kept.forEach((r, i) => { r.n = i + 1; });
    const lines = ["| # | Day | Time | Place | Site | Why | Source |", "|---|---|---|---|---|---|---|",
      ...kept.map((r) => `| ${r.n} | ${Calendar.short(r.date)} | ${r.time.text} | ${r.place} | ${r.siteCell} | ${r.why} | ${r.source} |`),
      "",
      `Checked by ${site.name} at ${clock(now)}. Partner rows come only from their answers in this chat. The buttons open this site's own dialog: nothing is saved or sent until you confirm.`];
    // The footer keeps each reason short; the whole reason goes back to the model in left_off.
    const short = (text) => (text.length > 90 ? `${text.slice(0, 89).trimEnd()}…` : text);
    if (leftOff.length) lines.push("", `Not on the board: ${leftOff.map((l) => `${short(l.place)} (${short(cell(l.reason))})`).join("; ")}.`);
    const components = [{ kind: "report", id: BOARD_ID, title: "Your trip board", markdown: lines.join("\n") }];
    for (const r of kept) {
      if (!r.button) continue;
      components.push({
        kind: "action", id: `row-${r.n}`, title: `Row ${r.n} · ${Calendar.short(r.date)} ${r.time.text} · ${r.place}`,
        action: r.button.action, label: r.button.label, arguments: r.button.arguments,
      });
    }
    components.push(...more(kept.filter((r) => r.own)));
    // The result is itself the presentation (version and components at the top): live F3 and P1
    // (24/12) passed the whole result to render_cruse, which refused it as an "info" component.
    // `presentation` stays for the page's code; it is not enumerable, so the model never sees it twice.
    const out = { ok: true, next: "Call render_cruse with this result as the presentation, unchanged; then say in one or two sentences what is on the board and what was left off. Never write the board as your own table.",
      version: 1, components, shown: kept.length, left_off: leftOff };
    return Object.defineProperty(out, "presentation", { value: { version: 1, components }, enumerable: false });
  }

  /** The board's Markdown in a presentation, or null. */
  static markdownOf(presentation) {
    const board = presentation?.components?.find?.((c) => c?.id === BOARD_ID || c?.title === "Your trip board");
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
