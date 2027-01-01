"use strict";

// Native resize handles support dragging; buttons also work on touch and keyboard.
for (const [id, label] of [["poiList", "Orte"], ["tourPanel", "Touren"], ["filterPanel", "Filter"]]) {
  const panel = document.getElementById(id);
  const controls = document.createElement("div");
  controls.className = "panel-size-controls";
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", label + " – Fenstergröße");
  function button(text, description, change) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.setAttribute("aria-label", label + " – " + description);
    b.title = description;
    b.addEventListener("click", change);
    controls.append(b);
  }
  function resize(dw, dh) {
    const rect = panel.getBoundingClientRect();
    const style = getComputedStyle(panel);
    const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
    const maxW = panel.parentElement.clientWidth;
    const maxH = parseFloat(style.maxHeight) || window.innerHeight * .4;
    panel.style.width = clamp(rect.width + dw, Math.min(192, maxW), maxW) + "px";
    panel.style.height = clamp(rect.height + dh, Math.min(96, maxH), maxH) + "px";
  }
  button("↔ −", "Schmaler", () => resize(-48, 0));
  button("↔ +", "Breiter", () => resize(48, 0));
  button("↕ −", "Niedriger", () => resize(0, -48));
  button("↕ +", "Höher", () => resize(0, 48));
  button("↺", "Größe zurücksetzen", () => {
    panel.style.removeProperty("width");
    panel.style.removeProperty("height");
  });
  panel.prepend(controls);
}
