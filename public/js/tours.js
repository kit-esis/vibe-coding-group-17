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
  const open=document.createElement("button");open.textContent=t.name;open.onclick=()=>showTour(t);
  const edit=document.createElement("button");edit.textContent="Bearbeiten";edit.onclick=()=>openTourDialog(t);
  const del=document.createElement("button");del.textContent="Löschen";del.onclick=async()=>{await tourApi('/api/tours/'+t.id,{method:'DELETE'});loadTours();};
  row.append(open,edit,del);list.append(row);
 });
}

function openTourDialog(existing=null){
 const d=document.createElement("dialog");
 tourState.pois=existing?.pois||[];
 d.innerHTML=`<form method="dialog"><h2>${existing?'Tour bearbeiten':'Neue Tour erstellen'}</h2><label>Name</label><input id="tn" value="${existing?.name||''}" required><label>Fortbewegung</label><select id="tm"><option value="foot">Zu Fuß</option><option value="bike">Fahrrad</option><option value="car">Auto</option></select><h3>POI Reihenfolge</h3><div id="tourPois"></div><p>Auf der Karte POIs anklicken. Die Reihenfolge entspricht der Auswahl.</p><button value="ok">Speichern</button><button value="cancel">Abbrechen</button></form>`;
 document.body.appendChild(d);
 const render=()=>{d.querySelector('#tourPois').innerHTML=tourState.pois.map((p,i)=>`<div>${i+1}. ${p.title||'POI'} <button type="button" data-i="${i}" data-dir="-1">↑</button><button type="button" data-i="${i}" data-dir="1">↓</button></div>`).join('');d.querySelectorAll('[data-dir]').forEach(b=>b.onclick=()=>{const i=+b.dataset.i,j=i+ +b.dataset.dir;if(j>=0&&j<tourState.pois.length){[tourState.pois[i],tourState.pois[j]]=[tourState.pois[j],tourState.pois[i]];render();}});};
 render();
 d.showModal();
 d.addEventListener("close",async()=>{
  if(d.returnValue==="ok"&&tourState.pois.length>=2){
   const body={name:d.querySelector('#tn').value,mode:d.querySelector('#tm').value,pois:tourState.pois};
   await tourApi(existing?'/api/tours/'+existing.id:'/api/tours',{method:existing?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   loadTours();
  }
  tourState.selecting=false;d.remove();
 });
 tourState.selecting=true;
}

window.addEventListener("mapPoiSelected",e=>{
 if(tourState.selecting&&!tourState.pois.some(p=>p.id===e.detail.id)){tourState.pois.push(e.detail);const p=document.querySelector('dialog');if(p)p.querySelector('#tourPois').innerHTML=tourState.pois.map((x,i)=>`${i+1}. ${x.title||'POI'}`).join('<br>');}
});

function clearTourLayers(){tourState.layers.forEach(l=>window.map.removeLayer(l));tourState.layers=[];}

async function showTour(tour){
 clearTourLayers();
 tour.pois.forEach((p,i)=>{const m=L.marker([p.lat,p.lng]).addTo(window.map).bindPopup(`${i+1}. ${p.title||'POI'}`);tourState.layers.push(m);});
 const profile=tour.mode==='bike'?'bike':tour.mode==='car'?'driving':'foot';
 const coords=tour.pois.map(p=>`${p.lng},${p.lat}`).join(';');
 const r=await fetch(`https://router.project-osrm.org/route/v1/${profile}/${coords}?overview=full&geometries=geojson`);
 const data=await r.json();
 if(data.routes?.[0]){
  const line=L.geoJSON(data.routes[0].geometry).addTo(window.map);tourState.layers.push(line);
  document.getElementById('status').textContent=`Entfernung: ${(data.routes[0].distance/1000).toFixed(2)} km, Dauer: ${Math.round(data.routes[0].duration/60)} min`;
 }
}

window.addEventListener('load',initTours);
