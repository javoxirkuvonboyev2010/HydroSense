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

function renderFloodZones(waterMultiplier = 1.0) {
    floodZonesLayer.clearLayers();

    sampleZones.forEach(zone => {
        const color = zone.risk === 'high' ? '#ef4444' : '#eab308';
        const adjustedRadius = zone.radius * waterMultiplier;

        const circle = L.circle(zone.coords, {
            color: color,
            fillColor: color,
            fillOpacity: 0.35,
            radius: adjustedRadius,
            weight: 2
        });

        circle.bindPopup(`<strong>${zone.name}</strong><br>Xavf darajasi: ${zone.risk.toUpperCase()}<br>Ta'sir radiusi: ${(adjustedRadius/1000).toFixed(1)} km`);
        floodZonesLayer.addLayer(circle);
    });
}

// Initial render
renderFloodZones(1.0);

// Active Marker for Clicked Location
let activeMarker = null;

// Function to fetch real-time flood data from Open-Meteo Flood API
async function fetchFloodData(lat, lon, locationName = '') {
    const currentEl = document.getElementById('currentDischargeVal');
    const maxEl = document.getElementById('maxDischargeVal');
    const coordInfoEl = document.getElementById('selectedCoordInfo');

    currentEl.textContent = 'Yuklanmoqda...';
    maxEl.textContent = 'Yuklanmoqda...';
    if (locationName) {
        coordInfoEl.innerHTML = `<i class="fa-solid fa-location-dot"></i> ${locationName} (${lat.toFixed(4)}, ${lon.toFixed(4)})`;
    }

    try {
        const url = `https://flood-api.open-meteo.com/v1/flood?latitude=${lat}&longitude=${lon}&daily=river_discharge&forecast_days=7`;
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error('Tarmoq xatosi');
        }
        const data = await response.json();

        if (data && data.daily && data.daily.river_discharge) {
            const discharges = data.daily.river_discharge;
            // Filter out null values if any
            const validDischarges = discharges.filter(v => v !== null);

            if (validDischarges.length > 0) {
                const currentDischarge = validDischarges[0];
                const maxDischarge = Math.max(...validDischarges);

                currentEl.textContent = `${currentDischarge.toLocaleString()} m³/s`;
                maxDischargeElText = `${maxDischarge.toLocaleString()} m³/s`;
                maxEl.textContent = maxDischargeElText;
            } else {
                currentEl.textContent = 'Maʼlumot yoʻq';
                maxEl.textContent = 'Maʼlumot yoʻq';
            }
        } else {
            currentEl.textContent = 'Maʼlumot topilmadi';
            maxEl.textContent = 'Maʼlumot topilmadi';
        }
    } catch (error) {
        console.error('API Error:', error);
        currentEl.textContent = 'Xatolik yuz berdi';
        maxEl.textContent = 'Xatolik yuz berdi';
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

// Map click event to inspect any location
map.on('click', (e) => {
    const { lat, lng } = e.latlng;
    const locationName = `Tanlangan nuqta`;
    setLocationMarker(lat, lng, `<b>Tanlangan nuqta</b><Lat: ${lat.toFixed(4)}, Lon: ${lng.toFixed(4)}>`);
    fetchFloodData(lat, lng, locationName);
});

// Initial load for default region (Tashkent)
const initialRegion = regions['tashkent'];
setLocationMarker(initialRegion.center[0], initialRegion.center[1], `<b>${initialRegion.name}</b>`);
fetchFloodData(initialRegion.center[0], initialRegion.center[1], initialRegion.name);

// UI Controls Interactivity
const waterLevelInput = document.getElementById('waterLevel');
const waterLevelVal = document.getElementById('waterLevelVal');
const runAnalysisBtn = document.getElementById('runAnalysisBtn');

waterLevelInput.addEventListener('input', (e) => {
    const val = e.target.value;
    waterLevelVal.textContent = `${val} m`;
});

runAnalysisBtn.addEventListener('click', () => {
    const level = parseFloat(waterLevelInput.value);
    const multiplier = level / 3.0;

    // Simulate metrics update based on water level
    document.getElementById('highRiskVal').textContent = `${Math.round(1240 * multiplier).toLocaleString()} kishi`;
    document.getElementById('medRiskVal').textContent = `${Math.round(3850 * multiplier).toLocaleString()} kishi`;
    document.getElementById('infraVal').textContent = `${Math.round(342 * multiplier)} ta`;
    document.getElementById('areaVal').textContent = `${(14.2 * multiplier).toFixed(1)} km²`;

    renderFloodZones(multiplier);

    console.log(`Tahlil bajarildi: Suv sathi ${level}m`);
});
