// The Hanoi Stays homestays as places other sites can measure from.
// Hanoi Eats is asked "phở near Silk Street Loft" by the Stays assistant: a small model does
// not always look the street up first, so Eats knows the homestays by name too.
// These are the sample listings of sites/stays/data/homestays.json; a test keeps them equal.
import { words } from "./day-words.js";

export const STAY_PLACES = [
  { id: "lantern-lane", name: "Lantern Lane House", street: "Hàng Bạc", point: { lat: 21.0341, lng: 105.8529 } },
  { id: "tile-roof-hostel-home", name: "Tile Roof Homestay", street: "Tạ Hiện", point: { lat: 21.0355, lng: 105.8518 } },
  { id: "silk-street-loft", name: "Silk Street Loft", street: "Hàng Gai", point: { lat: 21.0316, lng: 105.8497 } },
  { id: "old-well-courtyard", name: "Old Well Courtyard", street: "Hàng Buồm", point: { lat: 21.0369, lng: 105.8505 } },
  { id: "bamboo-shutters", name: "Bamboo Shutters Stay", street: "Hàng Bè", point: { lat: 21.0332, lng: 105.8546 } },
  { id: "lakeview-tube-house", name: "Lakeview Tube House", street: "Lê Thái Tổ", point: { lat: 21.0302, lng: 105.8509 } },
  { id: "opera-lane-residence", name: "Opera Lane Residence", street: "Tràng Tiền", point: { lat: 21.0248, lng: 105.8556 } },
  { id: "frangipani-villa", name: "Frangipani Villa", street: "Bà Triệu", point: { lat: 21.0187, lng: 105.8496 } },
  { id: "lotus-pond-house", name: "Lotus Pond House", street: "Quảng An", point: { lat: 21.0653, lng: 105.8269 } },
  { id: "truc-bach-lakeside", name: "Trúc Bạch Lakeside Rooms", street: "Trúc Bạch", point: { lat: 21.0462, lng: 105.8398 } },
  { id: "literature-garden", name: "Literature Garden Homestay", street: "Quốc Tử Giám", point: { lat: 21.0262, lng: 105.8368 } },
  { id: "night-market-nest", name: "Night Market Nest", street: "Hàng Đào", point: { lat: 21.0349, lng: 105.8507 } },
];

// "Lotus Pond" is enough: the last word is often dropped when it only says what kind of place it is.
const KIND = /\s+(house|homestay|stay|rooms|residence|villa|loft|courtyard|nest)$/;

/** The homestay a text names ("bún chả gần Silk Street Loft"), or null. */
export function stayPlaceIn(text) {
  const said = ` ${words(text).join(" ")} `;
  return STAY_PLACES.find((place) => {
    const name = words(place.name).join(" ");
    const short = name.replace(KIND, "");
    return said.includes(` ${name} `) || (short !== name && short.split(" ").length >= 2 && said.includes(` ${short} `));
  }) ?? null;
}
