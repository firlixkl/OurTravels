import * as maplibregl from '../vendor/maplibre/maplibre-gl.mjs';
import { TYPES, dayColor, typeOfPoi } from './model.js';

const STYLE = 'https://tiles.openfreemap.org/styles/liberty';

export function createMap(container, { center, onPlace, onPick, onPoi, onHighlight, onMove }) {
  const map = new maplibregl.Map({ container, style: STYLE, center, zoom: 13, maxPitch: 70, attributionControl: { compact: true } });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  map.addControl(new maplibregl.GeolocateControl({ trackUserLocation: true, positionOptions: { enableHighAccuracy: true } }), 'top-right');

  let markers = [];
  let routes = { type: 'FeatureCollection', features: [] };
  let picking = false;
  let sights = [];

  map.on('style.load', () => {
    if (map.getLayer('poi_r1')) map.setLayerZoomRange('poi_r1', 14, 24);
    if (map.getLayer('poi_r7')) map.setLayerZoomRange('poi_r7', 15, 24);
    map.addSource('routes', { type: 'geojson', data: routes });
    const layout = { 'line-cap': 'round', 'line-join': 'round' };
    map.addLayer({ id: 'routes-halo', type: 'line', source: 'routes', layout, paint: { 'line-color': '#fff', 'line-width': 6, 'line-opacity': 0.8 } });
    map.addLayer({ id: 'routes', type: 'line', source: 'routes', layout, paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-dasharray': [1, 1.8] } });
  });
  // Los iconos del propio mapa (hoteles, bares, museos…) también se pueden tocar.
  const poiAt = (point) => {
    const layers = (map.getStyle()?.layers ?? []).filter((l) => l['source-layer'] === 'poi').map((l) => l.id);
    if (!layers.length) return null;
    const r = 14;
    const near = map.queryRenderedFeatures([[point.x - r, point.y - r], [point.x + r, point.y + r]], { layers })
      .filter((f) => f.geometry.type === 'Point' && (f.properties.name || f.properties['name:latin']))
      .map((f) => {
        const p = map.project(f.geometry.coordinates);
        return { f, d: Math.hypot(p.x - point.x, p.y - point.y) };
      })
      .sort((a, b) => a.d - b.d)[0]?.f;
    if (!near) return null;
    const { properties: q, geometry } = near;
    return { name: q['name:es'] || q.name || q['name:latin'], type: typeOfPoi(q.class), lng: geometry.coordinates[0], lat: geometry.coordinates[1] };
  };
  map.on('click', (e) => {
    if (picking) return onPick({ lat: e.lngLat.lat, lng: e.lngLat.lng });
    const poi = poiAt(e.point);
    if (poi) onPoi(poi);
  });
  map.on('mousemove', (e) => { if (!picking) map.getCanvas().style.cursor = poiAt(e.point) ? 'pointer' : ''; });
  map.on('moveend', () => onMove());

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
    showSights(list) {
      sights.forEach((m) => m.remove());
      sights = list.map((s) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'sight';
        el.title = s.name;
        el.setAttribute('aria-label', `Ver ${s.name}`);
        const img = document.createElement('img');
        img.src = s.thumb;
        img.alt = '';
        el.append(img);
        el.addEventListener('click', (e) => {
          if (picking) return;
          e.stopPropagation();
          onHighlight(s);
        });
        return new maplibregl.Marker({ element: el }).setLngLat([s.lng, s.lat]).addTo(map);
      });
    },
    area() {
      const c = map.getCenter();
      const ne = map.getBounds().getNorthEast();
      return { lat: c.lat, lng: c.lng, km: c.distanceTo(ne) / 1000, zoom: map.getZoom() };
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
    // Centra y ajusta el hueco a la vez: dos animaciones seguidas se interrumpirían.
    center: (p, px) => map.easeTo({ center: [p.lng, p.lat], padding: { top: 0, left: 0, right: 0, bottom: px } }),
    // Alto que tapa el panel por abajo: el mapa se centra en la parte que queda a la vista.
    setCovered(px, animate = true) {
      const padding = { top: 0, left: 0, right: 0, bottom: px };
      if (animate) map.easeTo({ padding, duration: 250 }); else map.setPadding(padding);
    },
    destroy: () => map.remove(),
  };
}
