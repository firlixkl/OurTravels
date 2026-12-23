import * as maplibregl from '../vendor/maplibre/maplibre-gl.mjs';
import { TYPES, dayColor, typeOfPoi } from './model.js';
import { GROUPS, isSquare } from './discover.js';

// Icono redondo para los resultados de «Descubrir».
function badge(icon, color) {
  const size = 68;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  c.beginPath();
  c.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2);
  c.fillStyle = '#fff';
  c.fill();
  c.lineWidth = 6;
  c.strokeStyle = color;
  c.stroke();
  c.font = '32px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#000';
  c.fillText(icon, size / 2, size / 2 + 3);
  return c.getImageData(0, 0, size, size);
}

const nameOf = (q) => q['name:es'] || q.name || q['name:latin'] || '';
const EMPTY = { type: 'FeatureCollection', features: [] };

const STYLE = 'https://tiles.openfreemap.org/styles/liberty';

export function createMap(container, { center, onPlace, onPick, onPoi, onHighlight, onMove, onIdle }) {
  const map = new maplibregl.Map({ container, style: STYLE, center, zoom: 13, maxPitch: 70, attributionControl: { compact: true } });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  map.addControl(new maplibregl.GeolocateControl({ trackUserLocation: true, positionOptions: { enableHighAccuracy: true } }), 'top-right');

  let markers = [];
  let routes = { type: 'FeatureCollection', features: [] };
  let picking = false;
  let sights = [];
  let discovering = false;
  let results = [];
  let resultData = EMPTY;

  const applyDiscover = () => {
    if (!map.getSource('results')) return;
    for (const l of map.getStyle().layers) {
      if (l['source-layer'] === 'poi') map.setLayoutProperty(l.id, 'visibility', discovering ? 'none' : 'visible');
    }
    map.getSource('results').setData(resultData);
  };

  map.on('style.load', () => {
    if (map.getLayer('poi_r1')) map.setLayerZoomRange('poi_r1', 14, 24);
    if (map.getLayer('poi_r7')) map.setLayerZoomRange('poi_r7', 15, 24);
    map.addSource('routes', { type: 'geojson', data: routes });
    const layout = { 'line-cap': 'round', 'line-join': 'round' };
    map.addLayer({ id: 'routes-halo', type: 'line', source: 'routes', layout, paint: { 'line-color': '#fff', 'line-width': 6, 'line-opacity': 0.8 } });
    map.addLayer({ id: 'routes', type: 'line', source: 'routes', layout, paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-dasharray': [1, 1.8] } });
    for (const g of GROUPS) for (const s of g.subs) map.addImage(`r-${s.id}`, badge(s.icon, g.color), { pixelRatio: 2 });
    map.addSource('results', { type: 'geojson', data: EMPTY, cluster: true, clusterRadius: 38, clusterMaxZoom: 16 });
    map.addLayer({ id: 'clusters', type: 'circle', source: 'results', filter: ['has', 'point_count'], paint: { 'circle-color': '#0f4c5c', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3, 'circle-radius': ['step', ['get', 'point_count'], 16, 10, 20, 50, 25] } });
    map.addLayer({ id: 'cluster-count', type: 'symbol', source: 'results', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-allow-overlap': true }, paint: { 'text-color': '#fff' } });
    map.addLayer({ id: 'results', type: 'symbol', source: 'results', filter: ['!', ['has', 'point_count']], layout: { 'icon-image': ['concat', 'r-', ['get', 'sub']], 'icon-allow-overlap': true, 'text-field': ['step', ['zoom'], '', 16, ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-offset': [0, 1.6], 'text-anchor': 'top', 'text-optional': true, 'text-max-width': 8 }, paint: { 'text-color': '#1d2b30', 'text-halo-color': '#fff', 'text-halo-width': 1.5 } });
    applyDiscover();
  });
  // Los iconos del propio mapa (hoteles, bares, museos…) también se pueden tocar.
  const poiAt = (point) => {
    const layers = (map.getStyle()?.layers ?? []).filter((l) => l['source-layer'] === 'poi').map((l) => l.id);
    if (!layers.length) return null;
    const r = 14;
    const near = map.queryRenderedFeatures([[point.x - r, point.y - r], [point.x + r, point.y + r]], { layers })
      .filter((f) => f.geometry.type === 'Point' && nameOf(f.properties))
      .map((f) => {
        const p = map.project(f.geometry.coordinates);
        return { f, d: Math.hypot(p.x - point.x, p.y - point.y) };
      })
      .sort((a, b) => a.d - b.d)[0]?.f;
    if (!near) return null;
    const { properties: q, geometry } = near;
    return { name: nameOf(q), type: typeOfPoi(q.class), lng: geometry.coordinates[0], lat: geometry.coordinates[1] };
  };
  map.on('click', (e) => {
    if (picking) return onPick({ lat: e.lngLat.lat, lng: e.lngLat.lng });
    if (discovering) {
      if (!map.getLayer('results')) return;
      const box = [[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]];
      const hit = map.queryRenderedFeatures(box, { layers: ['results', 'clusters'] })[0];
      if (!hit) return;
      if (hit.properties.cluster) {
        const center = hit.geometry.coordinates;
        map.getSource('results').getClusterExpansionZoom(hit.properties.cluster_id).then((zoom) => map.easeTo({ center, zoom: Math.min(zoom + 0.3, 19) })).catch(console.error);
      } else onPoi(results[hit.properties.i]);
      return;
    }
    const poi = poiAt(e.point);
    if (poi) onPoi(poi);
  });
  map.on('mousemove', (e) => {
    if (picking) return;
    const hot = discovering ? map.getLayer('results') && map.queryRenderedFeatures(e.point, { layers: ['results', 'clusters'] }).length : poiAt(e.point);
    map.getCanvas().style.cursor = hot ? 'pointer' : '';
  });
  map.on('moveend', () => onMove());
  map.on('idle', () => onIdle());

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
          el.style.setProperty('--c', dayColor(day));
          el.setAttribute('aria-label', p.name);
          el.title = p.name;
          const icon = document.createElement('span');
          icon.textContent = TYPES[p.type].icon;
          el.append(icon);
          const n = document.createElement('b');
          n.textContent = day ? i + 1 : '♥';
          el.append(n);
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
    setDiscover(on) {
      discovering = on;
      if (!on) { results = []; resultData = EMPTY; }
      applyDiscover();
    },
    // Lo que hay en las teselas ya cargadas. Por debajo del zoom 14 vienen incompletas.
    nearby() {
      if (map.getZoom() < 14 || !map.getSource('openmaptiles')) return null;
      const read = (sourceLayer, filter) => map.querySourceFeatures('openmaptiles', { sourceLayer, filter });
      const pois = read('poi').filter((f) => f.geometry.type === 'Point')
        .map((f) => ({ name: nameOf(f.properties), subclass: f.properties.subclass, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }));
      const middle = (points) => {
        const b = new maplibregl.LngLatBounds();
        points.forEach((c) => b.extend(c));
        return b.getCenter();
      };
      const squares = read('transportation_name').filter((f) => isSquare(nameOf(f.properties))).map((f) => {
        const c = middle(f.geometry.type === 'LineString' ? f.geometry.coordinates : f.geometry.coordinates.flat());
        return { name: nameOf(f.properties), lat: c.lat, lng: c.lng };
      });
      const beaches = read('landcover', ['==', ['get', 'subclass'], 'beach']).filter((f) => f.geometry.type.endsWith('Polygon')).map((f) => {
        const c = middle(f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.coordinates[0][0]);
        return { lat: c.lat, lng: c.lng };
      });
      return { pois, squares, beaches };
    },
    showResults(list) {
      results = list;
      // Los destacados ya tienen su propia foto en el mapa.
      resultData = { type: 'FeatureCollection', features: list.map((r, i) => ({ r, i })).filter(({ r }) => !r.thumb).map(({ r, i }) => ({ type: 'Feature', properties: { i, sub: r.sub, name: r.name }, geometry: { type: 'Point', coordinates: [r.lng, r.lat] } })) };
      map.getSource('results')?.setData(resultData);
    },
    // ¿Se ve en la parte del mapa que no tapa el panel?
    inView(p) {
      const q = map.project([p.lng, p.lat]);
      const box = map.getContainer();
      return q.x >= 0 && q.y >= 0 && q.x <= box.clientWidth && q.y <= box.clientHeight - map.getPadding().bottom;
    },
    zoomIn: (zoom, center = map.getCenter()) => map.easeTo({ zoom, center }),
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
