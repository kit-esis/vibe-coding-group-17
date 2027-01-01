"use strict";

const tourPanel = document.getElementById("tourPanel");
const tourRoutePanel = document.getElementById("tourRoutePanel");
let draft = null, tourLayers = [], tourRequest = 0, tourAbort = null;
const stopId = p => String(typeof p === "object" && p !== null ? p.id : p);
window.tourPicking = () => !!draft;
async function tourApi(url, options) {
  const r = await fetch(url, options);
  if (!r.ok) throw new Error("Tour-Anfrage fehlgeschlagen.");
  return r.status === 204 ? null : r.json();
}
function element(tag, text) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  return el;
}
function action(text, fn) {
  const b = element("button", text);
  b.type = "button";
  b.onclick = fn;
  return b;
}
function hideTour() {
  ++tourRequest;
  tourAbort?.abort();
  tourLayers.forEach(l => map.removeLayer(l));
  tourLayers = [];
  tourRoutePanel.hidden = true;
}
document.getElementById("hideTourRoute").onclick = hideTour;
document.getElementById("tourBtn").onclick = () => {
  if (draft) { document.getElementById("tourEditor").scrollIntoView(); return; }
  tourPanel.hidden = !tourPanel.hidden;
  if (!tourPanel.hidden) loadTours();
};
document.getElementById("newTourBtn").onclick = () => openTourEditor();
async function loadTours() {
  const list = document.getElementById("tourItems");
  list.textContent = "Touren werden geladen …";
  try {
    const tours = await tourApi("/api/tours");
    list.replaceChildren();
    if (!tours.length) list.textContent = "Noch keine Touren vorhanden.";
    for (const t of tours) {
      const row = element("div");
      row.className = "tour-row";
      row.append(action(t.name, () => showTour(t)),
        action("Bearbeiten", () => openTourEditor(t)),
        action("Löschen", async () => {
          if (!confirm("Tour wirklich löschen?")) return;
          try {
            await tourApi("/api/tours/" + encodeURIComponent(t.id), {method:"DELETE"});
            hideTour(); await loadTours();
          } catch (_) { alert("Tour konnte nicht gelöscht werden."); }
        }));
      list.append(row);
    }
  } catch (_) { list.textContent = "Touren konnten nicht geladen werden."; }
}
function openTourEditor(existing = null) {
  if (draft) return;
  hideTour();
  tourPanel.hidden = true;
  draft = {id:existing?.id, pois:(existing?.pois || []).map(stopId)};
  const editor = element("section");
  editor.id = "tourEditor";
  editor.setAttribute("aria-label", "Tour bearbeiten");
  const heading = element("h2", existing ? "Tour bearbeiten" : "Neue Tour");
  const name = element("input");
  name.required = true; name.placeholder = "Name der Tour"; name.value = existing?.name || "";
  const nameLabel = element("label", "Name"); nameLabel.append(name);
  const mode = element("select");
  for (const [value, label] of [["foot","Zu Fuß"],["bike","Fahrrad"],["car","Auto"]]) {
    const opt = element("option", label); opt.value = value; mode.append(opt);
  }
  mode.value = existing?.mode || "foot";
  const modeLabel = element("label", "Fortbewegungsart"); modeLabel.append(mode);
  const help = element("p", "Klicke auf POI-Marker auf der Karte, um sie zur Tour hinzuzufügen.");
  const list = element("div");
  const message = element("p"); message.setAttribute("role","status");
  const save = action("Speichern", async () => {
    if (!name.value.trim() || draft.pois.length < 2) {
      message.textContent = "Bitte einen Namen und mindestens zwei POIs angeben."; return;
    }
    save.disabled = true;
    try {
      await tourApi(draft.id ? "/api/tours/" + encodeURIComponent(draft.id) : "/api/tours", {
        method:draft.id ? "PUT" : "POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({name:name.value, mode:mode.value, pois:draft.pois})
      });
      close(); await loadTours();
    } catch (_) { message.textContent = "Tour konnte nicht gespeichert werden."; save.disabled = false; }
  });
  const close = () => { draft = null; editor.remove(); tourPanel.hidden = false; };
  function render() {
    list.replaceChildren();
    draft.pois.forEach((id, i) => {
      const p = allPois.find(x => String(x.id) === id);
      const row = element("div"); row.className = "tour-row";
      row.append(element("span", (i+1) + ". " + (p?.title || "Unbekannter POI")));
      for (const [label, delta] of [["↑",-1],["↓",1]]) {
        const b = action(label, () => {
          const j = i + delta;
          if (j < 0 || j >= draft.pois.length) return;
          [draft.pois[i],draft.pois[j]] = [draft.pois[j],draft.pois[i]]; render();
        });
        b.disabled = i+delta < 0 || i+delta >= draft.pois.length;
        b.setAttribute("aria-label", label === "↑" ? "Nach oben" : "Nach unten"); row.append(b);
      }
      row.append(action("Entfernen", () => {draft.pois.splice(i,1); render();}));
      list.append(row);
    });
  }
  draft.render = render;
  editor.append(heading, nameLabel, modeLabel, help, list, message, save, action("Abbrechen", close));
  document.getElementById("map").before(editor);
  render(); name.focus();
}
window.addEventListener("tourPick", e => {
  if (!draft) return;
  const id = String(e.detail);
  if (!draft.pois.includes(id)) draft.pois.push(id);
  draft.render();
});
async function showTour(t) {
  hideRoute();
  hideTour();
  const token = tourRequest;
  const stops = t.pois.map(stopId).map(id => allPois.find(p => String(p.id) === id)).filter(Boolean);
  if (stops.length < 2) { alert("Die Tour hat weniger als zwei verfügbare POIs."); return; }
  tourPanel.hidden = true;
  tourRoutePanel.hidden = false;
  const status = document.getElementById("tourRouteStatus");
  status.textContent = t.name + " · Route wird berechnet …";
  const bounds = L.latLngBounds(stops.map(p => [p.lat,p.lng]));
  stops.forEach((p,i) => {
    const number = element("span", String(i+1)); number.className = "tour-number";
    const marker = L.marker([p.lat,p.lng], {icon:L.divIcon({className:"tour-marker",html:number,iconSize:[32,32],iconAnchor:[16,16]})});
    marker.bindPopup(popupContent(p)); marker.addTo(map); tourLayers.push(marker);
  });
  map.fitBounds(bounds,{padding:[35,35],maxZoom:16});
  const mode = ["foot","bike","car"].includes(t.mode) ? t.mode : "foot";
  tourAbort = new AbortController();
  try {
    const coords = stops.map(p => Number(p.lng)+","+Number(p.lat)).join(";");
    const response = await fetch(routeServers[mode]+"/route/v1/driving/"+coords+
      "?overview=full&geometries=geojson&steps=false",{signal:tourAbort.signal});
    if (!response.ok) throw new Error("Routing nicht verfügbar");
    const data = await response.json();
    if (token !== tourRequest) return;
    if (data.code !== "Ok" || !data.routes?.length) throw new Error("Keine Route");
    const route = data.routes[0];
    const line = L.geoJSON(route.geometry,{style:{color:"#1769c2",weight:6,opacity:.85}}).addTo(map);
    tourLayers.push(line);
    const km = (route.distance/1000).toLocaleString("de-DE",{maximumFractionDigits:2});
    const minutes = Math.max(1,Math.ceil(route.duration/60));
    status.textContent = t.name + " · " + km + " km · ca. " + minutes + " Min.";
    bounds.extend(line.getBounds()); map.fitBounds(bounds,{padding:[35,35],maxZoom:16});
  } catch (err) {
    if (token === tourRequest && err.name !== "AbortError")
      status.textContent = t.name + " · Route konnte nicht berechnet werden.";
  }
}
