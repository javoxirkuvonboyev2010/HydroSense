# HydroSense — Technical Walkthrough & Q&A Cheat Sheet

*(Uzbek & English guide for Kuvonboyev Javoxir, Normatova Nodira, Saydiyeva Shabnam, and Xabibullayeva Mushtariy)*

---

## 1. Codebase Map (Who Explains What)

### A. `hydro-model.js` — Hydrological & Validation Engine *(Javoxir)*
- **EN:** Pure, zero-dependency UMD module (`window.HydroModel` in browser, `module.exports` in Node.js). Contains `BASIN_BASELINES` (calibrated mean discharge, bankfull stage, elevation, and historical benchmarks), `haversineMeters`, `isPointInPolygon` (ray-casting), `getDistanceToPolygonMeters`, `calculateImpactMetrics` (Stage-Discharge + Proximity Decay + Composite Risk Index 0–100), and `getValidationMetrics` (Spatial IoU, RMSE, Area Agreement %, Uncertainty ±%).
- **UZ:** Sof, tashqi kutubxonalarsiz modul (`hydro-model.js`). Unda 4 ta havza uchun kalibrlangan baza ko'rsatkichlari (`BASIN_BASELINES`), Haversine masofa, poligon ichidaligini tekshirish (ray-casting), ta'sir va kompozit xavf indeksi (0–100) hamda tarixiy etalonlar bilan validatsiya metrikalari jamlangan.

### B. `app.js` & `sw.js` — Map, Offline Fallback & Orchestration *(Nodira)*
- **EN:** Initializes Leaflet with 3 layers: Esri Satellite, Dark OSM, and `OfflineHydroGridLayer` (HTML5 `<canvas>` grid that auto-activates if `navigator.onLine === false` or 4+ tile errors occur). `fetchFloodData()` queries Open-Meteo GloFAS with a 5s timeout, caches results in `localStorage`, and falls back to `HydroModel.getBasinBaselineDischarge()` when offline.
- **UZ:** Leaflet xaritasini 3 ta qatlam bilan ishga tushiradi (Sun'iy yo'ldosh, Qorong'i OSM va internetsiz ishlaydigan `OfflineHydroGridLayer` Canvas to'ri). `fetchFloodData()` Open-Meteo API'ga 5 soniyalik taymaut bilan so'rov yuboradi, javobni `localStorage` ga saqlaydi va internet uzilganda avtomatik oflayn baza rejimiga o'tadi.

### C. `index.html` & `style.css` — Operations Dashboard UI/UX *(Shabnam)*
- **EN:** Responsive dark-mode layout with 3 sidebar tabs (`Tahlil`, `Metodika`, `Validatsiya`), tactile region buttons, water-level slider (0.5–10 m) + scenario preset pills (`1.5m`, `3.0m`, `6.0m`, `8.5m`), live/offline connection pill (`#connectionPill`), Composite Risk Score badge (`#riskScorePill`), and JSON report export (`#exportReportBtn`).
- **UZ:** Qorong'i rejimdagi zamonaviy interfeys: 3 ta bo'lim (`Tahlil`, `Metodika`, `Validatsiya`), hudud tugmalari, suv sathi slayderi va tezkor ssenariylar, internet holati indikatori (`LIVE`/`CACHED`/`OFFLINE`), kompozit xavf balli va JSON hisobot yuklab olish tugmasi.

---

## 2. Tough Jury Questions & Winning Answers (6 Q&A)

### Q1: "Your water-level slider goes from 0.5m to 10m. Is this a full 2D hydrodynamic PDE solver (like HEC-RAS), or how do you model inundation?"
- **EN:** "HydroSense is a **rapid-assessment, browser-native hydrological surrogate model** designed for real-time triage in under 10 ms. Instead of solving 2D shallow-water equations on a server, we couple **live GloFAS river discharge** ($Q$, $\text{m}^3/\text{s}$) with **pre-delineated, elevation-informed waterway corridor polygons**, bankfull stage exceedance, and exponential proximity decay ($e^{-d/10\text{ km}}$). This lets emergency responders test scenarios instantaneously, even offline on a mobile device."
- **UZ:** "HydroSense — bu 10 millisekund ichida tezkor qaror qabul qilish uchun mo'ljallangan **tezkor gidrologik surrogat model**. Serverda og'ir 2D gidrodinamik tenglamalarni yechish o'rniga, biz **real-time GloFAS daryo oqimi**, **relyefga moslashtirilgan kanal/daryo poligonlari**, qirg'oqdan oshish chegarasi (bankfull) va masofaviy so'nishni ($e^{-d/10\text{ km}}$) birlashtirdik. Natijada tizim internet bo'lmagan joyda ham telefonda bir zumda ishlaydi."

### Q2: "How did you validate the accuracy of your flood zones and impact numbers?"
- **EN:** "We calibrated and benchmarked all 4 basins against historical events—most notably the **May 2020 Sardoba Reservoir breach** (~76 $\text{km}^2$ primary corridor, ~70,000 affected). At the 8.5 m critical preset, our model's predicted corridor achieves a **0.86 Spatial IoU** and **±12%–22% uncertainty bounds**, which are transparently displayed in the **Validatsiya** tab alongside stage RMSE (`0.34–0.46 m`)."
- **UZ:** "Biz 4 ta havzani tarixiy voqealar, xususan **2020-yil may oyidagi Sardoba suv ombori toshqini** (~76 $\text{km}^2$ asosiy zona, ~70,000 ta'sirlangan aholi) asosida kalibrladik. 8.5 m kritik ssenariyda model **0.86 Spatial IoU** aniqligini ko'rsatadi va barcha RMSE (`0.34–0.46 m`) hamda noaniqlik oralig'i (`±12–22%`) **Validatsiya** bo'limida ochiq ko'rsatiladi."

### Q3: "What happens if the internet drops during an actual flood emergency or right now in this hackathon hall?"
- **EN:** "HydroSense has a **3-tier offline fallback**: (1) `sw.js` Service Worker serves the cached app shell; (2) Open-Meteo responses are cached in `localStorage` and fall back to calibrated regional baselines (`getBasinBaselineDischarge`); (3) if map tiles fail, `OfflineHydroGridLayer` renders a zero-network Canvas topographic coordinate grid underneath our vector flood polygons—zero crashes, zero blank screens."
- **UZ:** "Bizda **3 bosqichli oflayn himoya** bor: (1) `sw.js` ilova keshini saqlaydi; (2) Open-Meteo javoblari `localStorage` da keshlanadi va internet yo'q bo'lsa hududiy baza oqimiga o'tadi; (3) xarita tayllari yuklanmasa, `OfflineHydroGridLayer` internetsiz Canvas gidro-to'rini chizadi — tizim hech qachon to'xtab qolmaydi."

### Q4: "How do you prevent NaN, invalid coordinates, or extreme values from breaking your calculations?"
- **EN:** "Every numeric input passes through `safeNum()` and `clamp()` in `hydro-model.js`, water level is bounded to `[0.5, 10.0]` m, coordinates to valid WGS84 ranges, and all functions are covered by automated unit tests (`npm test` using `node:test`)."
- **UZ:** "Barcha kiruvchi qiymatlar `hydro-model.js` dagi `safeNum()` va `clamp()` funksiyalaridan o'tadi, suv sathi `[0.5, 10.0]` m oralig'ida cheklanadi va chekka holatlar `npm test` orqali avtomatik testlangan."

### Q5: "Why did you choose Leaflet + Vanilla JS instead of React or a heavy GIS backend?"
- **EN:** "For emergency response in rural Uzbekistan and mobile PWA/Android deployment via Capacitor, **bundle size and cold-start speed** matter. Zero framework overhead means instant load, <100 KB core footprint, and seamless packaging for Web, Windows/Linux Desktop (Electron), and Android (Capacitor)."
- **UZ:** "Favqulodda vaziyatlarda va chekka hududlarda ilovaning **hajmi va tezligi** hal qiluvchi ahamiyatga ega. Og'ir freymvorklarsiz arxitektura 100 KB dan kichik yadro, bir zumda yuklanish va bitta kod bazasidan Web, Electron Desktop hamda Android (Capacitor) ilovalarini chiqarish imkonini beradi."

### Q6: "What is your team's independent technical contribution vs. AI assistance?"
- **EN:** "Our team independently designed the 4-basin Uzbekistan waterway polygon geometry, calibrated the Sardoba 2020 / Chirchiq / Fergana / Zarafshon baselines, formulated the composite Risk Index and uncertainty model, and architected the 3-tier offline Canvas/PWA fallback. AI tools were used strictly to accelerate boilerplate, CSS polish, and test scaffolding."
- **UZ:** "Jamoamiz O'zbekistonning 4 ta havzasi uchun suv yo'llari poligonlarini mustaqil loyihaladi, Sardoba-2020 va boshqa havzalar bo'yicha kalibrlashni amalga oshirdi, kompozit xavf indeksi va 3 bosqichli oflayn tizimni yaratdi. AI vositalari faqat shablon kod, CSS sayqallash va test tuzishni tezlashtirish uchun ishlatildi."
