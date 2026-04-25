// src/Legend.tsx
import { useMap } from "react-leaflet";
import L from "leaflet";
import { useEffect } from "react";

export default function Legend() {
  const map = useMap();

  useEffect(() => {
    const legend = L.control({ position: "bottomright" });

    (legend as L.Control).onAdd = () => {
      const div = L.DomUtil.create("div", "info legend");

      const tempGrades = [0, 5, 10, 15, 20, 25, 30];

      const getTempColor = (v: number) =>
        v > 30
          ? "#800026"
          : v > 25
          ? "#BD0026"
          : v > 20
          ? "#E31A1C"
          : v > 15
          ? "#FC4E2A"
          : v > 10
          ? "#FD8D3C"
          : v > 5
          ? "#FEB24C"
          : v > 0
          ? "#FED976"
          : "#FFEDA0";

      // Feuchte (blau)
      const moistureGrades = [0, 10, 20, 30, 40];
      const getMoistureColor = (v: number) =>
        v > 40
          ? "#1d4ed8"
          : v > 30
          ? "#2563eb"
          : v > 20
          ? "#3b82f6"
          : v > 10
          ? "#60a5fa"
          : "#bfdbfe";

      // Boden-Wassersäule (gelb/orange)
      const waterGrades = [0, 10, 20, 30, 40];
      const getWaterColumnColor = (v: number) =>
        v > 40
          ? "#92400e"
          : v > 30
          ? "#b45309"
          : v > 20
          ? "#d97706"
          : v > 10
          ? "#f59e0b"
          : "#facc15";

      // Saugspannung (grün)
      const tensionGrades = [0, 10, 20, 40, 60];
      const getTensionColor = (v: number) =>
        v > 60
          ? "#166534"
          : v > 40
          ? "#15803d"
          : v > 20
          ? "#22c55e"
          : v > 10
          ? "#4ade80"
          : "#a7f3d0";

      const tempRows = tempGrades
        .map((from, i) => {
          const to = tempGrades[i + 1];
          return `
            <div class="legend-item">
              <i style="background:${getTempColor(from + 1)}"></i>
              <span>${from}${to ? "&ndash;" + to : "+"}</span>
            </div>`;
        })
        .join("");

      const moistureRows = moistureGrades
        .map((from, i) => {
          const to = moistureGrades[i + 1];
          return `
            <div class="legend-item">
              <i style="background:${getMoistureColor(
                (from + (to ?? from + 10)) / 2
              )}"></i>
              <span>${from}${to ? "&ndash;" + to : "+"}</span>
            </div>`;
        })
        .join("");

      const waterRows = waterGrades
        .map((from, i) => {
          const to = waterGrades[i + 1];
          return `
            <div class="legend-item">
              <i style="background:${getWaterColumnColor(
                (from + (to ?? from + 10)) / 2
              )}"></i>
              <span>${from}${to ? "&ndash;" + to : "+"}</span>
            </div>`;
        })
        .join("");

      const tensionRows = tensionGrades
        .map((from, i) => {
          const to = tensionGrades[i + 1];
          return `
            <div class="legend-item">
              <i style="background:${getTensionColor(
                (from + (to ?? from + 20)) / 2
              )}"></i>
              <span>${from}${to ? "&ndash;" + to : "+"}</span>
            </div>`;
        })
        .join("");

      div.innerHTML = `
        <div class="legend-header">
          <span class="legend-header-title">Legende</span>
          <button type="button" class="legend-toggle" aria-label="Legende ein- oder ausklappen">−</button>
        </div>
        <div class="legend-content">
          <!-- Farbskala Bodentemperatur -->
          <h4>Bodentemperatur (°C)</h4>
          ${tempRows}

          <!-- Sensor-Typen -->
          <div class="legend-section-title">Sensoren</div>
          <div class="legend-item">
            <span class="legend-marker legend-plant"></span>
            <span>Pflanz-/Bodensensor</span>
          </div>
          <div class="legend-item">
            <span class="legend-marker legend-weather"></span>
            <span>Wetter-/Temperatursensor</span>
          </div>

          <!-- Messgrößen mit Symbolen -->
          <div class="legend-section-title">Messgrößen</div>
          <div class="legend-item">
            <span class="legend-measure-icon">🌡</span>
            <span>Bodentemperatur (°C)</span>
          </div>
          <div class="legend-item">
            <span class="legend-measure-icon">💧</span>
            <span>Bodenfeuchte (%)</span>
          </div>
          <div class="legend-item">
            <span class="legend-measure-icon">📏</span>
            <span>Boden-Wassersäule (dm)</span>
          </div>
          <div class="legend-item">
            <span class="legend-measure-icon">🧪</span>
            <span>Saugspannung (pF)</span>
          </div>

          <!-- Farbskalen für alle 4 Messgrößen -->
          <div class="legend-section-title">Farben – Bodenfeuchte (%)</div>
          ${moistureRows}

          <div class="legend-section-title">Farben – Boden-Wassersäule (dm)</div>
          ${waterRows}

          <div class="legend-section-title">Farben – Saugspannung (pF)</div>
          ${tensionRows}
        </div>
      `;

      // Toggle-Logik (ein-/ausklappen)
      const toggleBtn = div.querySelector(
        ".legend-toggle"
      ) as HTMLButtonElement | null;
      const content = div.querySelector(
        ".legend-content"
      ) as HTMLElement | null;

      if (toggleBtn && content) {
        let collapsed = false;
        toggleBtn.addEventListener("click", () => {
          collapsed = !collapsed;
          content.style.display = collapsed ? "none" : "block";
          toggleBtn.textContent = collapsed ? "+" : "−";
        });
      }

      return div;
    };

    legend.addTo(map);
    return () => legend.remove();
  }, [map]);

  return null;
}
