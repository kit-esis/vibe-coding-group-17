const express = require("express");
const path = require("path");
const fs = require("fs");

const app = express();
const DATA = path.join(__dirname, "data", "data.json");
const categories = [
  { id: "sehenswuerdigkeit", name: "Sehenswürdigkeit", color: "#b45309", icon: "🏛️" },
  { id: "park", name: "Park", color: "#15803d", icon: "🌳" },
  { id: "restaurant", name: "Restaurant", color: "#b91c1c", icon: "🍽️" },
  { id: "cafe", name: "Café", color: "#92400e", icon: "☕" },
  { id: "kultur", name: "Kultur", color: "#7e22ce", icon: "🎭" },
  { id: "bildung", name: "Bildung", color: "#1d4ed8", icon: "🎓" },
  { id: "sonstiges", name: "Sonstiges", color: "#475569", icon: "📍" }
];
const validCategory = id => categories.some(c => c.id === id);
const defaultCategory = "sonstiges";
app.set("view engine", "ejs");
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
function readData(){ if(!fs.existsSync(DATA)) return {pois:[], tours:[]}; const d=JSON.parse(fs.readFileSync(DATA,"utf8")); return {...{pois:[],tours:[]},...d}; }
function writeData(data){ fs.mkdirSync(path.dirname(DATA),{recursive:true}); fs.writeFileSync(DATA,JSON.stringify(data,null,2)); }
app.get("/",(req,res)=>res.render("index",{title:"Karlsruhe | StadtApp"}));
app.get("/api/categories",(req,res)=>res.json(categories));
app.get("/api/pois",(req,res)=>res.json(readData().pois));
app.get("/api/tours",(req,res)=>res.json(readData().tours));
// Tour stops are stored as POI IDs, not stale copies of POI data.
const stopId = p => String(typeof p === "object" && p !== null ? p.id : p);
function tourInput(body, data) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const mode = body.mode;
  if (!name || !["foot","bike","car"].includes(mode) || !Array.isArray(body.pois)) return null;
  const pois = body.pois.map(stopId);
  if (pois.length < 2 || new Set(pois).size !== pois.length ||
      pois.some(id => !data.pois.some(p => String(p.id) === id))) return null;
  return {name, mode, pois};
}
app.post("/api/tours",(req,res)=>{
  const d=readData(), input=tourInput(req.body,d);
  if(!input)return res.status(400).json({error:"Name, Fortbewegungsart und mindestens zwei verschiedene vorhandene POIs erforderlich."});
  const t={id:require("crypto").randomUUID(),...input}; d.tours.push(t); writeData(d); res.status(201).json(t);
});
app.put("/api/tours/:id",(req,res)=>{
  const d=readData(), i=d.tours.findIndex(t=>t.id===req.params.id);
  if(i<0)return res.sendStatus(404);
  const input=tourInput(req.body,d);
  if(!input)return res.status(400).json({error:"Ungültige Tour."});
  d.tours[i]={id:d.tours[i].id,...input}; writeData(d); res.json(d.tours[i]);
});
app.delete("/api/tours/:id",(req,res)=>{const d=readData(); d.tours=d.tours.filter(t=>t.id!==req.params.id); writeData(d); res.sendStatus(204);});
app.post("/api/pois",(req,res)=>{const d=readData(); const category=req.body.category??defaultCategory; if(!validCategory(category))return res.status(400).json({error:"Ungültige Kategorie"}); const poi={...req.body,id:Date.now().toString(),category}; d.pois.push(poi); writeData(d); res.json(poi);});
app.put("/api/pois/:id",(req,res)=>{const d=readData(); const i=d.pois.findIndex(p=>p.id===req.params.id); if(i<0)return res.sendStatus(404); d.pois[i]={...d.pois[i],...req.body,id:d.pois[i].id}; writeData(d); res.json(d.pois[i]);});
app.delete("/api/pois/:id",(req,res)=>{const d=readData(); d.pois=d.pois.filter(p=>p.id!==req.params.id); d.tours=d.tours.map(t=>({...t,pois:t.pois.filter(p=>stopId(p)!==req.params.id).map(stopId)})).filter(t=>t.pois.length>=2); writeData(d); res.sendStatus(204);});
app.listen(3000,"0.0.0.0",()=>console.log("Server läuft auf Port 3000"));