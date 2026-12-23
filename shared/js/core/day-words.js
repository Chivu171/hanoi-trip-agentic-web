import { Calendar } from "./calendar.js";

/**
 * The days a visitor names in a chat, turned into "YYYY-MM-DD" in Hà Nội. Each site's
 * assistant passes dates through dayOf(), because a small model copies the visitor's words
 * ("tomorrow", "thứ 6", "20/12") or guesses the year ("24 December" → 2023-12-24).
 */

/** "Thứ Sáu" → "thu sau": lower case, accents and punctuation dropped. */
export function fold(text) {
  return String(text ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
}

/** "Phê La (Thành Thái)" → ["phe", "la", "thanh", "thai"]. */
export function words(text) {
  return fold(text).split(/[^a-z0-9]+/).filter(Boolean);
}

/** Days from today. */
const OFFSETS = new Map([
  ["today", 0], ["tonight", 0], ["hom nay", 0], ["toi nay", 0], ["dem nay", 0],
  ["tomorrow", 1], ["ngay mai", 1], ["mai", 1], ["toi mai", 1],
  ["day after tomorrow", 2], ["ngay kia", 2],
]);

/** Weekdays, 0 = Sunday, in English and Vietnamese ("thứ 6", "thứ sáu", "t6"). */
const WEEKDAYS = new Map();
[
  ["sunday", "sun", "chu nhat", "cn"],
  ["monday", "mon", "thu hai", "thu 2", "t2"],
  ["tuesday", "tue", "thu ba", "thu 3", "t3"],
  ["wednesday", "wed", "thu tu", "thu 4", "t4"],
  ["thursday", "thu", "thu nam", "thu 5", "t5"],
  ["friday", "fri", "thu sau", "thu 6", "t6"],
  ["saturday", "sat", "thu bay", "thu 7", "t7"],
].forEach((names, day) => names.forEach((name) => WEEKDAYS.set(name, day)));

/** Month names, English and Vietnamese ("tháng 12" is handled apart). */
const MONTHS = new Map([
  ["jan", 1], ["january", 1], ["feb", 2], ["february", 2], ["mar", 3], ["march", 3], ["apr", 4], ["april", 4],
  ["may", 5], ["jun", 6], ["june", 6], ["jul", 7], ["july", 7], ["aug", 8], ["august", 8],
  ["sep", 9], ["sept", 9], ["september", 9], ["oct", 10], ["october", 10], ["nov", 11], ["november", 11], ["dec", 12], ["december", 12],
]);

/** Words that change nothing: "on Friday", "this weekend", "ngày 24 tháng 12", "tối thứ 6". */
const FILLERS = new Set(["this", "on", "the", "of", "next", "coming", "toi", "sang", "chieu", "trua", "dem", "ngay", "nay"]);

/**
 * The day a visitor named: "tomorrow" → today plus one; "friday" or "thứ 6" → the next
 * Friday, today if it is one; "weekend" or "cuối tuần" → the next Saturday; "next week" or
 * "tuần sau" → the next Monday; "20/12/2026", "20/12", "Dec 27", "27th December" or
 * "27 tháng 12" → that day, the one to come when no year is given; a date in a year gone by
 * → the same day next to come (nobody books a past year; the result and the dialog show
 * the day it became). Anything else as it is, so the site's own check refuses it in its words.
 */
/** Days visitors name by their holiday, folded, as MM-DD. */
const HOLIDAYS = new Map([
  ["christmas", "12-25"], ["xmas", "12-25"], ["noel", "12-25"], ["giang sinh", "12-25"],
  ["christmas eve", "12-24"], ["xmas eve", "12-24"], ["dem noel", "12-24"], ["dem giang sinh", "12-24"], ["dem chua giang sinh", "12-24"],
  ["new year eve", "12-31"], ["new years eve", "12-31"], ["new year s eve", "12-31"], ["giao thua duong lich", "12-31"],
  ["new year", "01-01"], ["new years", "01-01"], ["new year s", "01-01"], ["tet duong lich", "01-01"],
]);
/** Words around a holiday that change nothing: "Christmas night", "ngày Noel". */
const HOLIDAY_FILLERS = new Set(["day", "night", "morning", "evening", "ngay", "toi", "sang", "le"]);

export function dayOf(date) {
  const all = words(date);
  const key = all.filter((w) => !FILLERS.has(w)).join(" ");
  const today = Calendar.today();
  // "sáng mai", "tối nay", "tomorrow morning": the part of the day changes nothing.
  const offset = OFFSETS.get(all.join(" ")) ?? OFFSETS.get(key) ?? OFFSETS.get(all.filter((w) => !["morning", "afternoon", "evening", "night"].includes(w)).join(" "));
  if (offset !== undefined) return Calendar.addDays(today, offset);
  if (WEEKDAYS.has(key)) return Calendar.nextWeekday(WEEKDAYS.get(key), today);
  // "thứ 2 tuần sau", "monday next week": that day in the week after this one (weeks start on Monday).
  const nextWeek = /^(.+?) (tuan sau|tuan toi|week)$/.exec(key);
  if (nextWeek && WEEKDAYS.has(nextWeek[1])) {
    const monday = Calendar.addDays(today, ((8 - Calendar.weekday(today)) % 7) || 7);
    return Calendar.addDays(monday, (WEEKDAYS.get(nextWeek[1]) + 6) % 7);
  }
  if (["weekend", "cuoi tuan"].includes(key)) return Calendar.nextWeekday(6, today);
  if (["week", "tuan sau", "tuan toi"].includes(all.filter((w) => w !== "next" && w !== "the").join(" ")) || all.join(" ") === "next week") {
    return Calendar.addDays(today, ((8 - Calendar.weekday(today)) % 7) || 7);
  }
  // "Christmas night", "đêm Noel", "New Year's Eve" (FS7 live, 23/12: "Christmas night" was no date).
  const holiday = HOLIDAYS.get(all.join(" ")) ?? HOLIDAYS.get(all.filter((w) => !FILLERS.has(w) && !HOLIDAY_FILLERS.has(w)).join(" "));
  if (holiday) date = `0000-${holiday}`;
  const dmy = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(String(date ?? "").trim());
  if (dmy) date = `${dmy[3] ?? "0000"}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  else {
    // "Fri 25 Dec", "Tue, 22 Dec 2026": another site's assistant writes the weekday too; the date wins.
    const named = monthDay(all.filter((w) => !FILLERS.has(w) && !WEEKDAYS.has(w)));
    if (named) date = named;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date ?? "")) || date.slice(0, 4) >= today.slice(0, 4)) return date;
  const thisYear = `${today.slice(0, 4)}${date.slice(4)}`;
  const nextYear = `${Number(today.slice(0, 4)) + 1}${date.slice(4)}`;
  const next = thisYear >= today ? thisYear : nextYear;
  return Calendar.isDate(next) ? next : date;
}

/** ["dec", "27th"], ["27", "thang", "12", "2026"] → "2026-12-27" or "0000-12-27"; anything else → null. */
function monthDay(tokens) {
  let month = null;
  let year = "0000";
  const days = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === "thang" && /^\d{1,2}$/.test(tokens[i + 1] ?? "")) {
      month = Number(tokens[++i]);
    } else if (MONTHS.has(t)) {
      month = MONTHS.get(t);
    } else if (/^\d{4}$/.test(t)) {
      year = t;
    } else if (/^\d{1,2}(st|nd|rd|th)?$/.test(t)) {
      days.push(Number(t.replace(/\D/g, "")));
    } else {
      return null;
    }
  }
  if (!month || days.length !== 1 || month > 12 || days[0] < 1 || days[0] > 31) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(days[0]).padStart(2, "0")}`;
}

/**
 * A span of days a visitor named: "this week" / "tuần này" → today to Sunday; "weekend" /
 * "cuối tuần" → the next Saturday and Sunday; "next week" / "tuần sau" → Monday to Sunday.
 * Anything else → null (one day: use dayOf).
 */
export function spanOf(text) {
  const key = words(text).filter((w) => !["this", "the", "coming", "nay", "o"].includes(w)).join(" ");
  const today = Calendar.today();
  if (["week", "tuan", "tuan nay", "trong tuan"].includes(key)) {
    return { from: today, until: Calendar.addDays(today, (7 - Calendar.weekday(today)) % 7) };
  }
  if (["weekend", "cuoi tuan"].includes(key)) {
    const saturday = Calendar.nextWeekday(6, today);
    return Calendar.weekday(today) === 0 ? { from: today, until: today } : { from: saturday, until: Calendar.addDays(saturday, 1) };
  }
  if (["next week", "tuan sau", "tuan toi"].includes(key)) {
    const monday = Calendar.addDays(today, ((8 - Calendar.weekday(today)) % 7) || 7);
    return { from: monday, until: Calendar.addDays(monday, 6) };
  }
  return null;
}

/** "Today is 2026-12-10 (Thu, 10 Dec 2026).", added to a refused date so the model can work it out again. */
export function todayLine() {
  return `Today is ${Calendar.today()} (${Calendar.format(Calendar.today())}).`;
}
