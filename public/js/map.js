"use strict";

const map = L.map("map").setView([49.0069, 8.4037], 13);
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);

const $ = id => document.getElementById(id);
const form = $("poiForm"), dialog = $("poiDialog"), newBtn = $("newPoiBtn");
let creating = false, selected = null, editing = null, markers = [], request = 0;
let saving = false;
let allPois = [];
let searchTimer, searchVersion = 0, searchAbort;
let categories = [];
const activeFilters = new Set();
const categoryFor = id => categories.find(c => c.id === id) || categories.find(c => c.id === "sonstiges");

function matchesActiveFilters(category) {
  return activeFilters.size === 0 || activeFilters.has(category);
}
function poiMatchesFilters(p) {
  return matchesActiveFilters(categoryFor(p.category)?.id);
}
function updateVisibility() {
  for (const {marker, category} of markers) {
    if (!tourState.selecting && !matchesActiveFilters(category)) map.removeLayer(marker);
    else marker.addTo(map);
  }
  renderList();
  if (!$("searchResults").hidden) runSearch();
}
function setupCategories() {
  const select = $("category");
  for (const c of categories) {
    const option = document.createElement("option");
    option.value = c.id;
    option.textContent = c.icon + " " + c.name;
    select.append(option);
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = c.id;
    checkbox.checked = false;
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) activeFilters.add(c.id);
      else activeFilters.delete(c.id);
      updateVisibility();
    });
    label.append(checkbox, document.createTextNode(" " + c.icon + " " + c.name));
    $("filterOptions").append(label);
  }
}
$("filterBtn").onclick = () => {
  const panel = $("filterPanel");
  panel.hidden = !panel.hidden;
  $("filterBtn").setAttribute("aria-expanded", String(!panel.hidden));
};

function selectMode(on) {
  creating = on;
  newBtn.setAttribute("aria-pressed", String(on));
  newBtn.textContent = on ? "Auswahl abbrechen" : "Neuer POI";
  $("status").textContent = on ? "Bitte einen Ort auf der Karte auswählen." : "";
  $("map").classList.toggle("selecting", on);
}

newBtn.onclick = () => selectMode(!creating);

function openForm(point, poi = null) {
  request++;
  selected = point;
  editing = poi ? poi.id : null;
  form.reset();
  $("dialogTitle").textContent = poi ? "POI bearbeiten" : "Neuer POI";
  for (const key of ["title", "description", "address", "author"]) {
    $(key).value = poi?.[key] || "";
  }
  $("category").value = categoryFor(poi?.category)?.id || "sonstiges";
  dialog.showModal();
  $("title").focus();
}

map.on("click", async e => {
  if (!creating) return;
  selectMode(false);
  openForm(e.latlng);
  const token = request;
  const address = $("address");
  try {
    const response = await fetch("https://nominatim.openstreetmap.org/reverse?format=json&lat=" +
      encodeURIComponent(e.latlng.lat) + "&lon=" + encodeURIComponent(e.latlng.lng));
    if (!response.ok) return;
    const data = await response.json();
    if (token === request && dialog.open && !address.value) address.value = data.display_name || "";
  } catch (_) {
    // Adresse kann bei nicht verfügbarem Geocoder manuell eingegeben werden.
  }
});

$("cancelPoi").onclick = () => dialog.close();
dialog.addEventListener("close", () => { request++; newBtn.focus(); });

async function api(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error("Die Anfrage ist fehlgeschlagen.");
  return response.status === 204 ? null : response.json();
}

form.onsubmit = async e => {
  e.preventDefault();
  if (saving || !selected) return;
  saving = true;
  const submit = form.querySelector('[type="submit"]');
  submit.disabled = true;
  const body = Object.fromEntries(["title", "description", "address", "author", "category"].map(k => [k, $(k).value]));
  body.lat = selected.lat;
  body.lng = selected.lng;
  try {
    await api(editing ? "/api/pois/" + encodeURIComponent(editing) : "/api/pois", {
      method: editing ? "PUT" : "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify(body)
    });
    dialog.close();
    await loadPois();
  } catch (err) {
    alert("POI konnte nicht gespeichert oder geladen werden.");
  } finally {
    saving = false;
    submit.disabled = false;
  }
};

function popupContent(p) {
  const root = document.createElement("div");
  const heading = document.createElement("strong");
  heading.textContent = p.title;
  root.append(heading);
  for (const value of [categoryFor(p.category)?.name, p.description, p.address, "Von: " + p.author]) {
    const line = document.createElement("p");
    line.textContent = value || "";
    root.append(line);
  }
  const edit = document.createElement("button");
  edit.type = "button";
  edit.textContent = "Bearbeiten";
  edit.onclick = () => {
    map.closePopup();
    openForm(L.latLng(p.lat, p.lng), p);
  };
  const remove = document.createElement("button");
  remove.type = "button";
  remove.textContent = "Löschen";
  remove.onclick = async () => {
    if (!confirm("POI wirklich löschen?")) return;
    try {
      await api("/api/pois/" + encodeURIComponent(p.id), {method: "DELETE"});
      await loadPois();
    } catch (_) { alert("POI konnte nicht gelöscht werden."); }
  };
  root.append(routeButton([p.lat, p.lng], p.title), edit, remove);
  return root;
}

async function loadPois() {
  const pois = await api("/api/pois");
  allPois = pois;
  markers.forEach(({marker}) => map.removeLayer(marker));
  markers = pois.map(p => {
    const c = categoryFor(p.category);
    const pin = document.createElement("span");
    pin.className = "category-pin";
    pin.style.backgroundColor = c.color;
    pin.textContent = c.icon;
    const icon = L.divIcon({className: "category-marker", html: pin,
      iconSize: [36, 36], iconAnchor: [18, 36], popupAnchor: [0, -34]});
    const marker = L.marker([p.lat, p.lng], {icon, title: p.title + " – " + c.name});
    marker.bindPopup(popupContent(p));
    marker.on("click", () => {
      if (tourState.selecting) { map.closePopup(); toggleTourPoi(p.id); }
    });
    return {marker, category: c.id, id: p.id};
  });
  updateVisibility();
  if (tourState.active) await refreshActiveTour();
}
async function initialize() {
  newBtn.disabled = true;
  categories = await api("/api/categories");
  setupCategories();
  await loadPois();
  newBtn.disabled = false;
}
initialize().catch(() => { $("status").textContent = "POIs konnten nicht geladen werden."; });

function showPoi(id) {
  const entry = markers.find(m => m.id === id);
  if (!entry) return;
  // Ein aktiver Filter darf das ausgewählte Ergebnis nicht verstecken.
  if (activeFilters.size && !activeFilters.has(entry.category)) {
    activeFilters.add(entry.category);
    document.querySelectorAll("#filterOptions input").forEach(input => {
      if (input.value === entry.category) input.checked = true;
    });
    updateVisibility();
  }
  // Popup-Auto-Pan würde den ausgewählten Marker aus der Mitte verschieben.
  const popup = entry.marker.getPopup();
  const autoPan = popup.options.autoPan;
  popup.options.autoPan = false;
  map.stop();
  map.setView(entry.marker.getLatLng(), 16, {animate: false});
  entry.marker.openPopup();
  popup.options.autoPan = autoPan;
  $("searchResults").hidden = true;
}
function resultIcon(symbol, color) {
  const icon = document.createElement("span");
  icon.className = "result-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = symbol;
  if (color) icon.style.backgroundColor = color;
  return icon;
}
function resultText(title, subtitle) {
  const text = document.createElement("span");
  text.className = "result-text";
  const name = document.createElement("strong");
  name.textContent = title;
  text.append(name);
  if (subtitle) {
    const address = document.createElement("small");
    address.textContent = subtitle;
    text.append(address);
  }
  return text;
}
function poiButton(p) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "place-result";
  const c = categoryFor(p.category);
  const subtitle = [c?.name, p.address].filter(Boolean).join(" · ");
  button.append(resultIcon(c?.icon || "📍", c?.color), resultText(p.title, subtitle));
  button.onclick = () => showPoi(p.id);
  const row = document.createElement("div");
  row.className = "route-result-row";
  row.append(button, routeButton([p.lat, p.lng], p.title));
  return row;
}
function renderList() {
  const list = $("poiItems");
  list.replaceChildren();
  const visiblePois = allPois.filter(poiMatchesFilters);
  if (!visiblePois.length) list.textContent = activeFilters.size ? "Keine Orte für die gewählten Filter." : "Noch keine Orte vorhanden.";
  visiblePois.forEach(p => list.append(poiButton(p)));
}
$("listBtn").setAttribute("aria-expanded", "false");
$("listBtn").setAttribute("aria-controls", "poiList");
$("listBtn").onclick = () => {
  const list = $("poiList");
  list.hidden = !list.hidden;
  $("listBtn").setAttribute("aria-expanded", String(!list.hidden));
};
const searchBox = $("searchBox"), results = $("searchResults");
results.hidden = true;
function section(label) {
  const group = document.createElement("div");
  const heading = document.createElement("strong");
  heading.textContent = label;
  group.append(heading);
  results.append(group);
  return group;
}
function runSearch(immediate = false) {
  const q = searchBox.value.trim(), version = ++searchVersion;
  clearTimeout(searchTimer);
  if (searchAbort) searchAbort.abort();
  results.replaceChildren();
  results.hidden = !q;
  if (!q) return;
  const mine = section("Meine Orte");
  const matches = allPois.filter(p => poiMatchesFilters(p) && [p.title, p.address, categoryFor(p.category)?.name]
    .some(v => String(v || "").toLocaleLowerCase("de").includes(q.toLocaleLowerCase("de"))));
  matches.forEach(p => mine.append(poiButton(p)));
  if (!matches.length) mine.remove();
  const addresses = section("Adressen");
  if (q.length < 3) { addresses.append(document.createTextNode("Mindestens 3 Zeichen eingeben.")); return; }
  addresses.append(document.createTextNode("Suche läuft …"));
  const searchAddresses = async () => {
    searchAbort = new AbortController();
    try {
      const params = new URLSearchParams({q: q + ", Karlsruhe, Deutschland", format: "jsonv2", limit: "5", viewbox: "8.25,49.10,8.55,48.92", bounded: "1"});
      const response = await fetch("https://nominatim.openstreetmap.org/search?" + params, {signal: searchAbort.signal});
      if (!response.ok) throw new Error("Suche fehlgeschlagen");
      const places = await response.json();
      if (version !== searchVersion) return;
      addresses.replaceChildren();
      const heading = document.createElement("strong");
      heading.textContent = "Adressen";
      addresses.append(heading);
      if (!places.length) addresses.append(document.createTextNode("Keine Treffer."));
      for (const place of places) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "place-result";
        const parts = place.display_name.split(", ");
        button.append(resultIcon("📍"), resultText(parts.shift(), parts.join(", ")));
        button.onclick = () => {
          map.setView([Number(place.lat), Number(place.lon)], 16);
          results.hidden = true;
          searchBox.value = place.display_name;
        };
        const row = document.createElement("div");
        row.className = "route-result-row";
        row.append(button, routeButton([Number(place.lat), Number(place.lon)], place.display_name));
        addresses.append(row);
      }
      const attribution = document.createElement("small");
      attribution.className = "search-attribution";
      attribution.textContent = "Adressen: © OpenStreetMap / Nominatim";
      addresses.append(attribution);
    } catch (err) {
      if (err.name !== "AbortError" && version === searchVersion) addresses.textContent = "Adresssuche derzeit nicht verfügbar.";
    }
  };
  if (immediate) searchAddresses();
  else searchTimer = setTimeout(searchAddresses, 1000);
}
searchBox.addEventListener("input", () => runSearch());
$("clearSearch").onclick = () => {
  searchBox.value = "";
  runSearch();
  searchBox.focus();
};
$("searchForm").addEventListener("submit", e => {
  e.preventDefault();
  if (!searchBox.value.trim()) return;
  const first = results.querySelector(".place-result");
  if (first && !results.hidden) first.click();
  else runSearch(true);
});
