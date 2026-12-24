"use strict";

const tourState = { selecting:false, pois:[], name:"", mode:"foot", route:null, markers:[] };

async function tourApi(url, options){
  const r = await fetch(url, options);
  if(!r.ok) throw new Error("Tour Anfrage fehlgeschlagen");
  return r.status === 204 ? null : r.json();
}

function initTours(){
  const btn=document.getElementById("tourBtn");
  const panel=document.getElementById("tourPanel");
  if(!btn||!panel)return;
  btn.onclick=()=>{panel.hidden=!panel.hidden;if(!panel.hidden)loadTours();};
  document.getElementById("newTourBtn")?.addEventListener("click",startTour);
}

async function loadTours(){
  const list=document.getElementById("tourItems");
  if(!list)return;
  const tours=await tourApi("/api/tours");
  list.replaceChildren();
  tours.forEach(t=>{
    const row=document.createElement("div");
    const show=document.createElement("button");
    show.textContent=t.name+" ("+t.mode+")";
    show.onclick=()=>showTour(t);
    const del=document.createElement("button");
    del.textContent="Löschen";
    del.onclick=async()=>{await tourApi('/api/tours/'+t.id,{method:'DELETE'});loadTours();};
    row.append(show,del);list.append(row);
  });
}

function startTour(){
  const name=prompt("Name der Tour:");
  if(!name)return;
  tourState.name=name;
  tourState.mode=prompt("Fortbewegung (foot, bike, car):","foot")||"foot";
  tourState.pois=[];
  tourState.selecting=true;
  document.getElementById("status").textContent="POIs auf der Karte anklicken (mindestens zwei).";
}

window.addEventListener("mapPoiSelected",e=>{
  if(!tourState.selecting)return;
  tourState.pois.push(e.detail);
  if(tourState.pois.length>=2){
    saveTour();
  }
});

async function saveTour(){
  await tourApi('/api/tours',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:tourState.name,mode:tourState.mode,pois:tourState.pois})});
  tourState.selecting=false;
  loadTours();
}

async function showTour(tour){
  if(!window.map)return;
  if(tourState.route)window.map.removeLayer(tourState.route);
  const coords=tour.pois.map(p=>p.lng+","+p.lat).join(";");
  const mode=tour.mode||"foot";
  const r=await fetch("https://router.project-osrm.org/route/v1/"+mode+"/"+coords+"?overview=full&geometries=geojson");
  const data=await r.json();
  tourState.route=L.geoJSON(data.routes[0].geometry).addTo(window.map);
  document.getElementById("status").textContent=Math.round(data.routes[0].distance)+" m, "+Math.round(data.routes[0].duration/60)+" min";
}

window.addEventListener("load",initTours);
