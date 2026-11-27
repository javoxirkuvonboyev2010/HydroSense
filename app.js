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

// 1. Satellite Layer (Esri World Imagery - Free, No API key required)
const satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community',
    maxZoom: 19
});

// 2. Dark Mode OSM Layer (OpenStreetMap with CSS filter for dark theme)
const darkOsmLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
    className: 'dark-osm-tile'
});

// Add default layer (Satellite) to map
satelliteLayer.addTo(map);

// Add Layer Control to switch between Satellite and Dark OSM
const baseLayers = {
    "Sun'iy yo'ldosh (Satellite)": satelliteLayer,
    "Qorong'i xarita (OSM Dark)": darkOsmLayer
};

L.control.layers(baseLayers, null, { position: 'topright' }).addTo(map);

// Region coordinates configuration for smooth flyTo & API fetch
const regions = {
    tashkent: { center: [41.3111, 69.2797], zoom: 11, name: 'Toshkent viloyati / Chirchiq havzasi' },
    fergana: { center: [40.3842, 71.7843], zoom: 10, name: "Farg'ona vodiysi / Sirdaryo" },
    samarkand: { center: [39.6542, 66.9597], zoom: 11, name: 'Samarqand / Zarafshon' },
    sardoba: { center: [40.2300, 68.4500], zoom: 11, name: 'Sardoba / Sirdaryo (Suv ombori)' }
};

// Flood risk zones along river/canal channels across all 4 basins
const floodZones = [
    // Toshkent / Chirchiq havzasi
    { region: 'tashkent', coords: [41.3550, 69.2550], radius: 2800, risk: 'high', name: "Chilonzor / Bo'zsuv kanali", densityWeight: 1.25 },
    { region: 'tashkent', coords: [41.4050, 69.3250], radius: 3400, risk: 'high', name: "Yunusobod / Qorasuv o'zani", densityWeight: 1.30 },
    { region: 'tashkent', coords: [41.2800, 69.2100], radius: 2400, risk: 'medium', name: "Sergeli / Chirchiq quyi qirg'og'i", densityWeight: 1.05 },
    { region: 'tashkent', coords: [41.4550, 69.5200], radius: 3000, risk: 'medium', name: 'Chirchiq shahri / Yuqori oqim', densityWeight: 0.95 },

    // Farg'ona vodiysi / Sirdaryo
    { region: 'fergana', coords: [40.3880, 71.7860], radius: 3000, risk: 'high', name: "Farg'ona / Marg'ilonsoy o'zani", densityWeight: 1.20 },
    { region: 'fergana', coords: [40.4680, 71.7250], radius: 3400, risk: 'high', name: "Marg'ilon / Katta Farg'ona kanali", densityWeight: 1.25 },
    { region: 'fergana', coords: [40.5400, 71.6100], radius: 3800, risk: 'medium', name: 'Sirdaryo vodiysi shimoliy tekisligi', densityWeight: 1.00 },
    { region: 'fergana', coords: [40.3350, 71.8600], radius: 2600, risk: 'medium', name: "Quvasoy / Toshloq oqim yo'lagi", densityWeight: 0.95 },

    // Samarqand / Zarafshon
    { region: 'samarkand', coords: [39.6980, 66.9850], radius: 3200, risk: 'high', name: "Zarafshon daryosi o'zani (Shimoliy)", densityWeight: 1.22 },
    { region: 'samarkand', coords: [39.6540, 66.9600], radius: 2600, risk: 'high', name: 'Siyob kanali / Samarqand markazi', densityWeight: 1.28 },
    { region: 'samarkand', coords: [39.6120, 66.9150], radius: 2900, risk: 'medium', name: "Darg'om kanali qirg'oq zonasi", densityWeight: 1.02 },
    { region: 'samarkand', coords: [39.7250, 66.8550], radius: 3100, risk: 'medium', name: 'Oqdaryo / Qoradaryo tutashuvi', densityWeight: 0.96 },

    // Sardoba / Sirdaryo (Suv ombori havzasi)
    { region: 'sardoba', coords: [40.2300, 68.4500], radius: 3800, risk: 'high', name: "Sardoba suv ombori to'g'on hududi", densityWeight: 1.38 },
    { region: 'sardoba', coords: [40.2780, 68.4050], radius: 3400, risk: 'high', name: "Oqoltin / Sardoba asosiy oqim yo'li", densityWeight: 1.26 },
    { region: 'sardoba', coords: [40.1950, 68.5150], radius: 3000, risk: 'medium', name: "Mirzaobod / Quyi sug'orish kanali", densityWeight: 1.04 },
    { region: 'sardoba', coords: [40.3250, 68.3550], radius: 3500, risk: 'medium', name: 'Sirdaryo tekisligi tarqalish zonasi', densityWeight: 0.98 }
];

// Shared application state for synchronized live updates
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

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function renderFloodZones(waterLevel = appState.waterLevel) {
    floodZonesLayer.clearLayers();
    const multiplier = waterLevel / 3.0;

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

        const riskLabel = isHigh ? 'YUQORI' : "O'RTA";
        circle.bindPopup(
            `<strong>${zone.name}</strong><br>` +
            `Suv sathi: ${waterLevel.toFixed(1)} m<br>` +
            `Xavf darajasi: ${riskLabel}<br>` +
            `Ta'sir radiusi: ${(adjustedRadius / 1000).toFixed(1)} km`
        );
        floodZonesLayer.addLayer(circle);
    });
}

// Evaluate proximity to mapped flood zones and compute dynamic impact metrics
function calculateImpactMetrics() {
    const level = appState.waterLevel;
    const scale = level / 3.0;
    const selectedLatLng = L.latLng(appState.lat, appState.lon);

    let nearestZone = floodZones[0];
    let nearestDistanceMeters = Infinity;
    let inHighZone = false;
    let inMediumZone = false;
    let zoneInfluence = 0;

    floodZones.forEach(zone => {
        const distMeters = selectedLatLng.distanceTo(L.latLng(zone.coords));
        const effectiveRadius = zone.radius * scale;
        const distKm = distMeters / 1000;

        if (distMeters < nearestDistanceMeters) {
            nearestDistanceMeters = distMeters;
            nearestZone = zone;
        }

        if (distMeters <= effectiveRadius) {
            if (zone.risk === 'high') {
                inHighZone = true;
            } else {
                inMediumZone = true;
            }
        }

        const riskWeight = zone.risk === 'high' ? 1.0 : 0.72;
        const insideBonus = distMeters <= effectiveRadius
            ? (1.0 - (distMeters / Math.max(effectiveRadius, 1)) * 0.35) * 0.55
            : 0;
        const falloff = Math.exp(-distKm / 12);
        zoneInfluence += (falloff * 0.65 + insideBonus) * riskWeight * zone.densityWeight;
    });

    const proximityScore = clamp(0.28 + zoneInfluence * 0.62, 0.28, 1.78);

    const hasLiveDischarge = typeof appState.currentDischarge === 'number' && !Number.isNaN(appState.currentDischarge);
    const hasMaxDischarge = typeof appState.maxDischarge === 'number' && !Number.isNaN(appState.maxDischarge);
    const fallbackDischarge = nearestZone.densityWeight * 36;
    const effectiveDischarge = hasLiveDischarge
        ? appState.currentDischarge
        : (hasMaxDischarge ? appState.maxDischarge : fallbackDischarge);

    const dischargeFactor = clamp(0.75 + Math.log10(Math.max(1, effectiveDischarge) + 1) * 0.28, 0.75, 1.80);

    const highRisk = Math.round(310 * Math.pow(level, 1.28) * proximityScore * dischargeFactor);
    const medRisk = Math.round(960 * Math.pow(level, 1.18) * (0.35 + proximityScore * 0.65) * (0.5 + dischargeFactor * 0.5));
    const infra = Math.round(88 * Math.pow(level, 1.15) * proximityScore * (0.4 + dischargeFactor * 0.6));
    const area = (3.8 * Math.pow(level, 1.1) * (0.45 + proximityScore * 0.55) * (0.65 + dischargeFactor * 0.35)).toFixed(1);

    return {
        highRisk,
        medRisk,
        infra,
        area,
        nearestZone,
        nearestDistanceKm: nearestDistanceMeters / 1000,
        inHighZone,
        inMediumZone,
        effectiveDischarge
    };
}

function updateRecommendations(metrics) {
    const recList = document.getElementById('recList');
    if (!recList) return;

    const level = appState.waterLevel;
    const items = [];

    if (metrics.inHighZone || level >= 6.0) {
        items.push(`${metrics.nearestZone.name} bo'ylab tezkor evakuatsiya va ogohlantirish signalini faollashtirish.`);
        items.push(`Suv sathi (${level.toFixed(1)} m) va oqim (${metrics.effectiveDischarge.toFixed(1)} m³/s) sababli damba va ko'prik tayanchlarini kuchaytirilgan nazoratga olish.`);
        items.push(`Xavf ostidagi ${metrics.infra.toLocaleString()} ta bino hududida elektr va gaz tarmoqlarini xavfsiz uzishga tayyorlash.`);
    } else if (metrics.inMediumZone || level >= 3.0) {
        items.push(`${metrics.nearestZone.name} (${metrics.nearestDistanceKm.toFixed(1)} km masofada) bo'yicha suv sathi monitoringini har 30 daqiqada yangilash.`);
        items.push("Qirg'oq bo'yi aholisini ehtiyot choralari haqida xabardor qilish va drenaj kanallarini tozalash.");
        items.push('Evakuatsiya punktlari hamda favqulodda texnikalarni shay holatga keltirish.');
    } else {
        items.push(`Tanlangan nuqta eng yaqin xavf zonasidan ${metrics.nearestDistanceKm.toFixed(1)} km uzoqlikda — profilaktik kuzatuv rejimini saqlash.`);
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

function updateImpactUI() {
    const metrics = calculateImpactMetrics();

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

// Fetch real-time flood data from Open-Meteo Flood API with offline fallback
async function fetchFloodData(lat, lon, locationName = '') {
    const requestId = ++activeFetchId;
    const currentEl = document.getElementById('currentDischargeVal');
    const maxEl = document.getElementById('maxDischargeVal');
    const coordInfoEl = document.getElementById('selectedCoordInfo');

    appState.lat = lat;
    appState.lon = lon;
    if (locationName) {
        appState.locationName = locationName;
    }
    appState.currentDischarge = null;
    appState.maxDischarge = null;

    if (currentEl) currentEl.textContent = 'Yuklanmoqda...';
    if (maxEl) maxEl.textContent = 'Yuklanmoqda...';
    if (coordInfoEl) {
        coordInfoEl.innerHTML = `<i class="fa-solid fa-location-dot" aria-hidden="true"></i> ${appState.locationName} (${lat.toFixed(4)}, ${lon.toFixed(4)})`;
    }

    // Immediate recalculation based on location proximity & current water level
    updateImpactUI();

    try {
        const url = `https://flood-api.open-meteo.com/v1/flood?latitude=${lat}&longitude=${lon}&daily=river_discharge&forecast_days=7`;
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error('Tarmoq xatosi yoki offlayn rejim');
        }
        const data = await response.json();
        if (requestId !== activeFetchId) return;

        if (data && data.daily && data.daily.river_discharge) {
            const validDischarges = data.daily.river_discharge.filter(v => v !== null && typeof v === 'number');

            if (validDischarges.length > 0) {
                const currentDischarge = validDischarges[0];
                const maxDischarge = Math.max(...validDischarges);

                appState.currentDischarge = currentDischarge;
                appState.maxDischarge = maxDischarge;

                if (currentEl) currentEl.textContent = `${currentDischarge.toLocaleString()} m³/s`;
                if (maxEl) maxEl.textContent = `${maxDischarge.toLocaleString()} m³/s`;
            } else {
                if (currentEl) currentEl.textContent = "Ma'lumot yo'q";
                if (maxEl) maxEl.textContent = "Ma'lumot yo'q";
            }
        } else {
            if (currentEl) currentEl.textContent = "Ma'lumot topilmadi";
            if (maxEl) maxEl.textContent = "Ma'lumot topilmadi";
        }
    } catch (error) {
        if (requestId !== activeFetchId) return;
        console.warn('API fetch warning (offline or network error):', error);
        if (currentEl) currentEl.textContent = 'Offline (Keshdan)';
        if (maxEl) maxEl.textContent = 'Offline (Keshdan)';
    }

    if (requestId === activeFetchId) {
        updateImpactUI();
    }
}

// Set active marker on map
function setLocationMarker(lat, lon, popupText) {
    if (activeMarker) {
        map.removeLayer(activeMarker);
    }
    activeMarker = L.marker([lat, lon]).addTo(map);
    if (popupText) {
        activeMarker.bindPopup(popupText).openPopup();
    }
}

// UI Controls & Region Button Sync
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

    if (regionSelect && regionSelect.value !== regionKey) {
        regionSelect.value = regionKey;
    }

    map.flyTo(region.center, region.zoom, {
        duration: 1.4,
        easeLinearity: 0.25
    });
    setLocationMarker(region.center[0], region.center[1], `<b>${region.name}</b>`);
    fetchFloodData(region.center[0], region.center[1], region.name);
}

if (regionSelect) {
    regionSelect.addEventListener('change', (e) => {
        selectRegion(e.target.value);
    });
}

if (regionButtons.length) {
    syncRegionButtons(regionSelect ? regionSelect.value : 'tashkent');
    regionButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetRegion = btn.getAttribute('data-region');
            if (targetRegion) {
                selectRegion(targetRegion);
            }
        });
    });
}

// Map click event to inspect any location with smooth flyTo & instant recalculation
map.on('click', (e) => {
    const { lat, lng } = e.latlng;
    map.flyTo([lat, lng], Math.max(map.getZoom(), 11), {
        duration: 1.0,
        easeLinearity: 0.25
    });
    const locationName = 'Tanlangan nuqta';
    setLocationMarker(lat, lng, `<b>Tanlangan nuqta</b><br>Lat: ${lat.toFixed(4)}, Lon: ${lng.toFixed(4)}`);
    fetchFloodData(lat, lng, locationName);
});

function updateSliderVisuals(value) {
    if (!waterLevelInput) return;
    const min = parseFloat(waterLevelInput.min || '0.5');
    const max = parseFloat(waterLevelInput.max || '10');
    const num = parseFloat(value);
    const pct = Math.max(0, Math.min(100, ((num - min) / (max - min)) * 100));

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
    appState.waterLevel = parseFloat(waterLevelInput.value) || 3.0;
    updateSliderVisuals(appState.waterLevel);

    waterLevelInput.addEventListener('input', (e) => {
        const level = parseFloat(e.target.value);
        appState.waterLevel = level;
        updateSliderVisuals(level);
        renderFloodZones(level);
        updateImpactUI();
    });
}

if (runAnalysisBtn && waterLevelInput) {
    runAnalysisBtn.addEventListener('click', () => {
        const level = parseFloat(waterLevelInput.value);
        appState.waterLevel = level;
        updateSliderVisuals(level);
        renderFloodZones(level);
        const metrics = updateImpactUI();

        console.log(
            `HydroSense Tahlil bajarildi: Nuqta (${appState.lat.toFixed(4)}, ${appState.lon.toFixed(4)}) | ` +
            `Suv sathi ${level}m | Yuqori xavf: ${metrics.highRisk}, O'rta xavf: ${metrics.medRisk}, ` +
            `Binolar: ${metrics.infra}, Maydon: ${metrics.area}km²`
        );
    });
}

if (toggleMapBtn && appContainer) {
    toggleMapBtn.addEventListener('click', () => {
        const expanded = appContainer.classList.toggle('map-expanded');
        toggleMapBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
        setTimeout(() => {
            map.invalidateSize();
        }, 260);
    });
}

// Initial render of all 4 basins' flood zones & default Tashkent data
renderFloodZones(appState.waterLevel);
const initialRegion = regions.tashkent;
setLocationMarker(initialRegion.center[0], initialRegion.center[1], `<b>${initialRegion.name}</b>`);
fetchFloodData(initialRegion.center[0], initialRegion.center[1], initialRegion.name);
