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
let categories = [];
const activeFilters = new Set();
const categoryFor = id => categories.find(c => c.id === id) || categories.find(c => c.id === "sonstiges");

function updateVisibility() {
  for (const {marker, category} of markers) {
    if (activeFilters.size > 0 && !activeFilters.has(category)) map.removeLayer(marker);
    else marker.addTo(map);
  }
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
  root.append(edit, remove);
  return root;
}

async function loadPois() {
  const pois = await api("/api/pois");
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
    return {marker, category: c.id};
  });
  updateVisibility();
}
async function initialize() {
  newBtn.disabled = true;
  categories = await api("/api/categories");
  setupCategories();
  await loadPois();
  newBtn.disabled = false;
}
initialize().catch(() => { $("status").textContent = "POIs konnten nicht geladen werden."; });
