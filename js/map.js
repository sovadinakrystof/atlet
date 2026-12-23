// Mapa (Leaflet + tmavé dlaždice CARTO) a vykreslení trasy.
export const mapAvailable = () => typeof window.L !== 'undefined';

export function createMap(el, { interactive = true, center = [50.0755, 14.4378], zoom = 15 } = {}) {
  if (!mapAvailable()) { el.innerHTML = '<div class="empty b-s">Mapu se nepodařilo načíst (jsi offline?).</div>'; return null; }
  const map = L.map(el, {
    zoomControl: false, attributionControl: true, dragging: interactive, touchZoom: interactive,
    scrollWheelZoom: interactive, doubleClickZoom: interactive, boxZoom: false, keyboard: false,
  }).setView(center, zoom);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, className: 'dark-tiles',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  return map;
}

/** Rozdělí trasu na úseky přerušené pauzou. `isBreak(p)` určuje začátek nového úseku. */
export function segments(route, isBreak) {
  const parts = []; let cur = [];
  route.forEach((p, i) => { if (i > 0 && isBreak(p) && cur.length) { parts.push(cur); cur = []; } cur.push([p[0], p[1]]); });
  if (cur.length) parts.push(cur);
  return parts;
}

export const routeStyle = { color: '#C8F135', weight: 5, opacity: 1, lineCap: 'round', lineJoin: 'round', className: 'route-line' };

/** Uložená trasa: bod [lat, lon] nebo [lat, lon, 1] = začátek úseku po pauze. */
export function drawSavedRoute(map, route) {
  if (!map || !route || route.length < 2) return null;
  const parts = segments(route, p => p[2] === 1);
  const line = L.polyline(parts, routeStyle).addTo(map);
  L.marker(parts[0][0], { icon: L.divIcon({ className: '', html: '<div class="start-dot"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }) }).addTo(map);
  const lastSeg = parts[parts.length - 1];
  L.marker(lastSeg[lastSeg.length - 1], { icon: L.divIcon({ className: '', html: '<div class="start-dot" style="border-color:#FF4D5E"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }) }).addTo(map);
  map.fitBounds(line.getBounds(), { padding: [24, 24] });
  return line;
}
