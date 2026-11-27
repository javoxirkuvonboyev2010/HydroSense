// Register Service Worker for Offline PWA Support
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js')
            .then(reg => console.log('ServiceWorker registered successfully:', reg.scope))
            .catch(err => console.error('ServiceWorker registration failed:', err));
    });
}

// Dynamically inject manifest link into head
const manifestLink = document.createElement('link');
manifestLink.rel = 'manifest';
manifestLink.href = 'manifest.json';
document.head.appendChild(manifestLink);

// Initialize Leaflet Map centered on Tashkent region / Chirchiq river area
const map = L.map('map').setView([41.3111, 69.2797], 11);

// 1. Satellite Layer (Esri World Imagery)
const satelliteLayer = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    {
        attribution: 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community',
        maxZoom: 19
    }
);

// 2. Dark Mode OSM Layer
const darkOsmLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
    className: 'dark-osm-tile'
});

satelliteLayer.addTo(map);

L.control.layers(
    { "Sun'iy yo'ldosh (Satellite)": satelliteLayer, "Qorong'i xarita (OSM Dark)": darkOsmLayer },
    null,
    { position: 'topright' }
).addTo(map);

// ─── Region Configuration ────────────────────────────────────────────────────
const regions = {
    tashkent: {
        center: [41.3111, 69.2797], zoom: 11,
        name: 'Toshkent viloyati / Chirchiq havzasi',
        description: 'Chirchiq daryosi va Bo\'zsuv / Qorasuv kanallari'
    },
    fergana: {
        center: [40.3842, 71.7843], zoom: 10,
        name: "Farg'ona vodiysi / Sirdaryo",
        description: "Marg'ilonsoy va Katta Farg'ona kanali deltasi"
    },
    samarkand: {
        center: [39.6542, 66.9597], zoom: 11,
        name: 'Samarqand / Zarafshon',
        description: "Zarafshon daryosi va Darg'om kanali o'zani"
    },
    sardoba: {
        center: [40.2300, 68.4500], zoom: 11,
        name: 'Sardoba / Sirdaryo (Suv ombori)',
        description: "Sardoba suv ombori (2020-yil buzilishi xavfi modeli) va quyi Sirdaryo / sug'orish kanallar tarmog'i"
    }
};

// ─── Flood Risk Zones (river / canal / reservoir channel-aligned) ────────────
// Each zone is placed along the actual river/canal axis of the basin.
// radius at waterLevel=3.0 m (baseline). Slider scales linearly.
// densityWeight encodes relative population/infrastructure density for metrics.
const floodZones = [
    // ── Toshkent / Chirchiq ─────────────────────────────────────────────────
    // Chirchiq o'ng sohil — Chilonzor / Bo'zsuv kanali
    {
        region: 'tashkent', coords: [41.3550, 69.2550], radius: 2800, risk: 'high',
        name: "Chilonzor / Bo'zsuv kanali",
        detail: "Bo'zsuv kanali to'lib-toshishi: o'ng qirg'oq turar-joy zonasi",
        densityWeight: 1.25
    },
    // Chirchiq chap sohil — Yunusobod / Qorasuv
    {
        region: 'tashkent', coords: [41.4050, 69.3250], radius: 3400, risk: 'high',
        name: "Yunusobod / Qorasuv o'zani",
        detail: "Qorasuv kanali ko'tarilishi: Yunusobod va Mirzo-Ulug'bek aholisi",
        densityWeight: 1.30
    },
    // Chirchiq quyi oqim — Sergeli tekisligi
    {
        region: 'tashkent', coords: [41.2800, 69.2100], radius: 2400, risk: 'medium',
        name: "Sergeli / Chirchiq quyi qirg'og'i",
        detail: 'Chirchiq-Ohangaron qo\'shilishi: past relyef, o\'rta zichlikdagi aholi',
        densityWeight: 1.05
    },
    // Chirchiq yuqori oqim — Chirchiq shahri
    {
        region: 'tashkent', coords: [41.4550, 69.5200], radius: 3000, risk: 'medium',
        name: "Chirchiq shahri / Yuqori oqim",
        detail: "Chirchiq suv ombori pastki qismi: sanoat hududlari qirg'og'i",
        densityWeight: 0.95
    },

    // ── Farg'ona vodiysi / Sirdaryo ──────────────────────────────────────────
    // Sirdaryo o'ng sohil — Farg'ona / Marg'ilonsoy
    {
        region: 'fergana', coords: [40.3880, 71.7860], radius: 3000, risk: 'high',
        name: "Farg'ona / Marg'ilonsoy o'zani",
        detail: "Marg'ilonsoy toshqini: shahristondagi past relyef zona",
        densityWeight: 1.20
    },
    // Katta Farg'ona kanali shimoliy tarmoq
    {
        region: 'fergana', coords: [40.4680, 71.7250], radius: 3400, risk: 'high',
        name: "Marg'ilon / Katta Farg'ona kanali",
        detail: "KFK shimoliy bo'g'imi portlashi: Marg'ilon va Farg'ona chegara zonasi",
        densityWeight: 1.25
    },
    // Sirdaryo chap sohil — Shimoliy tekislik
    {
        region: 'fergana', coords: [40.5400, 71.6100], radius: 3800, risk: 'medium',
        name: "Sirdaryo vodiysi shimoliy tekisligi",
        detail: "Sirdaryo oqim kuchayishi: qishloq xo'jaligi va qishloq hududlari",
        densityWeight: 1.00
    },
    // Quvasoy soy — Toshloq
    {
        region: 'fergana', coords: [40.3350, 71.8600], radius: 2600, risk: 'medium',
        name: "Quvasoy / Toshloq oqim yo'lagi",
        detail: "Quvasoy va Toshloq dala-soy qo'shilishi: o'rta zichlik",
        densityWeight: 0.95
    },

    // ── Samarqand / Zarafshon ────────────────────────────────────────────────
    // Zarafshon o'ng sohil — Shimoliy
    {
        region: 'samarkand', coords: [39.6980, 66.9850], radius: 3200, risk: 'high',
        name: "Zarafshon daryosi o'zani (Shimoliy)",
        detail: "Zarafshon bahor toshqini: Samarqand shimoliy agrar zonasi",
        densityWeight: 1.22
    },
    // Siyob kanali — Samarqand markaz
    {
        region: 'samarkand', coords: [39.6540, 66.9600], radius: 2600, risk: 'high',
        name: "Siyob kanali / Samarqand markazi",
        detail: "Siyob kanali to'lib-toshishi: tarixiy markaziy turar-joy zona",
        densityWeight: 1.28
    },
    // Darg'om kanali — qirg'oq
    {
        region: 'samarkand', coords: [39.6120, 66.9150], radius: 2900, risk: 'medium',
        name: "Darg'om kanali qirg'oq zonasi",
        detail: "Darg'om kanal suvining ortiqcha chiqishi: janubiy bog'-ekin maydonlari",
        densityWeight: 1.02
    },
    // Oqdaryo / Qoradaryo tutashuvi
    {
        region: 'samarkand', coords: [39.7250, 66.8550], radius: 3100, risk: 'medium',
        name: "Oqdaryo / Qoradaryo tutashuvi",
        detail: "Oqdaryo-Qoradaryo qo'shilish nuqtasi: vodiy chekkasi",
        densityWeight: 0.96
    },

    // ── Sardoba / Sirdaryo ───────────────────────────────────────────────────
    // Sardoba suv ombori — to'g'on yaqini (yuqori xavf, keng zona)
    {
        region: 'sardoba', coords: [40.2300, 68.4500], radius: 4200, risk: 'high',
        name: "Sardoba suv ombori — to'g'on va yuqori havza",
        detail: "Suv ombori to'g'oni buzilishi modeli: yuqori bosimli to'lqin tarqalishi (2020-yil voqeasi asosida). Simulyatsion baholash — relyef + suv sathi + oqim.",
        densityWeight: 1.42
    },
    // Sardoba quyi oqim — Oqoltin yo'nalishi (Sirdaryo o'ng sohil)
    {
        region: 'sardoba', coords: [40.2050, 68.5500], radius: 3600, risk: 'high',
        name: "Sardoba / Oqoltin — quyi Sirdaryo sohili",
        detail: "Sardoba omboridan chiqadigan suv Sirdaryo o'ng sohi bo'ylab tez tarqaladi: Oqoltin tumani turar-joy va qishloq xo'jaligi hududlari.",
        densityWeight: 1.30
    },
    // Mirzaobod — quyi sug'orish kanali (o'rta xavf)
    {
        region: 'sardoba', coords: [40.1600, 68.5900], radius: 3200, risk: 'medium',
        name: "Mirzaobod / Quyi sug'orish kanali",
        detail: "Sardoba omboridan suv chiqishi bosimida quyi sug'orish tarmoqlari to'lib-toshishi: Mirzaobod va qo'shni qishloqlar.",
        densityWeight: 1.06
    },
    // Sirdaryo tekisligi — g'arbiy tarqalish zona
    {
        region: 'sardoba', coords: [40.2800, 68.3200], radius: 3800, risk: 'medium',
        name: "Sirdaryo tekisligi — g'arbiy tarqalish zonasi",
        detail: "Suv sathi oshganda Sirdaryo chap sohil tekisligi va ekin maydonlari suv ostida qolish xavfi: g'arbiy yo'nalishda tarqalish.",
        densityWeight: 1.00
    }
];

// ─── Application State ───────────────────────────────────────────────────────
const appState = {
    lat: regions.tashkent.center[0],
    lon: regions.tashkent.center[1],
    regionKey: 'tashkent',
    locationName: regions.tashkent.name,
    waterLevel: 3.0,
    currentDischarge: null,
    maxDischarge: null
};

let floodZonesLayer = L.layerGroup().addTo(map);
let activeMarker = null;
let activeFetchId = 0;

// ─── Utility ─────────────────────────────────────────────────────────────────
function clamp(value, min, max) {
    if (!Number.isFinite(value)) return min;
    return Math.min(max, Math.max(min, value));
}

function safeNum(val, fallback) {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
}

// ─── Render Flood Zones ───────────────────────────────────────────────────────
function renderFloodZones(waterLevel) {
    const level = safeNum(waterLevel, 3.0);
    floodZonesLayer.clearLayers();
    const multiplier = clamp(level / 3.0, 0.1, 10);

    floodZones.forEach(zone => {
        const isHigh = zone.risk === 'high';
        const color = isHigh ? '#ef4444' : '#eab308';
        const adjustedRadius = Math.round(zone.radius * multiplier);

        const circle = L.circle(zone.coords, {
            color,
            fillColor: color,
            fillOpacity: isHigh ? 0.34 : 0.26,
            radius: adjustedRadius,
            weight: 2
        });

        const riskLabel = isHigh ? '🔴 YUQORI' : '🟡 O\'RTA';
        const regionName = regions[zone.region] ? regions[zone.region].name : zone.region;
        circle.bindPopup(
            `<strong>${zone.name}</strong><br>` +
            `<em style="font-size:0.82em;color:#94a3b8">${zone.detail}</em><br><br>` +
            `📍 Havza: ${regionName}<br>` +
            `⚠️ Xavf darajasi: ${riskLabel}<br>` +
            `💧 Suv sathi: <strong>${level.toFixed(1)} m</strong><br>` +
            `📏 Ta'sir radiusi: <strong>${(adjustedRadius / 1000).toFixed(1)} km</strong><br>` +
            `<small style="color:#64748b">⚙️ Simulyatsion baholash — relyef + suv sathi + oqim asosida</small>`
        );
        floodZonesLayer.addLayer(circle);
    });
}

// ─── Impact Metrics Calculation ───────────────────────────────────────────────
function calculateImpactMetrics() {
    const level = safeNum(appState.waterLevel, 3.0);
    const scale = clamp(level / 3.0, 0.1, 10);
    const lat = safeNum(appState.lat, regions.tashkent.center[0]);
    const lon = safeNum(appState.lon, regions.tashkent.center[1]);
    const selectedLatLng = L.latLng(lat, lon);

    let nearestZone = floodZones[0];
    let nearestDistanceMeters = Infinity;
    let inHighZone = false;
    let inMediumZone = false;
    let zoneInfluence = 0;

    floodZones.forEach(zone => {
        const distMeters = safeNum(selectedLatLng.distanceTo(L.latLng(zone.coords)), 1e9);
        const effectiveRadius = zone.radius * scale;
        const distKm = distMeters / 1000;

        if (distMeters < nearestDistanceMeters) {
            nearestDistanceMeters = distMeters;
            nearestZone = zone;
        }

        if (distMeters <= effectiveRadius) {
            if (zone.risk === 'high') inHighZone = true;
            else inMediumZone = true;
        }

        const riskWeight = zone.risk === 'high' ? 1.0 : 0.72;
        const insideBonus = distMeters <= effectiveRadius
            ? (1.0 - clamp(distMeters / Math.max(effectiveRadius, 1), 0, 1) * 0.35) * 0.55
            : 0;
        const falloff = Math.exp(-distKm / 12);
        zoneInfluence += (falloff * 0.65 + insideBonus) * riskWeight * zone.densityWeight;
    });

    const proximityScore = clamp(0.28 + zoneInfluence * 0.62, 0.28, 1.78);

    const hasLive = typeof appState.currentDischarge === 'number' && Number.isFinite(appState.currentDischarge);
    const hasMax = typeof appState.maxDischarge === 'number' && Number.isFinite(appState.maxDischarge);
    const fallbackQ = safeNum(nearestZone.densityWeight, 1.0) * 36;
    const effectiveDischarge = hasLive
        ? appState.currentDischarge
        : (hasMax ? appState.maxDischarge : fallbackQ);
    const safeQ = safeNum(effectiveDischarge, fallbackQ);

    const dischargeFactor = clamp(0.75 + Math.log10(Math.max(1, safeQ) + 1) * 0.28, 0.75, 1.80);

    const highRisk = Math.round(310 * Math.pow(level, 1.28) * proximityScore * dischargeFactor);
    const medRisk = Math.round(960 * Math.pow(level, 1.18) * (0.35 + proximityScore * 0.65) * (0.5 + dischargeFactor * 0.5));
    const infra = Math.round(88 * Math.pow(level, 1.15) * proximityScore * (0.4 + dischargeFactor * 0.6));
    const rawArea = 3.8 * Math.pow(level, 1.1) * (0.45 + proximityScore * 0.55) * (0.65 + dischargeFactor * 0.35);

    // NaN guard: if any calculation yields NaN/Infinity, substitute a safe placeholder
    const safeInt = n => (Number.isFinite(n) && n >= 0) ? n : 0;
    const safeArea = Number.isFinite(rawArea) && rawArea >= 0 ? rawArea.toFixed(1) : '0.0';

    return {
        highRisk: safeInt(highRisk),
        medRisk: safeInt(medRisk),
        infra: safeInt(infra),
        area: safeArea,
        nearestZone,
        nearestDistanceKm: nearestDistanceMeters / 1000,
        inHighZone,
        inMediumZone,
        effectiveDischarge: safeQ
    };
}

// ─── Recommendations ──────────────────────────────────────────────────────────
function updateRecommendations(metrics) {
    const recList = document.getElementById('recList');
    if (!recList) return;

    const level = safeNum(appState.waterLevel, 3.0);
    const isSardoba = metrics.nearestZone && metrics.nearestZone.region === 'sardoba';
    const items = [];

    if (metrics.inHighZone || level >= 6.0) {
        items.push(
            `${metrics.nearestZone.name} bo'ylab tezkor evakuatsiya va` +
            ` ogohlantirish signalini faollashtirish` +
            (isSardoba ? ` (suv ombori to'g'oni buzilishi protokoli)` : '') + `.`
        );
        items.push(
            `Suv sathi (${level.toFixed(1)} m) va oqim ` +
            `(${Number.isFinite(metrics.effectiveDischarge) ? metrics.effectiveDischarge.toFixed(1) : '—'} m³/s) ` +
            `sababli damba va ko'prik tayanchlarini kuchaytirilgan nazoratga olish.`
        );
        items.push(
            `Xavf ostidagi ${metrics.infra.toLocaleString()} ta bino hududida ` +
            `elektr va gaz tarmoqlarini xavfsiz uzishga tayyorlash.`
        );
        if (isSardoba) {
            items.push(
                `Sirdaryo quyi havzasidagi (Oqoltin, Mirzaobod) qishloqlarni suv ombori ` +
                `to'g'oni xavfi haqida tezkor xabardor qilish va to'g'on diagnostikasini o'tkazish.`
            );
        }
    } else if (metrics.inMediumZone || level >= 3.0) {
        items.push(
            `${metrics.nearestZone.name} ` +
            `(${metrics.nearestDistanceKm.toFixed(1)} km masofada) ` +
            `bo'yicha suv sathi monitoringini har 30 daqiqada yangilash.`
        );
        items.push(
            `Qirg'oq bo'yi aholisini ehtiyot choralari haqida xabardor qilish ` +
            `va drenaj kanallarini tozalash.`
        );
        items.push(`Evakuatsiya punktlari hamda favqulodda texnikalarni shay holatga keltirish.`);
    } else {
        items.push(
            `Tanlangan nuqta eng yaqin xavf zonasidan ` +
            `${metrics.nearestDistanceKm.toFixed(1)} km uzoqlikda — profilaktik kuzatuv rejimini saqlash.`
        );
        items.push(
            `Joriy suv sathi (${level.toFixed(1)} m) bo'yicha mahalliy ariq ` +
            `va kollektorlar o'tkazuvchanligini tekshirish.`
        );
    }

    recList.textContent = '';
    items.forEach(text => {
        const li = document.createElement('li');
        const icon = document.createElement('i');
        icon.className = 'fa-solid fa-circle-chevron-right';
        icon.setAttribute('aria-hidden', 'true');
        const span = document.createElement('span');
        span.textContent = text;
        li.appendChild(icon);
        li.appendChild(span);
        recList.appendChild(li);
    });
}

// ─── UI Impact Update ─────────────────────────────────────────────────────────
function updateImpactUI() {
    let metrics;
    try {
        metrics = calculateImpactMetrics();
    } catch (err) {
        console.error('calculateImpactMetrics error:', err);
        // Safe fallback display
        const safeSet = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
        safeSet('highRiskVal', '— kishi');
        safeSet('medRiskVal', '— kishi');
        safeSet('infraVal', '— ta');
        safeSet('areaVal', '— km²');
        return null;
    }

    const highRiskEl = document.getElementById('highRiskVal');
    const medRiskEl = document.getElementById('medRiskVal');
    const infraEl = document.getElementById('infraVal');
    const areaEl = document.getElementById('areaVal');

    if (highRiskEl) highRiskEl.textContent = `${metrics.highRisk.toLocaleString()} kishi`;
    if (medRiskEl) medRiskEl.textContent = `${metrics.medRisk.toLocaleString()} kishi`;
    if (infraEl) infraEl.textContent = `${metrics.infra.toLocaleString()} ta`;
    if (areaEl) areaEl.textContent = `${metrics.area} km²`;

    updateRecommendations(metrics);
    return metrics;
}

// ─── Flood Data Fetch (Open-Meteo) ───────────────────────────────────────────
async function fetchFloodData(lat, lon, locationName) {
    const requestId = ++activeFetchId;
    const currentEl = document.getElementById('currentDischargeVal');
    const maxEl = document.getElementById('maxDischargeVal');
    const coordInfoEl = document.getElementById('selectedCoordInfo');

    appState.lat = safeNum(lat, regions.tashkent.center[0]);
    appState.lon = safeNum(lon, regions.tashkent.center[1]);
    if (locationName) appState.locationName = locationName;
    appState.currentDischarge = null;
    appState.maxDischarge = null;

    if (currentEl) currentEl.textContent = 'Yuklanmoqda...';
    if (maxEl) maxEl.textContent = 'Yuklanmoqda...';
    if (coordInfoEl) {
        coordInfoEl.innerHTML =
            `<i class="fa-solid fa-location-dot" aria-hidden="true"></i> ` +
            `${appState.locationName} (${appState.lat.toFixed(4)}, ${appState.lon.toFixed(4)})`;
    }

    // Immediate recalculation using proximity & water level (before API responds)
    updateImpactUI();

    try {
        const url =
            `https://flood-api.open-meteo.com/v1/flood` +
            `?latitude=${appState.lat}&longitude=${appState.lon}` +
            `&daily=river_discharge&forecast_days=7`;
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (requestId !== activeFetchId) return;

        const discharges = (data && data.daily && data.daily.river_discharge) || [];
        const valid = discharges.filter(v => typeof v === 'number' && Number.isFinite(v));

        if (valid.length > 0) {
            appState.currentDischarge = valid[0];
            appState.maxDischarge = Math.max(...valid);
            if (currentEl) currentEl.textContent = `${valid[0].toLocaleString()} m³/s`;
            if (maxEl) maxEl.textContent = `${appState.maxDischarge.toLocaleString()} m³/s`;
        } else {
            if (currentEl) currentEl.textContent = "Ma'lumot yo'q";
            if (maxEl) maxEl.textContent = "Ma'lumot yo'q";
        }
    } catch (err) {
        if (requestId !== activeFetchId) return;
        console.warn('Open-Meteo API unavailable (offline or network):', err.message);
        if (currentEl) currentEl.textContent = 'Offline (Keshdan)';
        if (maxEl) maxEl.textContent = 'Offline (Keshdan)';
    }

    if (requestId === activeFetchId) {
        updateImpactUI();
    }
}

// ─── Marker ───────────────────────────────────────────────────────────────────
function setLocationMarker(lat, lon, popupText) {
    if (activeMarker) map.removeLayer(activeMarker);
    activeMarker = L.marker([lat, lon]).addTo(map);
    if (popupText) activeMarker.bindPopup(popupText).openPopup();
}

// ─── Region UI Controls ───────────────────────────────────────────────────────
const regionSelect = document.getElementById('regionSelect');
const regionButtons = document.querySelectorAll('.region-btn[data-region]');
const waterLevelInput = document.getElementById('waterLevel');
const waterLevelVal = document.getElementById('waterLevelVal');
const severityBadge = document.getElementById('waterSeverityBadge');
const runAnalysisBtn = document.getElementById('runAnalysisBtn');
const appContainer = document.getElementById('appContainer');
const toggleMapBtn = document.getElementById('toggleMapSizeBtn');

function syncRegionButtons(selectedKey) {
    regionButtons.forEach(btn => {
        const isActive = btn.getAttribute('data-region') === selectedKey;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });
}

function selectRegion(regionKey) {
    const region = regions[regionKey];
    if (!region) return;

    appState.regionKey = regionKey;
    syncRegionButtons(regionKey);
    if (regionSelect && regionSelect.value !== regionKey) regionSelect.value = regionKey;

    map.flyTo(region.center, region.zoom, { duration: 1.4, easeLinearity: 0.25 });
    setLocationMarker(
        region.center[0], region.center[1],
        `<b>${region.name}</b><br><small style="color:#94a3b8">${region.description}</small>`
    );
    fetchFloodData(region.center[0], region.center[1], region.name);
}

if (regionSelect) {
    regionSelect.addEventListener('change', e => selectRegion(e.target.value));
}

if (regionButtons.length) {
    syncRegionButtons(regionSelect ? regionSelect.value : 'tashkent');
    regionButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const key = btn.getAttribute('data-region');
            if (key) selectRegion(key);
        });
    });
}

// ─── Map Click ────────────────────────────────────────────────────────────────
map.on('click', e => {
    const lat = safeNum(e.latlng.lat, appState.lat);
    const lng = safeNum(e.latlng.lng, appState.lon);
    map.flyTo([lat, lng], Math.max(map.getZoom(), 11), { duration: 1.0, easeLinearity: 0.25 });
    setLocationMarker(lat, lng, `<b>Tanlangan nuqta</b><br>Lat: ${lat.toFixed(4)}, Lon: ${lng.toFixed(4)}`);
    fetchFloodData(lat, lng, 'Tanlangan nuqta');
});

// ─── Slider ───────────────────────────────────────────────────────────────────
function updateSliderVisuals(rawValue) {
    if (!waterLevelInput) return;
    const num = safeNum(rawValue, 3.0);
    const min = safeNum(waterLevelInput.min, 0.5);
    const max = safeNum(waterLevelInput.max, 10.0);
    const pct = clamp(((num - min) / (max - min)) * 100, 0, 100);

    waterLevelInput.style.setProperty('--slider-pct', `${pct}%`);
    waterLevelInput.setAttribute('aria-valuenow', num.toFixed(1));
    if (waterLevelVal) waterLevelVal.textContent = `${num.toFixed(1)} m`;

    if (severityBadge) {
        severityBadge.classList.remove('severity-low', 'severity-medium', 'severity-high', 'severity-critical');
        if (num <= 2.0) {
            severityBadge.textContent = 'Past';
            severityBadge.classList.add('severity-low');
        } else if (num <= 4.5) {
            severityBadge.textContent = "O'rta";
            severityBadge.classList.add('severity-medium');
        } else if (num <= 7.5) {
            severityBadge.textContent = 'Yuqori';
            severityBadge.classList.add('severity-high');
        } else {
            severityBadge.textContent = 'Kritik';
            severityBadge.classList.add('severity-critical');
        }
    }
}

if (waterLevelInput) {
    appState.waterLevel = safeNum(waterLevelInput.value, 3.0);
    updateSliderVisuals(appState.waterLevel);

    waterLevelInput.addEventListener('input', e => {
        const level = safeNum(e.target.value, 3.0);
        appState.waterLevel = level;
        updateSliderVisuals(level);
        renderFloodZones(level);
        updateImpactUI();
    });
}

if (runAnalysisBtn && waterLevelInput) {
    runAnalysisBtn.addEventListener('click', () => {
        const level = safeNum(waterLevelInput.value, 3.0);
        appState.waterLevel = level;
        updateSliderVisuals(level);
        renderFloodZones(level);
        const metrics = updateImpactUI();

        if (metrics) {
            console.log(
                `HydroSense tahlil: (${appState.lat.toFixed(4)}, ${appState.lon.toFixed(4)}) | ` +
                `${level}m | yuqori xavf: ${metrics.highRisk}, o'rta: ${metrics.medRisk}, ` +
                `binolar: ${metrics.infra}, maydon: ${metrics.area}km²`
            );
        }
    });
}

if (toggleMapBtn && appContainer) {
    toggleMapBtn.addEventListener('click', () => {
        const expanded = appContainer.classList.toggle('map-expanded');
        toggleMapBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
        setTimeout(() => map.invalidateSize(), 260);
    });
}

// ─── Initial Render ───────────────────────────────────────────────────────────
renderFloodZones(appState.waterLevel);
const initialRegion = regions.tashkent;
setLocationMarker(
    initialRegion.center[0], initialRegion.center[1],
    `<b>${initialRegion.name}</b><br><small style="color:#94a3b8">${initialRegion.description}</small>`
);
fetchFloodData(initialRegion.center[0], initialRegion.center[1], initialRegion.name);
