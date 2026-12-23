// Búsqueda de sitios con Nominatim (OpenStreetMap). Su política permite como máximo
// una petición por segundo y prohíbe autocompletar: solo se busca al pulsar «Buscar».
const cache = new Map();
let last = 0;

export async function searchPlaces(query, viewbox) {
  const params = new URLSearchParams({ q: query, format: 'jsonv2', limit: '6', 'accept-language': 'es' });
  if (viewbox) params.set('viewbox', viewbox);
  const key = params.toString();
  if (cache.has(key)) return cache.get(key);
  const wait = last + 1100 - Date.now();
  last = Math.max(Date.now(), last + 1100);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  let res;
  try {
    res = await fetch(`https://nominatim.openstreetmap.org/search?${key}`);
  } catch {
    throw new Error('No hay conexión con el buscador.');
  }
  if (!res.ok) throw new Error('El buscador no responde. Prueba dentro de un rato.');
  const found = (await res.json()).map((r) => ({
    name: r.name || r.display_name.split(',')[0],
    detail: r.display_name,
    lat: Number(r.lat),
    lng: Number(r.lon),
  }));
  cache.set(key, found);
  return found;
}
