"use strict";
// Leaflet needs to recalculate its viewport when the panels change size.
const mapElement = document.getElementById("map");
if (typeof ResizeObserver !== "undefined" && mapElement) {
  const observer = new ResizeObserver(() => {
    if (typeof map !== "undefined") map.invalidateSize({pan: false});
  });
  observer.observe(mapElement);
}
