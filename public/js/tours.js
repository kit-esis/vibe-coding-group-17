"use strict";

const tourState={selecting:false,pois:[],name:"",mode:"foot",route:null};

async function tourApi(url,options){
 const r=await fetch(url,options); if(!r.ok) throw new Error("Tour Anfrage fehlgeschlagen"); return r.status===204?null:r.json();
}

function initTours(){
 const btn=document.getElementById("tourBtn"); const panel=document.getElementById("tourPanel");
 if(!btn||!panel)return;
 btn.onclick=()=>{panel.hidden=!panel.hidden;if(!panel.hidden)loadTours();};
 document.getElementById("newTourBtn")?.addEventListener("click",startTour);
}

async function loadTours(){
 const list=document.getElementById("tourItems"); if(!list)return;
 const tours=await tourApi("/api/tours"); list.replaceChildren();
 tours.forEach(t=>{
  const row=document.createElement("div");
  const show=document.createElement("button"); show.textContent=t.name+" ("+t.mode+")"; show.onclick=()=>showTour(t);
  const del=document.createElement("button"); del.textContent="Löschen"; del.onclick=async()=>{await tourApi('/api/tours/'+t.id,{method:'DELETE'});loadTours();};
  row.append(show,del); list.append(row);
 });
}

function startTour(){
 const dialog=document.createElement("dialog");
 dialog.innerHTML=`<form method="dialog"><h2>Neue Tour erstellen</h2><label>Name</label><input id="tourName" required><label>Fortbewegung</label><select id="tourMode"><option value="foot">Zu Fuß</option><option value="bike">Fahrrad</option><option value="car">Auto</option></select><p>Nach Speichern mindestens zwei POIs auf der Karte anklicken.</p><button value="ok">Weiter</button><button value="cancel">Abbrechen</button></form>`;
 document.body.appendChild(dialog);
 dialog.showModal();
 dialog.addEventListener("close",()=>{
  if(dialog.returnValue!=="ok"){dialog.remove();return;}
  tourState.name=dialog.querySelector("#tourName").value;
  tourState.mode=dialog.querySelector("#tourMode").value;
  tourState.pois=[]; tourState.selecting=true;
  document.getElementById("status").textContent="Tour erstellen: Bitte mindestens zwei POIs anklicken.";
  dialog.remove();
 });
}

window.addEventListener("mapPoiSelected",e=>{
 if(!tourState.selecting)return;
 if(tourState.pois.some(p=>p.id===e.detail.id))return;
 tourState.pois.push(e.detail);
 document.getElementById("status").textContent=`Tour: ${tourState.pois.length} POIs ausgewählt. ${tourState.pois.length>=2?'Speichern möglich.':''}`;
 if(tourState.pois.length>=2){saveTour();}
});

async function saveTour(){
 await tourApi('/api/tours',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:tourState.name,mode:tourState.mode,pois:tourState.pois})});
 tourState.selecting=false; loadTours();
 document.getElementById("status").textContent="Tour gespeichert.";
}

async function showTour(tour){
 if(!window.map)return;
 const coords=tour.pois.map(p=>p.lng+","+p.lat).join(";");
 const r=await fetch("https://router.project-osrm.org/route/v1/"+(tour.mode||"foot")+"/"+coords+"?overview=full&geometries=geojson");
 const data=await r.json();
 if(tourState.route)window.map.removeLayer(tourState.route);
 tourState.route=L.geoJSON(data.routes[0].geometry).addTo(window.map);
 document.getElementById("status").textContent=Math.round(data.routes[0].distance)+" m, "+Math.round(data.routes[0].duration/60)+" min";
}

window.addEventListener("load",initTours);
