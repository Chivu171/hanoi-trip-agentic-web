/** What each amenity id in the data means, in the words guests see. */
export const AMENITIES = {
  wifi: "Wi-Fi",
  ac: "Air conditioning",
  breakfast: "Breakfast included",
  kitchen: "Kitchen",
  rooftop: "Roof terrace",
  garden: "Garden",
  lift: "Lift",
  "step-free": "Step-free room",
  laundry: "Laundry",
  "airport-pickup": "Airport pickup",
  "bike-rental": "Bikes to borrow",
  "lake-view": "Lake view",
  quiet: "Quiet at night",
  family: "Family rooms",
  workspace: "Desk for work",
};

/** The amenities people filter by most, in the order the filter shows them. */
export const FILTER_AMENITIES = ["breakfast", "lake-view", "lift", "step-free", "kitchen", "quiet", "family"];

export function amenityLabel(id) {
  return AMENITIES[id] || id;
}
