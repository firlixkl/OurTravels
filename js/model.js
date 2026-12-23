// Modelo de un viaje. Todo lo que entra de fuera (enlace o archivo) pasa por normalizeTrip.

export const TYPES = {
  stay: { label: 'Alojamiento', icon: '🛏️', color: '#7b4fa3' },
  see: { label: 'Visita', icon: '🏛️', color: '#c8553d' },
  eat: { label: 'Comer y beber', icon: '🍝', color: '#b87503' },
  do: { label: 'Actividad', icon: '🎟️', color: '#2f7f62' },
  shop: { label: 'Compras', icon: '🛍️', color: '#0f7c8a' },
  move: { label: 'Transporte', icon: '🚆', color: '#3d6c8f' },
};

export const DAY_COLORS = ['#c8553d', '#2f7f62', '#3d6c8f', '#b87503', '#7b4fa3', '#0f7c8a', '#a83e6c'];
export const FAV_COLOR = '#c2355b';
export const dayColor = (day) => (day ? DAY_COLORS[(day - 1) % DAY_COLORS.length] : FAV_COLOR);

const MAX_DAYS = 60;
const MAX_PLACES = 500;
const ID = /^[A-Za-z0-9_-]{1,40}$/;

export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('');
}

const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const id = (v) => (typeof v === 'string' && ID.test(v) ? v : newId());
const time = (v) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');
const wikiId = (v) => (typeof v === 'string' && /^Q\d{1,12}$/.test(v) ? v : '');

function date(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return '';
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v) ? v : '';
}

export function safeUrl(v) {
  try {
    const u = new URL(String(v).trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href.slice(0, 1000) : '';
  } catch {
    return '';
  }
}

export function validCoords(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 85 && Math.abs(lng) <= 180;
}

export function dayCount(trip) {
  if (!trip.start || !trip.end) return 1;
  const days = Math.round((Date.parse(trip.end) - Date.parse(trip.start)) / 86400000) + 1;
  return Math.min(Math.max(days, 1), MAX_DAYS);
}

export function dayDate(trip, day) {
  if (!trip.start) return null;
  return new Date(Date.parse(trip.start) + (day - 1) * 86400000);
}

export function normalizeTrip(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('El viaje no tiene un formato válido.');
  const trip = {
    id: id(raw.id),
    name: text(raw.name, 80).trim() || 'Viaje sin nombre',
    city: text(raw.city, 120),
    start: date(raw.start),
    end: date(raw.end),
    center: [12.3358, 45.4371],
    updated: Number.isFinite(raw.updated) ? raw.updated : Date.now(),
    places: [],
    days: [],
  };
  if (trip.start && (!trip.end || trip.end < trip.start)) trip.end = trip.start;
  if (!trip.start) trip.end = '';
  if (Array.isArray(raw.center) && validCoords(raw.center[1], raw.center[0])) trip.center = [raw.center[0], raw.center[1]];

  const total = dayCount(trip);
  const seen = new Set();
  for (const p of Array.isArray(raw.places) ? raw.places.slice(0, MAX_PLACES) : []) {
    if (!p || typeof p !== 'object' || !validCoords(p.lat, p.lng)) continue;
    let pid = id(p.id);
    if (seen.has(pid)) pid = newId();
    seen.add(pid);
    trip.places.push({
      id: pid,
      name: text(p.name, 120).trim() || 'Sitio sin nombre',
      type: Object.hasOwn(TYPES, p.type) ? p.type : 'see',
      lat: Math.round(p.lat * 1e5) / 1e5,
      lng: Math.round(p.lng * 1e5) / 1e5,
      day: Number.isInteger(p.day) && p.day >= 1 && p.day <= total ? p.day : null,
      time: time(p.time),
      notes: text(p.notes, 4000),
      url: safeUrl(p.url),
      done: p.done === true,
      wiki: wikiId(p.wiki),
    });
  }
  const days = Array.isArray(raw.days) ? raw.days : [];
  for (let i = 0; i < total; i++) trip.days.push({ notes: text(days[i]?.notes, 4000) });
  return trip;
}

// Acepta "45.43, 12.33" o un enlace largo de Google Maps.
export function parseCoords(input) {
  const s = String(input).trim();
  const m =
    s.match(/^(-?\d{1,2}\.\d+)\s*[,; ]\s*(-?\d{1,3}\.\d+)$/) ||
    (/^https?:\/\//.test(s) &&
      (s.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || s.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || s.match(/[?&](?:q|query)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)/)));
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return validCoords(lat, lng) ? { lat, lng } : null;
}

export function directionsUrl(places) {
  if (!places.length) return '';
  const pt = (p) => `${p.lat},${p.lng}`;
  const q = new URLSearchParams({ api: '1', destination: pt(places.at(-1)), travelmode: 'walking' });
  if (places.length > 1) q.set('origin', pt(places[0]));
  const mid = places.slice(1, -1).slice(0, 9);
  if (mid.length) q.set('waypoints', mid.map(pt).join('|'));
  return `https://www.google.com/maps/dir/?${q}`;
}

export function googleMapsUrl(place, city = '') {
  return `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: [place.name, city].filter(Boolean).join(', ') })}`;
}

export const wazeUrl = (p) => `https://waze.com/ul?${new URLSearchParams({ ll: `${p.lat},${p.lng}`, navigate: 'yes' })}`;

// Clase de punto de interés del mapa (OpenMapTiles) -> tipo de sitio.
export function typeOfPoi(cls) {
  if (['lodging', 'campsite'].includes(cls)) return 'stay';
  if (['restaurant', 'cafe', 'bar', 'beer', 'fast_food', 'ice_cream', 'bakery'].includes(cls)) return 'eat';
  if (['shop', 'grocery', 'clothing_store', 'alcohol_shop', 'pharmacy', 'books'].includes(cls)) return 'shop';
  if (['railway', 'rail', 'bus', 'ferry_terminal', 'airport', 'harbor', 'parking', 'car', 'fuel', 'bicycle_rental', 'aerialway', 'entrance'].includes(cls)) return 'move';
  if (['museum', 'attraction', 'castle', 'place_of_worship', 'art_gallery', 'monument', 'park', 'garden', 'information', 'town_hall', 'zoo'].includes(cls)) return 'see';
  return 'do';
}
