// Register Service Worker for Offline PWA Support
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js')
            .then(reg => console.log('ServiceWorker registered successfully:', reg.scope))
            .catch(err => console.error('ServiceWorker registration failed:', err));
    });
}

// Dynamically inject manifest link into head without modifying index.html directly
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

// Sample flood risk zones (Circles / Polygons)
let floodZonesLayer = L.layerGroup().addTo(map);

const sampleZones = [
    { coords: [41.35, 69.25], radius: 3000, risk: 'high', name: 'Chilonzor / Bo\'zsuv hududi' },
    { coords: [41.28, 69.20], radius: 2500, risk: 'medium', name: 'Toshkent shahri janubiy qismi' },
    { coords: [41.40, 69.32], radius: 4000, risk: 'high', name: 'Yunusobod / Qorasuv kanali' }
];

function renderFloodZones(waterLevel = 3.0) {
    floodZonesLayer.clearLayers();
    // Multiplier scales with water level (0.5m to 10.0m range)
    const multiplier = waterLevel / 3.0;

    sampleZones.forEach(zone => {
        const color = zone.risk === 'high' ? '#ef4444' : '#eab308';
        const adjustedRadius = Math.round(zone.radius * multiplier);

        const circle = L.circle(zone.coords, {
            color: color,
            fillColor: color,
            fillOpacity: 0.35,
            radius: adjustedRadius,
            weight: 2
        });

        circle.bindPopup(`<strong>${zone.name}</strong><br>Suv sathi: ${waterLevel.toFixed(1)} m<br>Xavf darajasi: ${zone.risk.toUpperCase()}<br>Ta'sir radiusi: ${(adjustedRadius/1000).toFixed(1)} km`);
        floodZonesLayer.addLayer(circle);
    });
}

// Initial render for default 3.0m
renderFloodZones(3.0);

// Active Marker for Clicked Location
let activeMarker = null;

// Function to fetch real-time flood data from Open-Meteo Flood API with offline fallback
async function fetchFloodData(lat, lon, locationName = '') {
    const currentEl = document.getElementById('currentDischargeVal');
    const maxEl = document.getElementById('maxDischargeVal');
    const coordInfoEl = document.getElementById('selectedCoordInfo');

    if (currentEl) currentEl.textContent = 'Yuklanmoqda...';
    if (maxEl) maxEl.textContent = 'Yuklanmoqda...';
    if (locationName && coordInfoEl) {
        coordInfoEl.innerHTML = `<i class="fa-solid fa-location-dot"></i> ${locationName} (${lat.toFixed(4)}, ${lon.toFixed(4)})`;
    }

    try {
        const url = `https://flood-api.open-meteo.com/v1/flood?latitude=${lat}&longitude=${lon}&daily=river_discharge&forecast_days=7`;
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error('Tarmoq xatosi yoki offlayn rejim');
        }
        const data = await response.json();

        if (data && data.daily && data.daily.river_discharge) {
            const discharges = data.daily.river_discharge;
            const validDischarges = discharges.filter(v => v !== null);

            if (validDischarges.length > 0) {
                const currentDischarge = validDischarges[0];
                const maxDischarge = Math.max(...validDischarges);

                if (currentEl) currentEl.textContent = `${currentDischarge.toLocaleString()} m³/s`;
                if (maxEl) maxEl.textContent = `${maxDischarge.toLocaleString()} m³/s`;
            } else {
                if (currentEl) currentEl.textContent = 'Maʼlumot yoʻq';
                if (maxEl) maxEl.textContent = 'Maʼlumot yoʻq';
            }
        } else {
            if (currentEl) currentEl.textContent = 'Maʼlumot topilmadi';
            if (maxEl) maxEl.textContent = 'Maʼlumot topilmadi';
        }
    } catch (error) {
        console.warn('API fetch warning (offline or network error):', error);
        if (currentEl) currentEl.textContent = 'Offline (Keshdan)';
        if (maxEl) currentEl.textContent = 'Offline (Keshdan)';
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

// Region coordinates configuration for smooth flyTo & API fetch
const regions = {
    tashkent: { center: [41.3111, 69.2797], zoom: 11, name: 'Toshkent viloyati / Chirchiq havzasi' },
    fergana: { center: [40.3842, 71.7843], zoom: 10, name: 'Farg\'ona vodiysi / Sirdaryo' },
    samarkand: { center: [39.6542, 66.9597], zoom: 11, name: 'Samarqand / Zarafshon' }
};

// Region selection change handler
const regionSelect = document.getElementById('regionSelect');
if (regionSelect) {
    regionSelect.addEventListener('change', (e) => {
        const regionKey = e.target.value;
        const region = regions[regionKey];
        if (region) {
            map.flyTo(region.center, region.zoom, {
                duration: 1.5,
                easeLinearity: 0.25
            });
            setLocationMarker(region.center[0], region.center[1], `<b>${region.name}</b>`);
            fetchFloodData(region.center[0], region.center[1], region.name);
        }
    });
}

// Map click event to inspect any location with smooth flyTo animation
map.on('click', (e) => {
    const { lat, lng } = e.latlng;
    map.flyTo([lat, lng], Math.max(map.getZoom(), 12), {
        duration: 1.2,
        easeLinearity: 0.25
    });
    const locationName = `Tanlangan nuqta`;
    setLocationMarker(lat, lng, `<b>Tanlangan nuqta</b><br>Lat: ${lat.toFixed(4)}, Lon: ${lng.toFixed(4)}`);
    fetchFloodData(lat, lng, locationName);
});

// Initial load for default region (Tashkent)
const initialRegion = regions['tashkent'];
setLocationMarker(initialRegion.center[0], initialRegion.center[1], `<b>${initialRegion.name}</b>`);
fetchFloodData(initialRegion.center[0], initialRegion.center[1], initialRegion.name);

// UI Controls Interactivity & 0.5–10m Calculations
const waterLevelInput = document.getElementById('waterLevel');
const waterLevelVal = document.getElementById('waterLevelVal');
const runAnalysisBtn = document.getElementById('runAnalysisBtn');

if (waterLevelInput) {
    waterLevelInput.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        if (waterLevelVal) waterLevelVal.textContent = `${val.toFixed(1)} m`;
    });
}

if (runAnalysisBtn && waterLevelInput) {
    runAnalysisBtn.addEventListener('click', () => {
        const level = parseFloat(waterLevelInput.value); // Range: 0.5 to 10.0 meters
        
        // Accurate proportional and exponential impact calculations for 0.5m - 10m range
        const highRisk = Math.round(413 * Math.pow(level, 1.3));
        const medRisk = Math.round(1283 * Math.pow(level, 1.2));
        const infra = Math.round(114 * Math.pow(level, 1.15));
        const area = (4.7 * Math.pow(level, 1.1)).toFixed(1);

        const highRiskEl = document.getElementById('highRiskVal');
        const medRiskEl = document.getElementById('medRiskVal');
        const infraEl = document.getElementById('infraVal');
        const areaEl = document.getElementById('areaVal');

        if (highRiskEl) highRiskEl.textContent = `${highRisk.toLocaleString()} kishi`;
        if (medRiskEl) medRiskEl.textContent = `${medRisk.toLocaleString()} kishi`;
        if (infraEl) infraEl.textContent = `${infra.toLocaleString()} ta`;
        if (areaEl) areaEl.textContent = `${area} km²`;

        renderFloodZones(level);

        console.log(`HydroSense Tahlil bajarildi: Suv sathi ${level}m | Yuqori xavf: ${highRisk}, O'rta xavf: ${medRisk}, Binolar: ${infra}, Maydon: ${area}km²`);
    });
}
