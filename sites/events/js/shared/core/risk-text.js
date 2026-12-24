import { Calendar } from "./calendar.js";

/**
 * The words of the living itinerary (docs/living-itinerary.md): the banner's lines, in English
 * like the rest of the page, and the message the "Ask for options" button puts in the chat box,
 * in English or Vietnamese. The message carries every fact the agent needs, and never the
 * visitor's name, email, phone or a booking code: items hold none of them.
 */

/** The chat box holds one line; the message stays under this. */
export const PREFILL_MAX = 300;

const WEATHER = ["rain", "air", "cold"];
const VI_DAYS = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

/** Breakfast, lunch or dinner by the time saved; a stop in the afternoon. */
function meal(time) {
  const m = Calendar.toMinutes(time);
  if (m < 10 * 60 + 30) return { en: "breakfast", vi: "bữa sáng" };
  if (m < 15 * 60) return { en: "lunch", vi: "bữa trưa" };
  if (m < 17 * 60 + 30) return { en: "stop", vi: "điểm ghé" };
  return { en: "dinner", vi: "bữa tối" };
}

const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

export class RiskText {
  /** "tonight 19:00", "today 12:00", "tomorrow 07:45", "Sat 26 Dec 14:00"; no time: the day alone. */
  static when(item, now) {
    const day = item.date === now.date ? (item.start && Calendar.toMinutes(item.start) >= 17 * 60 ? "tonight" : "today")
      : item.date === Calendar.addDays(now.date, 1) ? "tomorrow" : Calendar.short(item.date);
    return item.start ? `${day} ${item.start}` : day;
  }

  /** "tối nay 19:00", "hôm nay 12:00", "ngày mai 07:45", "Thứ Bảy 26/12 14:00". */
  static whenVi(item, now) {
    const [, m, d] = item.date.split("-").map(Number);
    const day = item.date === now.date ? (item.start && Calendar.toMinutes(item.start) >= 17 * 60 ? "tối nay" : "hôm nay")
      : item.date === Calendar.addDays(now.date, 1) ? "ngày mai" : `${VI_DAYS[Calendar.weekday(item.date)]} ${d}/${m}`;
    return item.start ? `${day} ${item.start}` : day;
  }

  /** What the item is, for the banner: "Dinner at Bánh Mỳ Patê", "Tour: …", "Check-in at …". */
  static title(item) {
    if (item.kind === "tour") return `Tour: ${item.name}`;
    if (item.kind === "stay") return `Check-in at ${item.name}`;
    return item.start ? `${capital(meal(item.start).en)} at ${item.name}` : `${item.name} (no time saved)`;
  }

  /** One banner line per reason, with its numbers and source. */
  static reason(reason) {
    switch (reason.type) {
      case "rain": return `${reason.heavy ? "Heavy rain" : "Rain"} likely: ${reason.chance}% chance, ${reason.mm} mm around ${reason.at} (Open-Meteo).`;
      case "air": return `Air ${reason.level.toLowerCase()}: US AQI ${reason.aqi} at ${reason.at}${reason.pm25 !== null && reason.pm25 !== undefined ? `, PM2.5 ${reason.pm25} µg/m³` : ""} (Open-Meteo, CAMS).`;
      case "cold": return `Very cold day: mean ${reason.mean} °C, low ${reason.low} °C (Open-Meteo).`;
      case "closed": return reason.untimed || reason.hours === "Closed"
        ? `Closed that day (hours from ${reason.source}).`
        : `Closed at that time: open ${reason.hours} that day (hours from ${reason.source}).`;
      case "holiday": return reason.closedHere
        ? `Closed for ${reason.name} (per ${reason.source}).`
        : `${Calendar.short(reason.date)} is a public holiday (${reason.name}): ${reason.closes || "places set their own hours; check before going."} (${reason.source})`;
      default: return "";
    }
  }

  /** {title, when, lines}: what the banner shows for one item. */
  static item(risk, now) {
    return { title: RiskText.title(risk.item), when: RiskText.when(risk.item, now), lines: risk.reasons.map(RiskText.reason) };
  }

  /** The prefilled message, `lang` "vi" or anything else for English; at most PREFILL_MAX characters. */
  static prefill(risk, now, lang = "en") {
    const vi = String(lang).toLowerCase().startsWith("vi");
    const words = vi ? VI : EN;
    const { item } = risk;
    const ordered = [...risk.reasons].sort((a, b) => rank(a) - rank(b));
    const subject = words.subject(item, now);
    const ask = words.ask(item, ordered.some((r) => WEATHER.includes(r.type)));
    // All reasons if they fit, else fewer: the first is the one the ask answers.
    for (let n = ordered.length; n >= 1; n--) {
      const text = `${subject} ${ordered.slice(0, n).map(words.reason).join(words.and)}. ${ask}`;
      if (text.length <= PREFILL_MAX || n === 1) return text.length <= PREFILL_MAX ? text : `${text.slice(0, PREFILL_MAX - 1)}…`;
    }
    return "";
  }
}

/** Weather first (rain, air, cold), then the place's hours, then the holiday. */
function rank(reason) {
  return ["rain", "air", "cold", "closed", "holiday"].indexOf(reason.type);
}

const EN = {
  and: " and ",
  subject(item, now) {
    const when = RiskText.when(item, now);
    if (item.kind === "tour") return `My tour ${item.name} ${when}${item.where ? ` (meets at ${item.where})` : ""}`;
    if (item.kind === "stay") return `My check-in day at ${item.name}${item.area ? ` (${item.area})` : ""}, ${RiskText.when({ ...item, start: null }, now)} from ${item.start},`;
    const place = `${item.name}${item.area ? ` (${item.area})` : ""}`;
    return item.start ? `My ${meal(item.start).en} at ${place} ${when}` : `My plan for ${place} ${when}`;
  },
  reason(r) {
    switch (r.type) {
      case "rain": return `may get ${r.heavy ? "heavy " : ""}rain: ${r.chance}% chance, ${r.mm} mm around ${r.at}`;
      case "air": return `may have unhealthy air: US AQI ${r.aqi} at ${r.at}`;
      case "cold": return `falls on a very cold day: mean ${r.mean} °C`;
      case "closed": return r.untimed || r.hours === "Closed" ? "may be closed that day" : `may be closed then: open ${r.hours} that day`;
      case "holiday": return r.closedHere ? `may be closed for ${r.name}` : `falls on a public holiday (${r.name}), when places may set their own hours`;
      default: return "";
    }
  },
  ask(item, weather) {
    if (item.kind === "tour") return weather ? "Suggest an indoor option at that time, and an indoor place to eat nearby from Hanoi Eats." : "Is it still a good plan, and what indoor options are there then?";
    if (item.kind === "stay") return weather ? "What indoor things can I do near the homestay that evening?" : "What is open near the homestay that evening?";
    return weather ? "Find me a place nearby that is not a street stall, open then, and an indoor sight near it from Hanoi Footsteps." : "Find me a place nearby that is open then.";
  },
};

const VI = {
  and: " và ",
  subject(item, now) {
    const when = RiskText.whenVi(item, now);
    if (item.kind === "tour") return `Tour ${item.name} của tôi ${when}${item.where ? ` (điểm hẹn ${item.where})` : ""}`;
    if (item.kind === "stay") return `Ngày nhận phòng của tôi ở ${item.name}${item.area ? ` (${item.area})` : ""}, ${RiskText.whenVi({ ...item, start: null }, now)} từ ${item.start},`;
    const place = `${item.name}${item.area ? ` (${item.area})` : ""}`;
    return item.start ? `${capital(meal(item.start).vi)} của tôi ở ${place} ${when}` : `Kế hoạch ăn ở ${place} ${when} của tôi`;
  },
  reason(r) {
    switch (r.type) {
      case "rain": return `có thể gặp ${r.heavy ? "mưa to" : "mưa"}: khả năng ${r.chance}%, ${r.mm} mm khoảng ${r.at}`;
      case "air": return `có thể gặp không khí xấu: US AQI ${r.aqi} lúc ${r.at}`;
      case "cold": return `rơi vào ngày rét hại: trung bình ${r.mean} °C`;
      case "closed": return r.untimed || r.hours === "Closed" ? "có thể đóng cửa hôm đó" : `có thể đóng cửa lúc đó: mở ${r.hours} hôm ấy`;
      case "holiday": return r.closedHere ? `có thể đóng cửa dịp ${r.nameVi}` : `rơi vào ngày lễ (${r.nameVi}), các nơi có thể đổi giờ`;
      default: return "";
    }
  },
  ask(item, weather) {
    if (item.kind === "tour") return weather ? "Gợi ý một lựa chọn trong nhà lúc đó, và một chỗ ăn trong nhà gần đó từ Hanoi Eats." : "Kế hoạch này còn ổn không, và lúc đó có gì trong nhà?";
    if (item.kind === "stay") return weather ? "Tối đó gần homestay tôi làm được gì trong nhà?" : "Tối đó gần homestay có gì mở cửa?";
    return weather ? "Tìm giúp tôi một quán gần đó không phải quán vỉa hè, mở lúc đó, và một điểm tham quan trong nhà gần đó từ Hanoi Footsteps." : "Tìm giúp tôi một quán gần đó mở lúc đó.";
  },
};
