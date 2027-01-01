"use strict";

// OSRM provides separate routing servers for each travel mode.
const routeServers = {
  foot: "https://routing.openstreetmap.de/routed-foot",
  bike: "https://routing.openstreetmap.de/routed-bike",
  car: "https://routing.openstreetmap.de/routed-car"
};
let routeTarget = null, routeLayer = null, routeRequest = 0, routeAbort = null;
const routePanel = document.getElementById("routePanel");
const routeMode = document.getElementById("routeMode");
const routeStatus = document.getElementById("routeStatus");

function routeButton(coords, name) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "route-button";
  button.textContent = "Route hierher";
  button.addEventListener("click", e => {
    e.stopPropagation();
    routeTarget = {coords, name};
    routePanel.hidden = false;
    document.getElementById("routeTitle").textContent = "Route: " + name;
    document.getElementById("searchResults").hidden = true;
    calculateRoute();
  });
  return button;
}
function clearRoute() {
  if (routeLayer) map.removeLayer(routeLayer);
  routeLayer = null;
}
function hideRoute() {
  ++routeRequest;
  if (routeAbort) routeAbort.abort();
  clearRoute();
  routeTarget = null;
  routePanel.hidden = true;
  routeStatus.textContent = "";
}
document.getElementById("hideRoute").addEventListener("click", hideRoute);
routeMode.addEventListener("change", () => { if (routeTarget) calculateRoute(); });

async function calculateRoute() {
  const token = ++routeRequest;
  if (routeAbort) routeAbort.abort();
  clearRoute();
  if (!routeTarget) return;
  const target = routeTarget.coords, mode = routeMode.value;
  if (!navigator.geolocation) {
    routeStatus.textContent = "Standortbestimmung wird von diesem Browser nicht unterstützt.";
    return;
  }
  routeStatus.textContent = "Standort wird ermittelt …";
  try {
    const position = await new Promise((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(resolve, reject, {timeout: 15000, maximumAge: 30000}));
    if (token !== routeRequest) return;
    routeStatus.textContent = "Route wird berechnet …";
    const {latitude, longitude} = position.coords;
    const coordinates = longitude + "," + latitude + ";" + Number(target[1]) + "," + Number(target[0]);
    routeAbort = new AbortController();
    const response = await fetch(routeServers[mode] + "/route/v1/driving/" + coordinates +
      "?overview=full&geometries=geojson&steps=false", {signal: routeAbort.signal});
    if (!response.ok) throw new Error("Routing nicht verfügbar");
    const data = await response.json();
    if (token !== routeRequest) return;
    if (data.code !== "Ok" || !data.routes?.length) throw new Error("Keine Route gefunden");
    const route = data.routes[0];
    routeLayer = L.geoJSON(route.geometry, {style: {color: "#1769c2", weight: 6, opacity: 0.85}}).addTo(map);
    map.fitBounds(routeLayer.getBounds(), {padding: [35, 35], maxZoom: 16});
    const distance = route.distance >= 1000 ? (route.distance / 1000).toLocaleString("de-DE", {maximumFractionDigits: 1}) + " km" : Math.round(route.distance) + " m";
    const minutes = Math.max(1, Math.ceil(route.duration / 60));
    const duration = minutes >= 60 ? Math.floor(minutes / 60) + " Std. " + (minutes % 60) + " Min." : minutes + " Min.";
    routeStatus.textContent = distance + " · ca. " + duration;
  } catch (err) {
    if (token !== routeRequest || err.name === "AbortError") return;
    if (err.code === 1) routeStatus.textContent = "Standortzugriff verweigert. Bitte erlaube den Standortzugriff in den Browser-Einstellungen.";
    else if (err.code === 2 || err.code === 3) routeStatus.textContent = "Dein Standort konnte nicht ermittelt werden. Bitte versuche es erneut.";
    else routeStatus.textContent = "Route konnte nicht berechnet werden. Bitte versuche es erneut.";
  }
}

// Shared OSRM servers for routes between ordered POIs.
async function fetchTourRoute(pois, mode, signal) {
  const coordinates = pois.map(p => Number(p.lng) + "," + Number(p.lat)).join(";");
  const response = await fetch(routeServers[mode] + "/route/v1/driving/" + coordinates +
    "?overview=full&geometries=geojson&steps=false", {signal});
  if (!response.ok) throw new Error("Routing nicht verfügbar");
  const data = await response.json();
  if (data.code !== "Ok" || !data.routes?.length) throw new Error("Keine Route gefunden");
  return data.routes[0];
}
