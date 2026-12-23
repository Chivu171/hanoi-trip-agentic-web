// What a partner card must never carry: the visitor's own name, email or phone number.
// 24/12 (live run 3, FS15): "My name is Anna Lee, find me a room near Long Biên Bridge for
// tomorrow" became the card "Anna Lee, room near Long Biên Bridge for tomorrow". The rule is
// already in every agent's instructions, and the small model still copied the name. The page
// now reads the card's text before the card is shown, and declines it when it holds one.

const EMAIL = /[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[A-Za-z]{2,}/g;
/** Nine or more digits, with spaces, dots or dashes between them: a phone number, not a price. */
const PHONE = /\+?\d(?:[\s.-]?\d){8,}/g;
/** One to four capitalised words (any script): "Anna Lee", "Minh", "Nguyễn Văn An". */
const NAME = String.raw`(\p{Lu}[\p{L}'’-]*(?:[ ]\p{Lu}[\p{L}'’-]*){0,3})`;
/** How visitors introduce themselves. "I'm …" counts only when a comma or stop follows the name. */
const INTRODUCTIONS = [
  new RegExp(String.raw`\b[Mm]y name(?: is|'s|’s)\s+${NAME}`, "gu"),
  new RegExp(String.raw`\b(?:I'm|I’m|I am|[Tt]his is)\s+${NAME}\s*[,.;!]`, "gu"),
  new RegExp(String.raw`(?<!\p{L})(?:[Tt]ôi|[Mm]ình|[Ee]m|[Tt]ớ)(?: tên)? là\s+${NAME}`, "gu"),
  new RegExp(String.raw`(?<!\p{L})[Tt]ên (?:tôi|mình|em|tớ) là\s+${NAME}`, "gu"),
  // A booking held in their name: "booked at … under Nguyen Van Binh", "đặt phòng tên Bình".
  new RegExp(String.raw`\b(?:[Bb]ooked|[Bb]ooking|[Rr]eserved|[Rr]eservation|[Rr]egistered)\b[^.!?\n]{0,60}?\bunder (?:the name (?:of )?)?${NAME}`, "gu"),
  new RegExp(String.raw`(?<!\p{L})đặt(?: phòng| tour| bàn)?(?: dưới)? tên\s+${NAME}`, "gu"),
];

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const count = (text, name) => (text.match(new RegExp(`(?<!\\p{L})${escape(name)}(?!\\p{L})`, "giu")) ?? []).length;

export class CardPrivacy {
  /**
   * The names the visitor gave as their own in `said`, with where each introduction stands.
   *
   * :param said: What the visitor typed.
   * :return: [{ name, start, end }] in the order they appear.
   */
  static introductions(said) {
    const text = String(said ?? "");
    return INTRODUCTIONS.flatMap((pattern) => [...text.matchAll(pattern)]
      .map((m) => ({ name: m[1], start: m.index, end: m.index + m[0].length })));
  }

  /**
   * Why `cardText` must not go to a partner, or "" when it may.
   *
   * An email or a phone number on a card is always personal. A name is personal when the
   * visitor gave it as their own and the card says it more often than the rest of what the
   * visitor typed does: "I'm Minh. Is Hồ Chí Minh Mausoleum open?" may still ask about the
   * mausoleum.
   *
   * :param cardText: The request the card would send.
   * :param visitorSaid: The visitor's messages in this chat, oldest first.
   * :return: "email", "phone number", "name" or "".
   */
  static leak(cardText, visitorSaid = []) {
    const card = String(cardText ?? "");
    if (card.match(EMAIL)) return "email";
    if (card.match(PHONE)) return "phone number";
    for (const said of visitorSaid.map((s) => String(s ?? ""))) {
      const intros = CardPrivacy.introductions(said);
      // The rest of the message: introductions blanked in place (they may overlap) and
      // emails ("minh@…") left out.
      let rest = said;
      for (const { start, end } of intros) rest = rest.slice(0, start) + " ".repeat(end - start) + rest.slice(end);
      rest = rest.replace(EMAIL, " ");
      if (intros.some(({ name }) => count(card, name) > count(rest, name))) return "name";
    }
    return "";
  }
}
