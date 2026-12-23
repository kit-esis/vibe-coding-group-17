"use strict";

const karlsruhe = [49.0069, 8.4037];
const map = L.map("map").setView(karlsruhe, 13);

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap contributors'
}).addTo(map);

let creating = false;
let selected = null;
let markers = [];

const form = document.getElementById("poiForm");
const newBtn = document.getElementById("newPoiBtn");

newBtn.onclick = () => {
  creating = true;
  alert("Bitte Ort auf der Karte auswählen");
};

document.getElementById("cancelPoi").onclick = () => form.hidden = true;

map.on("click", async e => {
  if (!creating) return;
  selected = e.latlng;
  const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${e.latlng.lat}&lon=${e.latlng.lng}`);
  const data = await res.json();
  document.getElementById("address").value = data.display_name || "";
  form.hidden = false;
  creating = false;
});

form.onsubmit = async e => {
  e.preventDefault();
  await fetch("/api/pois", {
    method: "POST",
    headers: {"Content-Type":"application/json"},
    body: JSON.stringify({
      title: title.value,
      description: description.value,
      address: address.value,
      author: author.value,
      lat: selected.lat,
      lng: selected.lng
    })
  });
  form.reset();
  form.hidden = true;
  loadPois();
};

async function loadPois() {
  markers.forEach(m => map.removeLayer(m));
  markers = [];
  const pois = await fetch("/api/pois").then(r => r.json());
  pois.forEach(p => {
    const marker = L.marker([p.lat, p.lng]).addTo(map);
    marker.bindPopup(`<b>${p.title}</b><br>${p.description}<br>${p.address}<br>von ${p.author}<br><button onclick="deletePoi('${p.id}')">Löschen</button>`);
    markers.push(marker);
  });
}

window.deletePoi = async id => {
  if (!confirm("POI wirklich löschen?")) return;
  await fetch(`/api/pois/${id}`, {method:"DELETE"});
  loadPois();
};

loadPois();
