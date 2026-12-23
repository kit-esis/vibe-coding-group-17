const express = require("express");
const path = require("path");
const fs = require("fs");

const app = express();
const DATA = path.join(__dirname, "data", "data.json");

app.set("view engine", "ejs");
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function readData() {
  if (!fs.existsSync(DATA)) return { pois: [] };
  return JSON.parse(fs.readFileSync(DATA, "utf8"));
}
function writeData(data) {
  fs.mkdirSync(path.dirname(DATA), { recursive: true });
  fs.writeFileSync(DATA, JSON.stringify(data, null, 2));
}

app.get("/", (req, res) => {
  res.render("index", { title: "Karlsruhe | StadtApp" });
});

app.get("/api/pois", (req, res) => res.json(readData().pois));

app.post("/api/pois", (req, res) => {
  const data = readData();
  const poi = { id: Date.now().toString(), ...req.body };
  data.pois.push(poi);
  writeData(data);
  res.json(poi);
});

app.put("/api/pois/:id", (req, res) => {
  const data = readData();
  const index = data.pois.findIndex(p => p.id === req.params.id);
  if (index < 0) return res.sendStatus(404);
  data.pois[index] = { ...data.pois[index], ...req.body };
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
