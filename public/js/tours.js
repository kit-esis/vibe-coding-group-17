"use strict";

const tourState = { selecting: false, pois: [], mode: null, route: null };
const tourMap = () => window.map || null;

async function tourApi(url, options) {
  const r = await fetch(url, options);
  if (!r.ok) throw new Error("Tour Anfrage fehlgeschlagen");
  return r.status === 204 ? null : r.json();
}

function initTours() {
  const btn = document.getElementById("tourBtn");
  const panel = document.getElementById("tourPanel");
  if (!btn || !panel) return;
  btn.onclick = () => { panel.hidden = !panel.hidden; loadTours(); };
  document.getElementById("newTourBtn").onclick = startTour;
}

async function loadTours() {
  const list = document.getElementById("tourItems");
  if (!list) return;
  const tours = await tourApi("/api/tours");
  list.replaceChildren();
  tours.forEach(t => {
    const b = document.createElement("button");
    b.textContent = t.name + " (" + t.mode + ")";
    b.onclick = () => showTour(t);
    list.append(b);
  });
}

function startTour() {
  const name = prompt("Name der Tour:");
  if (!name) return;
  const mode = prompt("Fortbewegung (foot, bike, car):", "foot");
  tourState.selecting = true;
  tourState.pois = [];
  tourState.mode = mode;
  window.alert("Klicken Sie mindestens zwei POIs auf der Karte an.");
}

async function saveTour() {
  if (tourState.pois.length < 2) return;
  await tourApi("/api/tours", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(tourState)});
  tourState.selecting = false;
  loadTours();
}

async function showTour(tour) {
  if (!tourMap()) return;
  const coords = tour.pois.map(p => p.lat + "," + p.lng).join(";");
  const r = await fetch("https://router.project-osrm.org/route/v1/foot/" + coords + "?overview=full&geometries=geojson");
  const data = await r.json();
  if (tourState.route) tourMap().removeLayer(tourState.route);
  tourState.route = L.geoJSON(data.routes[0].geometry).addTo(tourMap());
}

window.addEventListener("load", initTours);
