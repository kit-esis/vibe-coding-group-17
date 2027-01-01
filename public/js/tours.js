"use strict";

const tourState = {selecting:false, editing:null, pois:[], layers:[], token:0, abort:null, active:null};
const tourModes = {foot:"Zu Fuß", bike:"Fahrrad", car:"Auto"};
const tourEl = id => document.getElementById(id);
async function tourApi(url, options) {
  const r = await fetch(url, options);
  if (!r.ok) throw new Error("Tour-Anfrage fehlgeschlagen");
  return r.status === 204 ? null : r.json();
}
function tourButton(label, action) {
  const b = document.createElement("button");
  b.type = "button"; b.textContent = label; b.onclick = action; return b;
}
function tourIds(t) { return (t.pois || []).map(p => typeof p === "string" ? p : p.id); }
function clearTourLayers() {
  ++tourState.token;
  if (tourState.abort) tourState.abort.abort();
  tourState.layers.forEach(l => map.removeLayer(l));
  tourState.layers = []; tourState.active = null;
  tourEl("closeTourBtn").hidden = true;
  tourEl("tourStatus").textContent = "";
}
function endTourEdit() {
  tourState.selecting = false; tourState.editing = null; tourState.pois = [];
  tourEl("tourEditor").hidden = true; tourEl("tourEditor").replaceChildren();
  tourEl("newTourBtn").hidden = false; tourEl("tourItems").hidden = false;
  tourEl("map").classList.remove("selecting"); updateVisibility();
  tourEl("tourStatus").textContent = "";
}
async function loadTours() {
  const list = tourEl("tourItems");
  try {
    const tours = await tourApi("/api/tours");
    list.replaceChildren();
    if (!tours.length) list.textContent = "Noch keine Touren vorhanden.";
    for (const t of tours) {
      const row = document.createElement("div");
      row.append(tourButton(t.name + " · " + (tourModes[t.mode] || ""), () => showTour(t)),
        tourButton("Bearbeiten", () => openTourEditor(t)),
        tourButton("Löschen", async () => {
          if (!confirm("Tour wirklich löschen?")) return;
          try {
            await tourApi("/api/tours/" + encodeURIComponent(t.id), {method:"DELETE"});
            if (tourState.active === t.id) clearTourLayers();
            await loadTours();
          } catch (_) { tourEl("tourStatus").textContent = "Tour konnte nicht gelöscht werden."; }
        }));
      list.append(row);
    }
  } catch (_) { tourEl("tourStatus").textContent = "Touren konnten nicht geladen werden."; }
}
function openTourEditor(t = null) {
  clearTourLayers();
  tourState.selecting = true; tourState.editing = t; tourState.pois = t ? tourIds(t) : [];
  tourEl("newTourBtn").hidden = true; tourEl("tourItems").hidden = true;
  tourEl("tourEditor").hidden = false; tourEl("map").classList.add("selecting");
  const editor = tourEl("tourEditor"); editor.replaceChildren();
  const heading = document.createElement("h3"); heading.textContent = t ? "Tour bearbeiten" : "Neue Tour";
  const nameLabel = document.createElement("label"); nameLabel.textContent = "Name"; nameLabel.htmlFor = "tourName";
  const name = document.createElement("input"); name.id = "tourName"; name.required = true; name.value = t?.name || "";
  const modeLabel = document.createElement("label"); modeLabel.textContent = "Fortbewegung"; modeLabel.htmlFor = "tourMode";
  const mode = document.createElement("select"); mode.id = "tourMode";
  for (const [value, label] of Object.entries(tourModes)) {
    const o = document.createElement("option"); o.value = value; o.textContent = label; mode.append(o);
  }
  mode.value = t?.mode || "foot";
  const hint = document.createElement("p"); hint.textContent = "POIs auf der Karte anklicken, um sie hinzuzufügen oder zu entfernen. Mindestens zwei auswählen.";
  const list = document.createElement("ol"); list.id = "tourPoiOrder";
  const save = tourButton("Speichern", async () => {
    if (!name.value.trim() || tourState.pois.length < 2) {
      tourEl("tourStatus").textContent = "Bitte einen Namen und mindestens zwei POIs angeben."; return;
    }
    save.disabled = true;
    try {
      await tourApi(t ? "/api/tours/" + encodeURIComponent(t.id) : "/api/tours", {
        method:t ? "PUT" : "POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({name:name.value, mode:mode.value, pois:tourState.pois})
      });
      endTourEdit(); await loadTours();
    } catch (_) { tourEl("tourStatus").textContent = "Tour konnte nicht gespeichert werden."; }
    finally { save.disabled = false; }
  });
  editor.append(heading, nameLabel, name, modeLabel, mode, hint, list, save,
    tourButton("Abbrechen", endTourEdit));
  renderTourOrder(); updateVisibility(); name.focus();
}
function renderTourOrder() {
  const list = tourEl("tourPoiOrder"); if (!list) return;
  list.replaceChildren();
  tourState.pois.forEach((id, i) => {
    const li = document.createElement("li");
    li.append(document.createTextNode(allPois.find(p => p.id === id)?.title || "Unbekannter POI"));
    const move = delta => {
      const j = i + delta;
      if (j < 0 || j >= tourState.pois.length) return;
      [tourState.pois[i], tourState.pois[j]] = [tourState.pois[j], tourState.pois[i]];
      renderTourOrder();
    };
    const up = tourButton("↑", () => move(-1)); up.disabled = i === 0; up.setAttribute("aria-label","Nach oben");
    const down = tourButton("↓", () => move(1)); down.disabled = i === tourState.pois.length - 1; down.setAttribute("aria-label","Nach unten");
    li.append(up, down, tourButton("Entfernen", () => toggleTourPoi(id))); list.append(li);
  });
  tourEl("tourStatus").textContent = tourState.pois.length + " POIs ausgewählt";
}
function toggleTourPoi(id) {
  if (!tourState.selecting) return;
  const i = tourState.pois.indexOf(id);
  if (i < 0) tourState.pois.push(id); else tourState.pois.splice(i, 1);
  renderTourOrder();
}
async function showTour(t) {
  clearTourLayers(); hideRoute();
  const token = tourState.token;
  tourState.active = t.id; tourEl("closeTourBtn").hidden = false;
  const ids = tourIds(t), pois = ids.map(id => allPois.find(p => p.id === id)).filter(Boolean);
  for (const [i, p] of pois.entries()) {
    const pin = document.createElement("span"); pin.className = "tour-number"; pin.textContent = String(i + 1);
    const icon = L.divIcon({className:"tour-marker", html:pin, iconSize:[32,32], iconAnchor:[16,16]});
    const label = document.createElement("span"); label.textContent = (i + 1) + ". " + p.title;
    tourState.layers.push(L.marker([p.lat,p.lng], {icon, zIndexOffset:1000}).addTo(map).bindPopup(label));
  }
  if (pois.length) map.fitBounds(L.latLngBounds(pois.map(p => [p.lat,p.lng])), {padding:[35,35], maxZoom:16});
  if (pois.length < 2) { tourEl("tourStatus").textContent = "Mindestens zwei POIs für eine Route erforderlich."; return; }
  tourEl("tourStatus").textContent = "Route wird berechnet …";
  tourState.abort = new AbortController();
  try {
    const route = await fetchTourRoute(pois, t.mode, tourState.abort.signal);
    if (token !== tourState.token) return;
    tourState.layers.push(L.geoJSON(route.geometry, {style:{color:"#1769c2",weight:6,opacity:.85}}).addTo(map));
    const distance = route.distance >= 1000 ? (route.distance/1000).toLocaleString("de-DE",{maximumFractionDigits:1})+" km" : Math.round(route.distance)+" m";
    const minutes = Math.max(1,Math.ceil(route.duration/60));
    tourEl("tourStatus").textContent = distance + " · ca. " + minutes + " Min.";
  } catch (_) {
    if (token === tourState.token) tourEl("tourStatus").textContent = "Tourroute konnte nicht berechnet werden.";
  }
}
function initTours() {
  tourEl("tourBtn").onclick = () => {
    const panel = tourEl("tourPanel");
    if (!panel.hidden && tourState.selecting) endTourEdit();
    panel.hidden = !panel.hidden;
    tourEl("tourBtn").setAttribute("aria-expanded",String(!panel.hidden));
    if (!panel.hidden) loadTours();
  };
  tourEl("newTourBtn").onclick = () => openTourEditor();
  tourEl("closeTourBtn").onclick = clearTourLayers;
}
window.addEventListener("load",initTours);

async function refreshActiveTour() {
  const id = tourState.active;
  try {
    const tours = await tourApi("/api/tours");
    if (tourState.active !== id) return;
    const tour = tours.find(t => t.id === id);
    if (tour) await showTour(tour);
    else clearTourLayers();
    await loadTours();
  } catch (_) {
    tourEl("tourStatus").textContent = "Tour konnte nicht aktualisiert werden.";
  }
}
