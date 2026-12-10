/**
 * The map's tile provider. OpenStreetMap's tiles are free with attribution for light use
 * (see https://operations.osmfoundation.org/policies/tiles/). Before real traffic, switch
 * to a provider with a plan, here only.
 */
export const TILES = {
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  maxZoom: 19,
};
