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
        description: "Chirchiq daryosi va Bo'zsuv / Qorasuv kanallari bo'ylab simulyatsion xavf"
    },
    fergana: {
        center: [40.3842, 71.7843], zoom: 10,
        name: "Farg'ona vodiysi / Sirdaryo",
        description: "Marg'ilonsoy, Katta Farg'ona kanali va Sirdaryo tekisligi yo'nalishi"
    },
    samarkand: {
        center: [39.6542, 66.9597], zoom: 11,
        name: 'Samarqand / Zarafshon',
        description: "Zarafshon daryosi, Siyob va Darg'om kanallari o'zani bo'ylab"
    },
    sardoba: {
        center: [40.2300, 68.4500], zoom: 11,
        name: 'Sardoba / Sirdaryo (Suv ombori)',
        description: "Sardoba suv ombori havzasi va quyi Oqoltin–Mirzaobod sug'orish kanallari yo'nalishidagi simulyatsion xavf"
    }
};

function freezeCoords(coords) {
    return Object.freeze(coords.map(pt => Object.freeze([pt[0], pt[1]])));
}

function getPolygonCentroid(vertices) {
    let latSum = 0;
    let lonSum = 0;
    vertices.forEach(([lat, lon]) => {
        latSum += lat;
        lonSum += lon;
    });
    return Object.freeze([latSum / vertices.length, lonSum / vertices.length]);
}

// ─── Directional Polygon Flood Risk Zones (Aligned to Real Waterways) ───────
const floodZones = [
    // ── Toshkent / Chirchiq ─────────────────────────────────────────────────
    {
        region: 'tashkent',
        coords: [41.3260, 69.2600],
        risk: 'high',
        name: "Chilonzor / Bo'zsuv kanali",
        sectorType: 'Kanal / Zich aholi hududi',
        detail: "Bo'zsuv (Anhor) kanali o'zani bo'ylab Shayxontohur va Chilonzor qirg'oq mahallalari yo'nalishida toshqin xavfi.",
        densityWeight: 1.25,
        baseCoords: freezeCoords([
            [41.356, 69.286],
            [41.362, 69.298],
            [41.328, 69.268],
            [41.296, 69.236],
            [41.290, 69.222],
            [41.322, 69.252]
        ])
    },
    {
        region: 'tashkent',
        coords: [41.3420, 69.3320],
        risk: 'high',
        name: "Yunusobod / Qorasuv o'zani",
        sectorType: 'Kanal / Turar-joy va infratuzilma',
        detail: "Qorasuv kanali o'zani bo'ylab Yunusobod va Mirzo-Ulug'bek ko'priklari hamda qirg'oqbo'yi uylar xavf ostida.",
        densityWeight: 1.30,
        baseCoords: freezeCoords([
            [41.376, 69.348],
            [41.380, 69.362],
            [41.342, 69.340],
            [41.306, 69.316],
            [41.302, 69.302],
            [41.338, 69.324]
        ])
    },
    {
        region: 'tashkent',
        coords: [41.2580, 69.2550],
        risk: 'medium',
        name: "Sergeli / Chirchiq quyi qirg'og'i",
        sectorType: "Daryo qirg'og'i / Tashqi zona",
        detail: "Chirchiq daryosi quyi oqimining tashqi qirg'oqbo'yi tekisligi — Sergeli va Yangihayot sanoat-turar-joy yo'lagi.",
        densityWeight: 1.05,
        baseCoords: freezeCoords([
            [41.288, 69.298],
            [41.278, 69.312],
            [41.236, 69.235],
            [41.224, 69.198],
            [41.238, 69.190],
            [41.268, 69.258]
        ])
    },
    {
        region: 'tashkent',
        coords: [41.4300, 69.4880],
        risk: 'medium',
        name: 'Chirchiq shahri / Yuqori oqim',
        sectorType: "Yuqori oqim / Tashqi qirg'oq",
        detail: "Chirchiq daryosi yuqori oqimi tashqi qirg'oqbo'yi hududlari va sanoat yo'lagi.",
        densityWeight: 0.95,
        baseCoords: freezeCoords([
            [41.462, 69.528],
            [41.452, 69.545],
            [41.404, 69.455],
            [41.396, 69.435],
            [41.412, 69.428],
            [41.448, 69.496]
        ])
    },

    // ── Farg'ona vodiysi / Sirdaryo ──────────────────────────────────────────
    {
        region: 'fergana',
        coords: [40.4000, 71.7660],
        risk: 'high',
        name: "Farg'ona / Marg'ilonsoy o'zani",
        sectorType: 'Soy o‘zani / Shahar markazi',
        detail: "Marg'ilonsoy o'zani bo'ylab Farg'ona markazidan Marg'ilon tomon yo'nalgan suv toshqini koridori.",
        densityWeight: 1.20,
        baseCoords: freezeCoords([
            [40.352, 71.782],
            [40.356, 71.796],
            [40.405, 71.774],
            [40.448, 71.750],
            [40.442, 71.734],
            [40.396, 71.758]
        ])
    },
    {
        region: 'fergana',
        coords: [40.4720, 71.7250],
        risk: 'high',
        name: "Marg'ilon / Katta Farg'ona kanali",
        sectorType: 'Magistral kanal / Aholi hududi',
        detail: "Katta Farg'ona kanali o'zani bo'ylab Marg'ilon shimoliy mahallalari va ko'priklar yo'nalishi.",
        densityWeight: 1.25,
        baseCoords: freezeCoords([
            [40.456, 71.648],
            [40.468, 71.646],
            [40.482, 71.726],
            [40.494, 71.805],
            [40.480, 71.808],
            [40.468, 71.726]
        ])
    },
    {
        region: 'fergana',
        coords: [40.5600, 71.6200],
        risk: 'medium',
        name: 'Sirdaryo vodiysi shimoliy tekisligi',
        sectorType: "Tashqi qirg'oq / Qishloq xo'jaligi",
        detail: "Sirdaryo o'zanining janubiy tashqi qirg'oqbo'yi tekisligi va sug'oriladigan ekin maydonlari.",
        densityWeight: 1.00,
        baseCoords: freezeCoords([
            [40.542, 71.535],
            [40.562, 71.538],
            [40.585, 71.695],
            [40.562, 71.702],
            [40.548, 71.620],
            [40.534, 71.555]
        ])
    },
    {
        region: 'fergana',
        coords: [40.3420, 71.8600],
        risk: 'medium',
        name: "Quvasoy / Toshloq oqim yo'lagi",
        sectorType: "Tashqi qirg'oq / Ekin va qishloqlar",
        detail: "Quvasoy tog'oldi oqimining Toshloq tekisligi tomon tashqi qirg'oqbo'yi pastliklari.",
        densityWeight: 0.95,
        baseCoords: freezeCoords([
            [40.308, 71.892],
            [40.324, 71.908],
            [40.376, 71.836],
            [40.360, 71.816],
            [40.334, 71.854],
            [40.302, 71.874]
        ])
    },

    // ── Samarqand / Zarafshon ────────────────────────────────────────────────
    {
        region: 'samarkand',
        coords: [39.7120, 66.9850],
        risk: 'high',
        name: "Zarafshon daryosi o'zani (Shimoliy)",
        sectorType: "Daryo o'zani / Qirg'oq hududi",
        detail: "Zarafshon daryosining haqiqiy o'zani bo'ylab Cho'pon-ota etaklari va ko'prik yo'nalishidagi toshqin zonasi.",
        densityWeight: 1.22,
        baseCoords: freezeCoords([
            [39.702, 66.908],
            [39.716, 66.910],
            [39.726, 67.055],
            [39.710, 67.058],
            [39.704, 66.985],
            [39.696, 66.925]
        ])
    },
    {
        region: 'samarkand',
        coords: [39.6600, 66.9640],
        risk: 'high',
        name: 'Siyob kanali / Samarqand markazi',
        sectorType: 'Kanal / Tarixiy va turar-joy zona',
        detail: "Siyob kanali o'zani bo'ylab Samarqand markaziy mahallalari va drenaj kollektorlari yo'nalishi.",
        densityWeight: 1.28,
        baseCoords: freezeCoords([
            [39.644, 66.938],
            [39.656, 66.934],
            [39.678, 66.984],
            [39.666, 66.994],
            [39.654, 66.964],
            [39.638, 66.948]
        ])
    },
    {
        region: 'samarkand',
        coords: [39.6120, 66.9150],
        risk: 'medium',
        name: "Darg'om kanali qirg'oq zonasi",
        sectorType: "Tashqi qirg'oq / Bog' va ekin maydonlari",
        detail: "Darg'om kanali tashqi janubiy qirg'oqbo'yi bo'ylab bog'dorchilik va qishloq xo'jaligi yerlari.",
        densityWeight: 1.02,
        baseCoords: freezeCoords([
            [39.602, 66.850],
            [39.618, 66.852],
            [39.626, 66.976],
            [39.608, 66.980],
            [39.602, 66.915],
            [39.594, 66.868]
        ])
    },
    {
        region: 'samarkand',
        coords: [39.7260, 66.8550],
        risk: 'medium',
        name: 'Oqdaryo / Qoradaryo tutashuvi',
        sectorType: "Tashqi qirg'oq / Qishloq hududlari",
        detail: "Zarafshonning Oqdaryo va Qoradaryo tarmoqlariga ajralish nuqtasidagi tashqi qirg'oqbo'yi.",
        densityWeight: 0.96,
        baseCoords: freezeCoords([
            [39.712, 66.802],
            [39.734, 66.806],
            [39.748, 66.902],
            [39.726, 66.908],
            [39.718, 66.855],
            [39.704, 66.818]
        ])
    },

    // ── Sardoba / Sirdaryo (Suv ombori havzasi) ──────────────────────────────
    {
        region: 'sardoba',
        coords: [40.2320, 68.4480],
        risk: 'high',
        name: "Sardoba suv ombori — to'g'on va havza",
        sectorType: "Suv ombori to'g'oni / Kritik obyekt",
        detail: "Sardoba suv ombori kosasi va shimoliy to'g'on chizig'i bo'ylab bevosita yuqori bosim hududi.",
        densityWeight: 1.42,
        baseCoords: freezeCoords([
            [40.208, 68.422],
            [40.246, 68.416],
            [40.260, 68.448],
            [40.248, 68.476],
            [40.214, 68.472],
            [40.202, 68.446]
        ])
    },
    {
        region: 'sardoba',
        coords: [40.2640, 68.5250],
        risk: 'high',
        name: "Sardoba / Oqoltin — asosiy chiqish o'zani",
        sectorType: "Oqim o'zani / Aholi va kanal yo'lagi",
        detail: "To'g'ondan shimoli-sharq va sharq tomonga Oqoltin kanallari o'zani bo'ylab asosiy suv chiqish yo'nalishi.",
        densityWeight: 1.30,
        baseCoords: freezeCoords([
            [40.252, 68.468],
            [40.272, 68.482],
            [40.288, 68.562],
            [40.254, 68.598],
            [40.242, 68.545],
            [40.244, 68.482]
        ])
    },
    {
        region: 'sardoba',
        coords: [40.1750, 68.5650],
        risk: 'medium',
        name: "Mirzaobod / Quyi sug'orish kanali",
        sectorType: "Tashqi qirg'oq / Sug'orish kanali",
        detail: "Janubiy Mirzacho'l va Mirzaobod sug'orish kanallari tashqi qirg'oqbo'yi ekin maydonlari.",
        densityWeight: 1.06,
        baseCoords: freezeCoords([
            [40.198, 68.495],
            [40.212, 68.518],
            [40.172, 68.642],
            [40.145, 68.625],
            [40.165, 68.555],
            [40.184, 68.502]
        ])
    },
    {
        region: 'sardoba',
        coords: [40.2680, 68.3350],
        risk: 'medium',
        name: "Sirdaryo tekisligi — g'arbiy qirg'oqbo'yi",
        sectorType: "Tashqi tekislik / Melioratsiya zonasi",
        detail: "Suv omboridan g'arbiy pastliklar va kollektor kanallari tashqi qirg'oqbo'yi hududlari.",
        densityWeight: 1.00,
        baseCoords: freezeCoords([
            [40.242, 68.398],
            [40.266, 68.404],
            [40.302, 68.278],
            [40.272, 68.264],
            [40.252, 68.328],
            [40.236, 68.382]
        ])
    }
];

// Lock immutable baseLatLngs & center anchor for each zone so scaling never shifts position
floodZones.forEach(zone => {
    zone.baseLatLngs = zone.baseCoords;
    zone.fixedCenter = getPolygonCentroid(zone.baseLatLngs);
    Object.freeze(zone);
});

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

const floodZonesLayer = L.layerGroup().addTo(map);
const zoneMarkersLayer = L.layerGroup().addTo(map);
const zoneLayerEntries = []; // Persistent layer refs updated in place
let activeMarker = null;
let activeFetchId = 0;

// ─── Geometry & Math Utilities ───────────────────────────────────────────────
function clamp(value, min, max) {
    if (!Number.isFinite(value)) return min;
    return Math.min(max, Math.max(min, value));
}

function safeNum(val, fallback) {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
}

function getPopupOptions() {
    const isMobile = window.innerWidth <= 900;
    return {
        maxWidth: isMobile ? 235 : 310,
        minWidth: isMobile ? 160 : 210,
        autoPan: true,
        autoPanPaddingTopLeft: L.point(isMobile ? 54 : 24, isMobile ? 52 : 24),
        autoPanPaddingBottomRight: L.point(isMobile ? 54 : 24, isMobile ? 24 : 24)
    };
}

function getRiskIntensity(waterLevel) {
    const level = safeNum(waterLevel, 3.0);
    return clamp((level - 0.5) / 9.5, 0, 1);
}

function getScaleFactor(waterLevel) {
    const level = safeNum(waterLevel, 3.0);
    // 0.5 m => 0.75x; 3.0 m => 1.00x; 10.0 m => 1.35x around fixedCenter
    return level <= 3.0
        ? clamp(0.75 + ((level - 0.5) / 2.5) * 0.25, 0.75, 1.0)
        : clamp(1.0 + ((level - 3.0) / 7.0) * 0.35, 1.0, 1.35);
}

function getScaledPolygonVertices(zone, waterLevel) {
    const scale = getScaleFactor(waterLevel);
    const [cLat, cLon] = zone.fixedCenter;
    return zone.baseLatLngs.map(([vLat, vLon]) => [
        cLat + (vLat - cLat) * scale,
        cLon + (vLon - cLon) * scale
    ]);
}

function isPointInPolygon(point, vertices) {
    const [px, py] = point;
    let inside = false;
    for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
        const [xi, yi] = vertices[i];
        const [xj, yj] = vertices[j];
        const intersect = ((yi > py) !== (yj > py)) &&
            (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-12) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
}

function getDistanceToPolygonMeters(lat, lon, vertices) {
    if (isPointInPolygon([lat, lon], vertices)) {
        return 0;
    }
    const pointLatLng = L.latLng(lat, lon);
    let minMeters = Infinity;

    for (let i = 0; i < vertices.length; i++) {
        const a = vertices[i];
        const b = vertices[(i + 1) % vertices.length];
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        [a, mid, b].forEach(pt => {
            const d = pointLatLng.distanceTo(L.latLng(pt[0], pt[1]));
            if (d < minMeters) minMeters = d;
        });
    }
    return minMeters;
}

function buildZonePopupHtml(zone, level) {
    const isHigh = zone.risk === 'high';
    const riskLabel = isHigh ? '🔴 YUQORI XAVF' : "🟡 O'RTA XAVF";
    const regionName = regions[zone.region] ? regions[zone.region].name : zone.region;

    return (
        `<div class="zone-popup">` +
        `<strong>${zone.name}</strong>` +
        `<div class="zone-sector-badge ${isHigh ? 'badge-high' : 'badge-med'}">${zone.sectorType}</div>` +
        `<p class="zone-popup-detail">${zone.detail}</p>` +
        `<div class="zone-popup-meta">` +
        `<span>📍 <b>Havza:</b> ${regionName}</span>` +
        `<span>⚠️ <b>Daraja:</b> ${riskLabel}</span>` +
        `<span>💧 <b>Suv sathi:</b> ${level.toFixed(1)} m</span>` +
        `</div>` +
        `<small class="zone-popup-sim">⚙️ Relyef + suv sathi + oqim asosidagi simulyatsion baholash</small>` +
        `</div>`
    );
}

// ─── Initialize Persistent Polygon & Checkpoint Layers Once ──────────────────
function initFloodZoneLayers(initialLevel) {
    const level = safeNum(initialLevel, 3.0);
    const intensity = getRiskIntensity(level);
    const popupOpts = getPopupOptions();
    const isDesktop = window.innerWidth > 900;

    floodZones.forEach(zone => {
        const isHigh = zone.risk === 'high';
        const color = isHigh ? '#ef4444' : '#eab308';
        const vertices = getScaledPolygonVertices(zone, level);
        const popupHtml = buildZonePopupHtml(zone, level);

        const polygon = L.polygon(vertices, {
            color,
            fillColor: color,
            fillOpacity: (isHigh ? 0.28 : 0.20) + intensity * 0.20,
            weight: 2 + intensity * 1.2,
            lineJoin: 'round',
            bubblingMouseEvents: false
        });

        polygon.bindPopup(popupHtml, popupOpts);
        if (isDesktop) {
            polygon.bindTooltip(`${zone.name} — ${zone.sectorType}`, {
                sticky: true,
                direction: 'top',
                className: 'zone-tooltip'
            });
        }
        floodZonesLayer.addLayer(polygon);

        const checkpoint = L.circleMarker(zone.coords, {
            radius: isHigh ? 6 : 5,
            color: '#f8fafc',
            weight: 1.5,
            fillColor: color,
            fillOpacity: 0.95,
            bubblingMouseEvents: false
        });

        checkpoint.bindPopup(popupHtml, popupOpts);
        if (isDesktop) {
            checkpoint.bindTooltip(zone.name, {
                direction: 'top',
                offset: [0, -6],
                className: 'zone-tooltip'
            });
        }
        zoneMarkersLayer.addLayer(checkpoint);

        zoneLayerEntries.push({ zone, polygon, checkpoint });
    });
}

// Scale polygon smoothly around fixedCenter and update style & popup text
function renderFloodZones(waterLevel) {
    const level = safeNum(waterLevel, 3.0);
    if (zoneLayerEntries.length === 0) {
        initFloodZoneLayers(level);
        return;
    }

    const intensity = getRiskIntensity(level);
    zoneLayerEntries.forEach(({ zone, polygon, checkpoint }) => {
        const isHigh = zone.risk === 'high';
        const vertices = getScaledPolygonVertices(zone, level);
        const popupHtml = buildZonePopupHtml(zone, level);
        polygon.setLatLngs(vertices);
        polygon.setStyle({
            fillOpacity: (isHigh ? 0.28 : 0.20) + intensity * 0.20,
            weight: 2 + intensity * 1.2
        });
        polygon.setPopupContent(popupHtml);
        checkpoint.setPopupContent(popupHtml);
    });
}

// ─── Impact Metrics Calculation ───────────────────────────────────────────────
function calculateImpactMetrics() {
    const level = safeNum(appState.waterLevel, 3.0);
    const lat = safeNum(appState.lat, regions.tashkent.center[0]);
    const lon = safeNum(appState.lon, regions.tashkent.center[1]);

    let nearestZone = floodZones[0];
    let nearestDistanceMeters = Infinity;
    let inHighZone = false;
    let inMediumZone = false;
    let zoneInfluence = 0;

    floodZones.forEach(zone => {
        const vertices = getScaledPolygonVertices(zone, level);
        const distMeters = safeNum(getDistanceToPolygonMeters(lat, lon, vertices), 1e9);
        const distKm = distMeters / 1000;

        if (distMeters < nearestDistanceMeters) {
            nearestDistanceMeters = distMeters;
            nearestZone = zone;
        }

        const inside = distMeters === 0;
        if (inside) {
            if (zone.risk === 'high') inHighZone = true;
            else inMediumZone = true;
        }

        const riskWeight = zone.risk === 'high' ? 1.0 : 0.72;
        const insideBonus = inside ? 0.58 : 0;
        const falloff = Math.exp(-distKm / 10);
        zoneInfluence += (falloff * 0.65 + insideBonus) * riskWeight * zone.densityWeight;
    });

    const proximityScore = clamp(0.28 + zoneInfluence * 0.62, 0.28, 1.82);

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
    const zone = metrics.nearestZone;
    const isSardoba = zone && zone.region === 'sardoba';
    const items = [];

    if (metrics.inHighZone || level >= 6.0) {
        items.push(
            `${zone.name} (${zone.sectorType}) bo'ylab tezkor evakuatsiya va ogohlantirish signalini faollashtirish` +
            (isSardoba ? " (suv ombori to'g'oni favqulodda protokoli)." : '.')
        );
        items.push(
            `Suv sathi (${level.toFixed(1)} m) va oqim (${Number.isFinite(metrics.effectiveDischarge) ? metrics.effectiveDischarge.toFixed(1) : '—'} m³/s) ` +
            `sababli damba, kanal qirg'oqlari va ko'prik tayanchlarini kuchaytirilgan nazoratga olish.`
        );
        items.push(
            `Xavf ostidagi ${metrics.infra.toLocaleString()} ta bino hududida elektr va gaz tarmoqlarini xavfsiz uzishga tayyorlash.`
        );
        if (isSardoba) {
            items.push(
                "Sirdaryo quyi havzasidagi Oqoltin va Mirzaobod hududlarini suv ombori chiqish yo'nalishi bo'yicha tezkor xabardor qilish."
            );
        }
    } else if (metrics.inMediumZone || level >= 3.0) {
        items.push(
            `${zone.name} (${zone.sectorType}, ${metrics.nearestDistanceKm.toFixed(1)} km masofada) bo'yicha suv sathi monitoringini har 30 daqiqada yangilash.`
        );
        items.push("Qirg'oq bo'yi aholisini ehtiyot choralari haqida xabardor qilish va drenaj kanallarini tozalash.");
        items.push('Evakuatsiya punktlari hamda favqulodda texnikalarni shay holatga keltirish.');
    } else {
        items.push(
            `Tanlangan nuqta eng yaqin xavf poligonidan (${zone.name}) ${metrics.nearestDistanceKm.toFixed(1)} km uzoqlikda — profilaktik kuzatuv rejimini saqlash.`
        );
        items.push(`Joriy suv sathi (${level.toFixed(1)} m) bo'yicha mahalliy ariq va kollektorlar o'tkazuvchanligini tekshirish.`);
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

// ─── Marker (without autoPan fighting flyTo) ─────────────────────────────────
function setLocationMarker(lat, lon, popupText, deferOpen = false) {
    if (activeMarker) map.removeLayer(activeMarker);
    activeMarker = L.marker([lat, lon]).addTo(map);
    if (popupText) {
        activeMarker.bindPopup(popupText, getPopupOptions());
        if (deferOpen) {
            map.once('moveend', () => {
                if (activeMarker) activeMarker.openPopup();
            });
        } else {
            activeMarker.openPopup();
        }
    }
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

    map.stop();
    setLocationMarker(
        region.center[0], region.center[1],
        `<b>${region.name}</b><br><small style="color:#94a3b8">${region.description}</small>`,
        true
    );
    map.flyTo(region.center, region.zoom, { duration: 1.2, easeLinearity: 0.25 });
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
    map.stop();
    setLocationMarker(
        lat, lng,
        `<b>Tanlangan nuqta</b><br>Lat: ${lat.toFixed(4)}, Lon: ${lng.toFixed(4)}`,
        false
    );
    map.panTo([lat, lng], { animate: true, duration: 0.45 });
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
    `<b>${initialRegion.name}</b><br><small style="color:#94a3b8">${initialRegion.description}</small>`,
    false
);
fetchFloodData(initialRegion.center[0], initialRegion.center[1], initialRegion.name);
