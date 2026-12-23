// The Hanoi Footsteps sights as places other sites can measure from.
// Hanoi Eats is asked "lunch near the Temple of Literature" by the Footsteps assistant, and
// Footsteps is asked about sights by the Stays assistant: a small model does not always look
// the street up first, so both know the sights by name too, in English and Vietnamese.
// These are the places of sites/tours/data/places.json; a test keeps id, names and point equal.
// `street` is the street to ask about, without a house number; `aliases` are names visitors use.
import { words } from "./day-words.js";

export const SIGHT_PLACES = [
  { id: "hoan-kiem-lake", name: "Hoàn Kiếm Lake", nameVi: "Hồ Hoàn Kiếm", street: "Đinh Tiên Hoàng", point: { lat: 21.02889, lng: 105.8525 }, aliases: ["Hồ Gươm", "Hoan Kiem Lake", "Sword Lake", "Turtle Tower", "Tháp Rùa", "Lý Thái Tổ statue", "Tượng đài Lý Thái Tổ"] },
  { id: "ngoc-son-temple", name: "Ngọc Sơn Temple & Thê Húc Bridge", nameVi: "Đền Ngọc Sơn", street: "Đinh Tiên Hoàng", point: { lat: 21.03069, lng: 105.85239 }, aliases: ["Ngọc Sơn", "Ngoc Son Temple", "Thê Húc", "Cầu Thê Húc", "Huc Bridge"] },
  { id: "temple-of-literature", name: "Temple of Literature", nameVi: "Văn Miếu – Quốc Tử Giám", street: "Quốc Tử Giám", point: { lat: 21.02861, lng: 105.83556 }, aliases: ["Văn Miếu", "Van Mieu", "Quốc Tử Giám"] },
  { id: "hoa-lo-prison", name: "Hỏa Lò Prison", nameVi: "Di tích Nhà tù Hỏa Lò", street: "Hỏa Lò", point: { lat: 21.02528, lng: 105.84639 }, aliases: ["Hỏa Lò", "Hoả Lò", "Hanoi Hilton", "Maison Centrale", "Nhà tù Hỏa Lò"] },
  { id: "ho-chi-minh-mausoleum", name: "Hồ Chí Minh Mausoleum", nameVi: "Lăng Chủ tịch Hồ Chí Minh", street: "Ba Đình Square", point: { lat: 21.03667, lng: 105.83472 }, aliases: ["Lăng Bác", "Lăng Hồ Chí Minh", "Ho Chi Minh Mausoleum", "mausoleum", "Uncle Ho's Mausoleum", "Ba Đình Square", "Quảng trường Ba Đình"] },
  { id: "one-pillar-pagoda", name: "One Pillar Pagoda", nameVi: "Chùa Một Cột", street: "Chùa Một Cột", point: { lat: 21.03588, lng: 105.83363 }, aliases: ["Chua Mot Cot", "One Pillar"] },
  { id: "imperial-citadel", name: "Imperial Citadel of Thăng Long", nameVi: "Hoàng thành Thăng Long", street: "Hoàng Diệu", point: { lat: 21.03741, lng: 105.84043 }, aliases: ["Imperial Citadel", "Thăng Long Citadel", "Hoàng thành", "Hoàng Thành Thăng Long"] },
  { id: "long-bien-bridge", name: "Long Biên Bridge", nameVi: "Cầu Long Biên", street: "Long Biên", point: { lat: 21.04333, lng: 105.85889 }, aliases: ["Long Bien Bridge"] },
  { id: "dong-xuan-market", name: "Đồng Xuân Market", nameVi: "Chợ Đồng Xuân", street: "Đồng Xuân", point: { lat: 21.03816, lng: 105.85003 }, aliases: ["Dong Xuan Market"] },
  { id: "st-josephs-cathedral", name: "St Joseph's Cathedral", nameVi: "Nhà thờ Lớn Hà Nội", street: "Nhà Chung", point: { lat: 21.0286, lng: 105.849 }, aliases: ["St Joseph", "Saint Joseph's Cathedral", "Nhà thờ Lớn", "Nha tho lon", "Hanoi Cathedral"] },
  { id: "tran-quoc-pagoda", name: "Trấn Quốc Pagoda", nameVi: "Chùa Trấn Quốc", street: "Thanh Niên", point: { lat: 21.0479, lng: 105.837 }, aliases: ["Tran Quoc Pagoda", "Trấn Quốc"] },
  { id: "museum-of-ethnology", name: "Vietnam Museum of Ethnology", nameVi: "Bảo tàng Dân tộc học Việt Nam", street: "Nguyễn Văn Huyên", point: { lat: 21.0406, lng: 105.799 }, aliases: ["Museum of Ethnology", "Ethnology Museum", "Bảo tàng Dân tộc học"] },
  { id: "water-puppet-theatre", name: "Thăng Long Water Puppet Theatre", nameVi: "Nhà hát Múa rối Thăng Long", street: "Đinh Tiên Hoàng", point: { lat: 21.03167, lng: 105.85339 }, aliases: ["Water Puppet Theatre", "Water Puppet Theater", "water puppets", "water puppet show", "water puppet", "Múa rối nước", "Múa rối", "Nhà hát múa rối"] },
  { id: "weekend-night-market", name: "Old Quarter Night Market", nameVi: "Chợ đêm phố cổ", street: "Hàng Đào", point: { lat: 21.036, lng: 105.8507 }, aliases: ["Night Market", "Weekend Night Market", "Chợ đêm", "Chợ đêm Hàng Đào"] },
  { id: "train-street", name: "Train Street", nameVi: "Phố đường tàu", street: "Phùng Hưng", point: { lat: 21.02948, lng: 105.84315 }, aliases: ["Hanoi Train Street", "Phố Đường Tàu", "đường tàu"] },
];

/** Every name a sight goes by, folded: ["temple of literature", "van mieu quoc tu giam", "van mieu", …]. */
export function sightNames(sight) {
  return [sight.name, sight.nameVi, ...sight.aliases].map((name) => words(name).join(" "));
}

/** The sight a text names ("lunch near Văn Miếu", "bun cha gan lang bac"), the longest name first, or null. */
export function sightPlaceIn(text) {
  const said = ` ${words(text).join(" ")} `;
  let best = null;
  for (const sight of SIGHT_PLACES) {
    for (const name of sightNames(sight)) {
      if (said.includes(` ${name} `) && (!best || name.length > best.length)) best = { sight, length: name.length };
    }
  }
  return best?.sight ?? null;
}
