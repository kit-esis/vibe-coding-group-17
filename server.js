const express = require("express");
const path = require("path");
const fs = require("fs");

const app = express();
const categories = [
  { id: "sehenswuerdigkeit", name: "Sehenswürdigkeit", color: "#b45309", icon: "🏛️" },
  { id: "park", name: "Park", color: "#15803d", icon: "🌳" },
  { id: "restaurant", name: "Restaurant", color: "#b91c1c", icon: "🍽️" },
  { id: "cafe", name: "Café", color: "#92400e", icon: "☕" },
  { id: "kultur", name: "Kultur", color: "#7e22ce", icon: "🎭" },
  { id: "bildung", name: "Bildung", color: "#1d4ed8", icon: "🎓" },
  { id: "sonstiges", name: "Sonstiges", color: "#475569", icon: "📍" }
];
const defaultCategory = "sonstiges";
const validCategory = id => categories.some(c => c.id === id);
const DATA = path.join(__dirname, "data", "data.json");

app.set("view engine", "ejs");
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function readData() {
  if (!fs.existsSync(DATA)) return { pois: [] };
  const data = JSON.parse(fs.readFileSync(DATA, "utf8"));
  let changed = false;
  for (const poi of data.pois) {
    if (!validCategory(poi.category)) {
      poi.category = defaultCategory;
      changed = true;
    }
  }
  if (changed) writeData(data);
  return data;
}
function writeData(data) {
  fs.mkdirSync(path.dirname(DATA), { recursive: true });
  fs.writeFileSync(DATA, JSON.stringify(data, null, 2));
}

app.get("/", (req, res) => {
  res.render("index", { title: "Karlsruhe | StadtApp" });
});

app.get("/api/categories", (req, res) => res.json(categories));

app.get("/api/pois", (req, res) => res.json(readData().pois));

app.post("/api/pois", (req, res) => {
  const data = readData();
  const category = req.body.category ?? defaultCategory;
  if (!validCategory(category)) return res.status(400).json({ error: "Ungültige Kategorie" });
  const poi = { ...req.body, id: Date.now().toString(), category };
  data.pois.push(poi);
  writeData(data);
  res.json(poi);
});

app.put("/api/pois/:id", (req, res) => {
  const data = readData();
  const index = data.pois.findIndex(p => p.id === req.params.id);
  if (index < 0) return res.sendStatus(404);
  if (req.body.category !== undefined && !validCategory(req.body.category))
    return res.status(400).json({ error: "Ungültige Kategorie" });
  data.pois[index] = { ...data.pois[index], ...req.body, id: data.pois[index].id };
  writeData(data);
  res.json(data.pois[index]);
});

app.delete("/api/pois/:id", (req, res) => {
  const data = readData();
  data.pois = data.pois.filter(p => p.id !== req.params.id);
  writeData(data);
  res.sendStatus(204);
});

app.listen(3000, "0.0.0.0", () => console.log("Server läuft auf Port 3000"));
