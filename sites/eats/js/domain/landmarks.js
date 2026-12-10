/**
 * Places a visitor knows by name, for "Where" in the search bar. Walk times and the
 * "nearest first" order are measured from the one picked.
 */
export const LANDMARKS = [
  { id: "lake", name: "Hoàn Kiếm Lake", lat: 21.0287, lng: 105.8524 },
  { id: "old-quarter", name: "Old Quarter (Đồng Xuân Market)", lat: 21.0383, lng: 105.8497 },
  { id: "french-quarter", name: "French Quarter (Opera House)", lat: 21.0245, lng: 105.8575 },
  { id: "temple-of-literature", name: "Temple of Literature", lat: 21.0275, lng: 105.8355 },
  { id: "mausoleum", name: "Ba Đình (Hồ Chí Minh Mausoleum)", lat: 21.0368, lng: 105.8346 },
  { id: "west-lake", name: "West Lake (Trúc Bạch)", lat: 21.0470, lng: 105.8400 },
];

export function landmark(id) {
  return LANDMARKS.find((l) => l.id === id) ?? LANDMARKS[0];
}
