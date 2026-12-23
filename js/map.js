import * as maplibregl from '../vendor/maplibre/maplibre-gl.mjs';
import { TYPES, dayColor } from './model.js';

const STYLE = 'https://tiles.openfreemap.org/styles/liberty';

export function createMap(container, { center, onPlace, onPick }) {
  const map = new maplibregl.Map({ container, style: STYLE, center, zoom: 13, maxPitch: 70, attributionControl: { compact: true } });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  map.addControl(new maplibregl.GeolocateControl({ trackUserLocation: true, positionOptions: { enableHighAccuracy: true } }), 'top-right');

  let markers = [];
  let routes = { type: 'FeatureCollection', features: [] };
  let picking = false;

  map.on('style.load', () => {
    map.addSource('routes', { type: 'geojson', data: routes });
    const layout = { 'line-cap': 'round', 'line-join': 'round' };
    map.addLayer({ id: 'routes-halo', type: 'line', source: 'routes', layout, paint: { 'line-color': '#fff', 'line-width': 6, 'line-opacity': 0.8 } });
    map.addLayer({ id: 'routes', type: 'line', source: 'routes', layout, paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-dasharray': [1, 1.8] } });
  });
  map.on('click', (e) => picking && onPick({ lat: e.lngLat.lat, lng: e.lngLat.lng }));

  return {
    // groups: [{ day, places }] con los sitios visibles, ya en orden.
    show(groups, selectedId) {
      markers.forEach((m) => m.remove());
      markers = [];
      for (const { day, places } of groups) {
        places.forEach((p, i) => {
          const el = document.createElement('button');
          el.type = 'button';
          el.className = `pin${p.id === selectedId ? ' pin-on' : ''}${p.done ? ' pin-done' : ''}`;
          el.style.setProperty('--c', day ? dayColor(day) : '#6b6f76');
          el.setAttribute('aria-label', p.name);
          el.title = p.name;
          const icon = document.createElement('span');
          icon.textContent = TYPES[p.type].icon;
          el.append(icon);
          if (day) {
            const n = document.createElement('b');
            n.textContent = i + 1;
            el.append(n);
          }
          el.addEventListener('click', (e) => {
            if (picking) return;
            e.stopPropagation();
            onPlace(p.id);
          });
          markers.push(new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([p.lng, p.lat]).addTo(map));
        });
      }
      routes = {
        type: 'FeatureCollection',
        features: groups
          .filter((g) => g.day && g.places.length > 1)
          .map((g) => ({
            type: 'Feature',
            properties: { color: dayColor(g.day) },
            geometry: { type: 'LineString', coordinates: g.places.map((p) => [p.lng, p.lat]) },
          })),
      };
      map.getSource('routes')?.setData(routes);
    },
    fit(places, fallback) {
      if (!places.length) return map.flyTo({ center: fallback, zoom: 13 });
      const b = new maplibregl.LngLatBounds();
      places.forEach((p) => b.extend([p.lng, p.lat]));
      map.fitBounds(b, { padding: { top: 70, bottom: 40, left: 50, right: 60 }, maxZoom: 16, duration: 700 });
    },
    focus: (p) => map.flyTo({ center: [p.lng, p.lat], zoom: Math.max(map.getZoom(), 16) }),
    tilt() {
      const up = map.getPitch() < 20;
      map.easeTo({ pitch: up ? 60 : 0, bearing: up ? -20 : 0, zoom: up ? Math.max(map.getZoom(), 15.5) : map.getZoom() });
      return up;
    },
    setPicking(on) {
      picking = on;
      map.getCanvas().style.cursor = on ? 'crosshair' : '';
    },
    viewbox() {
      const b = map.getBounds();
      return [b.getWest(), b.getNorth(), b.getEast(), b.getSouth()].join(',');
    },
    resize: () => map.resize(),
    destroy: () => map.remove(),
  };
}
