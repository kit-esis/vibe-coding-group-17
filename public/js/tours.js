"use strict";

const tourState={selecting:false,editing:null,pois:[],name:"",mode:"foot",layers:[]};

async function tourApi(url,options){const r=await fetch(url,options);if(!r.ok)throw new Error("Tour Anfrage fehlgeschlagen");return r.status===204?null:r.json();}

function initTours(){
 const btn=document.getElementById("tourBtn"),panel=document.getElementById("tourPanel");
 if(!btn||!panel)return;
 btn.onclick=()=>{panel.hidden=!panel.hidden;if(!panel.hidden)loadTours();};
 document.getElementById("newTourBtn")?.addEventListener("click",()=>openTourDialog());
}

async function loadTours(){
 const list=document.getElementById("tourItems");if(!list)return;
 list.replaceChildren();
 (await tourApi("/api/tours")).forEach(t=>{
  const row=document.createElement("div");
  const open=document.createElement("button");open.textContent=t.name+" ("+t.mode+")";open.onclick=()=>showTour(t);
  const edit=document.createElement("button");edit.textContent="Bearbeiten";edit.onclick=()=>openTourDialog(t);
  const del=document.createElement("button");del.textContent="Löschen";del.onclick=async()=>{await tourApi('/api/tours/'+t.id,{method:'DELETE'});loadTours();};
  row.append(open,edit,del);list.append(row);
 });
}

function openTourDialog(existing=null){
 const d=document.createElement("dialog");
 d.innerHTML=`<form method="dialog"><h2>${existing?'Tour bearbeiten':'Neue Tour erstellen'}</h2><input id="tn" value="${existing?.name||''}" required><select id="tm"><option value="foot">Zu Fuß</option><option value="bike">Fahrrad</option><option value="car">Auto</option></select><p>POIs: ${existing?.pois.length||0}</p><button value="ok">Speichern</button><button value="cancel">Abbrechen</button></form>`;
 document.body.appendChild(d);d.showModal();
 d.addEventListener("close",()=>{
  if(d.returnValue!=="ok"){d.remove();return;}
  tourState.editing=existing?.id||null;tourState.name=d.querySelector('#tn').value;tourState.mode=d.querySelector('#tm').value;tourState.pois=existing?.pois||[];tourState.selecting=true;
  document.getElementById("status").textContent="POIs anklicken. Reihenfolge kann per Auswahl festgelegt werden.";
  d.remove();
 });
}

window.addEventListener("mapPoiSelected",e=>{
 if(!tourState.selecting)return;
 if(!tourState.pois.find(p=>p.id===e.detail.id))tourState.pois.push(e.detail);
 if(tourState.pois.length>=2)saveTour();
});

async function saveTour(){
 const body={name:tourState.name,mode:tourState.mode,pois:tourState.pois};
 await tourApi(tourState.editing?'/api/tours/'+tourState.editing:'/api/tours',{method:tourState.editing?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 tourState.selecting=false;loadTours();document.getElementById("status").textContent="Tour gespeichert.";
}

function clearTourLayers(){tourState.layers.forEach(l=>window.map.removeLayer(l));tourState.layers=[];}

async function showTour(tour){
 if(!window.map)return;
 clearTourLayers();
 tour.pois.forEach((p,i)=>{const m=L.marker([p.lat,p.lng],{title:String(i+1)}).addTo(window.map).bindPopup((i+1)+'. '+(p.title||'POI'));tourState.layers.push(m);});
 const coords=tour.pois.map(p=>p.lng+","+p.lat).join(';');
 const r=await fetch('https://router.project-osrm.org/route/v1/'+(tour.mode||'foot')+'/'+coords+'?overview=full&geometries=geojson');
 const data=await r.json();
 const line=L.geoJSON(data.routes[0].geometry).addTo(window.map);tourState.layers.push(line);
 document.getElementById('status').textContent=Math.round(data.routes[0].distance)+' m, '+Math.round(data.routes[0].duration/60)+' min';
}

window.addEventListener('load',initTours);
