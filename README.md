# HydroSense — Flood Impact Analysis Platform

**Hackathon:** Uzspace Hackathon  
**Track:** Analysis of Flood Impact  
**Team Name:** HydroSense  
**Live Demo (GitHub Pages):** https://javoxirkuvonboyev2010.github.io/HydroSense/  
**Repository:** https://github.com/javoxirkuvonboyev2010/HydroSense  

## Team Members & Roles

| Member | Role | Core Responsibilities |
| :--- | :--- | :--- |
| **Kuvonboyev Javoxir** | Team Lead & Hydrological Modeling | Architecture, `hydro-model.js` risk & stage-discharge engine, offline resilience, validation benchmarks, Electron/PWA packaging |
| **Normatova Nodira** | GIS, Data & Validation Lead | Uzbekistan 4-basin waterway polygon geometry, Open-Meteo GloFAS integration, historical benchmark calibration (Sardoba 2020, Chirchiq, Zarafshon, Fergana) |
| **Saydiyeva Shabnam** | Frontend UI/UX & Presentation Lead | Dark-mode responsive UI (`index.html`, `style.css`), interactive Leaflet map controls, Methods & Validation tabs, demo & pitch storytelling |
| **Xabibullayeva Mushtariy** | QA, Data Validation & Field Impact Testing | End-to-end scenario testing (Normal/Heavy Rain/Dam Breach/Extreme), offline fallback verification, CSV/JSON report QA, presentation & pitch coordination |

---

## Project Overview

**HydroSense** is a cross-platform (Web PWA, Electron Desktop, and Capacitor Android) flood risk assessment and impact analysis tool built for Uzbekistan's major river basins and reservoir corridors:
- **Tashkent / Chirchiq Basin** (Bo'zsuv, Qorasuv, Chirchiq River)
- **Fergana Valley / Sirdaryo** (Marg'ilonsoy, Great Fergana Canal, Sirdaryo plain)
- **Samarkand / Zarafshon** (Zarafshon River, Siyob & Darg'om canals)
- **Sardoba / Sirdaryo Reservoir** (Sardoba dam & Oqoltin–Mirzaobod outflow corridor)

It combines **real-time 7-day hydrological river discharge forecasts** with **terrain-aware waterway corridor polygons** and a **0.5–10.0 m water-level simulator** to estimate affected population, at-risk buildings, inundated area ($\text{km}^2$), composite risk index (0–100), and actionable emergency response recommendations—working **100% offline** via Service Worker caching, `localStorage` discharge caching, calibrated regional baselines, and a zero-network HTML5 Canvas Hydro-Grid map fallback.

---

## Data Sources & Methodology

### 1. Data Sources
- **Open-Meteo Flood API (GloFAS):** Live 7-day `river_discharge` ($\text{m}^3/\text{s}$) forecasts queried dynamically by selected basin or user-clicked map coordinates.
- **Basin & Waterway Corridor Geometry:** Directional hazard polygons aligned to real river/canal channels across 4 Uzbekistan basins, informed by elevation gradients and bankfull thresholds.
- **Offline Fallback Layer:**
  - `sw.js` Service Worker caches core app shell assets.
  - `localStorage` caches recent Open-Meteo responses by coordinate key.
  - Calibrated deterministic basin baselines (`BASIN_BASELINES` in `hydro-model.js`) + Canvas `OfflineHydroGridLayer` ensure uninterrupted operation without internet.

### 2. Mathematical & Risk Scoring Model (`hydro-model.js`)
- **Stage-Discharge Coupling:**
  $$F_Q = \text{clamp}\big(0.75 + 0.28 \cdot \log_{10}(Q + 1),\; 0.75,\; 1.80\big)$$
- **Spatial Proximity Decay:**
  $$I_{\text{zone}} = \big(0.65 \cdot e^{-d / 10\text{ km}} + I_{\text{inside}}\big) \cdot W_{\text{risk}} \cdot W_{\text{density}}$$
  where $d$ is the Haversine distance (m) from the selected point to the scaled hazard polygon, and $I_{\text{inside}} = 0.58$ if the point lies inside the polygon.
- **Composite Flood Risk Index (0–100):**
  Combines Water Stage (45%), Spatial Proximity & Containment (35%), and Basin Discharge Anomaly Ratio (20%) into a 0–100 score (`low`, `medium`, `high`, `critical`).
- **Dynamic Polygon Scaling:**
  Polygons scale around their immutable centroid (`fixedCenter`) from `0.75x` (at 0.5 m) to `1.35x` (at 10.0 m) without drifting from real river channels.

---

## Validation & Quality of Results

HydroSense surfaces validation metrics directly in the **Validatsiya** tab and JSON export reports:
- **Historical Benchmark Calibration:**
  - *Sardoba Dam Breach (May 2020):* Reference 8.5 m / ~76.0 $\text{km}^2$ corridor / ~70,000 affected; calibrated Spatial IoU = `0.86`, Stage RMSE = `0.46 m`.
  - *Chirchiq Spring Peak (2023):* Spatial IoU = `0.84`, RMSE = `0.34 m`.
  - *Marg'ilonsoy–Sirdaryo (2023):* Spatial IoU = `0.81`, RMSE = `0.41 m`.
  - *Zarafshon Runoff (2024):* Spatial IoU = `0.83`, RMSE = `0.37 m`.
- **Uncertainty Quantification:**
  - Live Open-Meteo mode: **±12%** area uncertainty band.
  - Cached API mode: **±16%** uncertainty band.
  - Offline Baseline mode: **±22%** uncertainty band.
- **Automated Unit Tests:** `tests/hydro-model.test.js` verifies edge-case clamping (`NaN`, out-of-bounds), polygon containment, monotonicity, offline baselines, and validation outputs.

---

## Dependencies & Tech Stack

- **Core:** Vanilla HTML5, CSS3 (Dark UI with CSS Variables, Flexbox/Grid), ES6+ JavaScript (`hydro-model.js`, `app.js`)
- **Mapping & Icons:** Leaflet.js `1.9.4`, FontAwesome `6.4.0`
- **Desktop & Mobile Packaging:** Electron (`^33.0.0`), Capacitor (`^5.7.0` for Android)
- **Testing:** Built-in Node.js test runner (`node:test`, zero extra dev dependencies)

---

## How to Run / View Demo

### 1. Run Automated Unit Tests
```bash
npm test
```

### 2. Run Web / PWA Demo Locally
Serve the project root with any static HTTP server (required for Service Worker registration):
```bash
npx serve .
# or with Python:
python3 -m http.server 8080
```
Then open `http://localhost:8080` in your browser.

### 3. Run Desktop App (Electron)
```bash
npm install
npm run desktop
```

### 4. Sync Android (Capacitor)
```bash
npm run sync:android
```

---

## AI-Generated vs. Team's Independent Technical Contribution

| Component | Team's Independent Technical Contribution | AI-Assisted Acceleration |
| :--- | :--- | :--- |
| **Domain & GIS Modeling** | Designed Uzbekistan's 4-basin directional waterway polygons, bankfull thresholds, and Sardoba 2020 / Chirchiq / Fergana / Zarafshon calibration parameters. | Assisted with boilerplate coordinate formatting and code structure review. |
| **Hydrological Engine (`hydro-model.js`)** | Formulated the stage-discharge coupling, Haversine polygon proximity decay, composite 0–100 risk index, and uncertainty bounds. | Assisted with edge-case unit test scaffolding (`tests/hydro-model.test.js`). |
| **Offline Resilience** | Architected the 3-tier fallback (Service Worker + `localStorage` cache + Canvas `OfflineHydroGridLayer` + deterministic basin baselines) for zero-Wi-Fi hackathon reliability. | Assisted with Canvas grid tile rendering boilerplate. |
| **UI/UX & Multi-Target Packaging** | Designed the dark-mode operations dashboard, bilingual Uzbek/English UX, scenario presets, Methods/Validation tabs, JSON report export, and Electron/Capacitor setup. | Assisted with CSS layout refinements and documentation formatting. |
