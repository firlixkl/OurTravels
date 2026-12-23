// Filtros de «Descubrir». Los sitios salen de las propias teselas del mapa (OpenStreetMap vía
// OpenFreeMap), así que no hace falta otro servidor ni una clave.
const sub = (id, label, icon, ...kinds) => ({ id, label, icon, kinds: new Set(kinds) });

export const GROUPS = [
  { id: 'see', label: 'Qué ver', icon: '🏛️', color: '#c8553d', type: 'see', subs: [
    { ...sub('top', 'Destacados', '⭐'), wiki: true },
    { ...sub('square', 'Plazas', '⛲'), square: true },
    sub('viewpoint', 'Miradores', '🔭', 'viewpoint'),
    sub('museum', 'Museos', '🖼️', 'museum', 'gallery', 'arts_centre'),
    sub('church', 'Iglesias y templos', '⛪', 'christian', 'jewish', 'muslim', 'buddhist', 'hindu', 'place_of_worship', 'shinto', 'taoist', 'sikh'),
    sub('monument', 'Monumentos', '🗿', 'monument', 'castle', 'attraction', 'artwork', 'ruins', 'memorial', 'archaeological_site', 'fort'),
    sub('park', 'Parques', '🌳', 'park', 'garden', 'nature_reserve'),
    { ...sub('beach', 'Playas', '🏖️'), beach: true },
  ] },
  { id: 'sleep', label: 'Dormir', icon: '🛏️', color: '#7b4fa3', type: 'stay', subs: [
    sub('hotel', 'Hoteles', '🏨', 'hotel', 'motel'),
    sub('hostel', 'Hostales', '🎒', 'hostel', 'dormitory'),
    sub('guest', 'Pensiones y B&B', '🛏️', 'guest_house', 'bed_and_breakfast'),
    sub('flat', 'Apartamentos', '🏠', 'apartment', 'chalet', 'alpine_hut'),
    sub('camp', 'Campings', '⛺', 'camp_site', 'caravan_site'),
  ] },
  { id: 'eat', label: 'Comer', icon: '🍝', color: '#b87503', type: 'eat', subs: [
    sub('restaurant', 'Restaurantes', '🍝', 'restaurant'),
    sub('fast', 'Comida rápida', '🍕', 'fast_food', 'food_court'),
    sub('bar', 'Bares y copas', '🍷', 'bar', 'pub', 'biergarten', 'nightclub'),
  ] },
  { id: 'cafe', label: 'Cafés', icon: '☕', color: '#8a5a34', type: 'eat', subs: [
    sub('coffee', 'Cafeterías', '☕', 'cafe', 'coffee', 'tea'),
    sub('ice', 'Heladerías', '🍦', 'ice_cream'),
    sub('bakery', 'Panaderías y dulces', '🥐', 'bakery', 'confectionery', 'pastry', 'chocolate'),
  ] },
  { id: 'shop', label: 'Tiendas', icon: '🛍️', color: '#0f7c8a', type: 'shop', subs: [
    sub('super', 'Supermercados', '🛒', 'supermarket', 'convenience', 'greengrocer', 'deli', 'general', 'butcher', 'seafood'),
    sub('clothes', 'Ropa y calzado', '👗', 'clothes', 'shoes', 'bag', 'boutique', 'fashion', 'leather', 'fashion_accessories'),
    sub('gift', 'Recuerdos y artesanía', '🎁', 'gift', 'antiques', 'art', 'craft', 'jewelry', 'fabric', 'pottery', 'glass', 'interior_decoration'),
    sub('books', 'Librerías', '📚', 'books', 'stationery', 'newsagent'),
    sub('market', 'Mercados y galerías', '🏬', 'marketplace', 'mall', 'department_store'),
    sub('pharmacy', 'Farmacias', '💊', 'pharmacy', 'chemist'),
  ] },
];

const SQUARE = /^(plaza|plazuela|plaça|piazza|piazzale|piazzetta|campo|campiello|largo|praça|praca|place|platz|plateia|square|náměstí|plac)\b.|(platz|plein|torg|torget|tér|square|trg)$/iu;
export const isSquare = (name) => SQUARE.test(name) && !/\bparking\b/i.test(name);

export function subOf(groupId, subclass) {
  return GROUPS.find((g) => g.id === groupId)?.subs.find((s) => s.kinds.has(subclass)) ?? null;
}

export function distance(a, b) {
  const kx = 111320 * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  return Math.hypot((a.lat - b.lat) * 110540, (a.lng - b.lng) * kx);
}

export const showDistance = (m) => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toLocaleString('es', { maximumFractionDigits: 1 })} km`);

export const samePlace = (a, b) =>
  (a.wiki && a.wiki === b.wiki) || (a.name.toLowerCase() === b.name.toLowerCase() && distance(a, b) < 80);

// raw: { pois: [{name, subclass, lat, lng}], squares: [...], beaches: [...] }; sights: destacados de Wikipedia.
export function findPlaces(group, active, raw, sights = []) {
  const on = (s) => !active.size || active.has(s.id);
  const found = [];
  const byName = new Map();
  const add = (s, p, near = 80) => {
    const key = p.name.toLowerCase();
    const same = byName.get(key) ?? [];
    if (same.some((q) => distance(q, p) < near)) return;
    const item = { name: p.name, lat: p.lat, lng: p.lng, wiki: p.wiki ?? '', thumb: p.thumb ?? '', type: group.type, sub: s.id, label: s.label, icon: s.icon };
    byName.set(key, [...same, item]);
    found.push(item);
  };
  for (const s of group.subs.filter(on)) {
    if (s.wiki) sights.forEach((p) => add(s, p));
    else if (s.square) raw.squares.forEach((p) => add(s, p, 400));
    else if (s.beach) raw.beaches.forEach((p) => add(s, { ...p, name: 'Playa' }, 400));
    else raw.pois.forEach((p) => {
      if (!s.kinds.has(p.subclass)) return;
      // Sin nombre no se puede elegir ni buscar; un mirador sí sirve igualmente.
      if (p.name) add(s, p);
      else if (s.id === 'viewpoint') add(s, { ...p, name: 'Mirador' });
    });
  }
  return found;
}

function stayDates(trip, today = new Date().toISOString().slice(0, 10)) {
  return trip.start && trip.end > trip.start && trip.start >= today ? { checkin: trip.start, checkout: trip.end } : {};
}

export function bookingUrl(trip, name = '', today) {
  return `https://www.booking.com/searchresults.es.html?${new URLSearchParams({ ss: [name, trip.city].filter(Boolean).join(', '), ...stayDates(trip, today), group_adults: '2', no_rooms: '1' })}`;
}

export function airbnbUrl(trip, today) {
  // Airbnb separa ciudad y país con «--» en la dirección.
  const where = encodeURIComponent((trip.city || trip.name).split(',').map((x) => x.trim().replace(/\s+/g, '-')).filter(Boolean).join('--'));
  return `https://www.airbnb.es/s/${where}/homes?${new URLSearchParams({ ...stayDates(trip, today), adults: '2' })}`;
}
