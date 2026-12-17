/**
 * The map's look. OpenFreeMap serves vector tiles and ready-made styles built from
 * OpenStreetMap, free and with no key (https://openfreemap.org/). Its styles credit
 * OpenFreeMap, OpenMapTiles and OpenStreetMap on the map by themselves.
 *
 * To change the look, change `style` here only. Other OpenFreeMap styles: ".../styles/liberty"
 * (colourful, 3D buildings), ".../styles/bright". A MapTiler style works the same way
 * ("https://api.maptiler.com/maps/streets-v2/style.json?key=…") but needs a key locked to the
 * site's domain.
 */
export const MAP_STYLE = {
  style: "https://tiles.openfreemap.org/styles/positron",
  maxZoom: 18,
};
