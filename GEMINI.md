# HydroSense - Project Guidelines & Architecture

## Project Overview
HydroSense is a web and Android (PWA/Capacitor) application designed for **Flood Impact Analysis**. It provides real-time or simulated flood risk assessment, interactive map visualization using Leaflet.js, demographic/infrastructure impact metrics, and modern dark UI.

## Technology Stack
- **Frontend Core:** Vanilla HTML5, CSS3 (Modern Dark UI), Modern JavaScript (ES6+).
- **Mapping:** Leaflet.js (OpenStreetMap / CartoDB Dark Matter tiles).
- **Styling:** Custom Vanilla CSS with CSS Variables, Flexbox, and CSS Grid. Icons via FontAwesome.
- **Mobile/PWA:** Progressive Web App manifest, service worker ready, Capacitor-compatible structure.

## Coding Conventions & Rules
1. **Language:** UI and documentation in Uzbek / English as appropriate; code comments and variable names in clear English.
2. **Architecture:** Modular JavaScript structure. Keep map logic, UI controls, and data simulation cleanly separated.
3. **UI/UX Design:** Dark mode by default (`#0f172a`, `#1e293b`), high contrast accents (`#38bdf8` cyan, `#ef4444` red for high risk, `#eab308` yellow for medium risk).
4. **Performance:** Lightweight, dependency-free core (except Leaflet and FontAwesome), fast load times, responsive mobile-first design.
