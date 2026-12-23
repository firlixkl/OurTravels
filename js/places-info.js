// Fotos, descripción y lugares destacados de Wikipedia, Wikidata y Wikimedia Commons.
// No necesitan clave, pero limitan la frecuencia: las peticiones van de una en una y se guardan.
const KEEP = 30 * 86400000;
const PREFIX = 'info3:';
let queue = Promise.resolve();

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

function api(host, params) {
  const job = queue.then(async () => {
    const url = `https://${host}/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params })}`;
    for (let attempt = 0; ; attempt++) {
      let data = null;
      let res;
      try {
        res = await fetch(url);
        if (res.ok) data = await res.json();
      } catch {
        throw new Error('No hay conexión para cargar las fotos.');
      }
      if (data && !data.error) return data;
      if (attempt === 2) throw new Error('El servicio de fotos está ocupado. Prueba dentro de un momento.');
      await pause(Math.min(Number(res.headers.get('retry-after')) * 1000 || 1500 * (attempt + 1), 8000));
    }
  });
  queue = job.catch(() => {}).then(() => pause(150));
  return job;
}

function readCache(key) {
  try {
    const hit = JSON.parse(localStorage.getItem(PREFIX + key));
    return hit && Date.now() - hit.at < KEEP ? hit.data : null;
  } catch {
    return null;
  }
}

function writeCache(key, data) {
  const value = JSON.stringify({ at: Date.now(), data });
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch {
    // Sin espacio: se vacía esta caché, que siempre se puede volver a descargar.
    try {
      Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k));
      localStorage.setItem(PREFIX + key, value);
    } catch { /* se sigue sin caché */ }
  }
}

const plain = (html) => new DOMParser().parseFromString(html ?? '', 'text/html').body.textContent.trim().replace(/\s+/g, ' ');
const onlyHttps = (u) => (typeof u === 'string' && u.startsWith('https://') ? u : '');

async function photosFrom(params) {
  const data = await api('commons.wikimedia.org', {
    action: 'query', prop: 'imageinfo', iiprop: 'url|mime|size|extmetadata', iiextmetadatafilter: 'Artist|LicenseShortName', iiurlwidth: '500', ...params,
  });
  return (data.query?.pages ?? [])
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .map((p) => p.imageinfo?.[0])
    .filter((i) => i?.mime === 'image/jpeg' && i.width >= 600 && onlyHttps(i.thumburl))
    .slice(0, 12)
    .map((i) => ({
      src: i.thumburl,
      big: i.width > 960 ? i.thumburl.replace('/500px-', '/960px-') : i.thumburl,
      page: onlyHttps(i.descriptionurl),
      author: plain(i.extmetadata?.Artist?.value).slice(0, 80) || 'Autor en Wikimedia',
      license: plain(i.extmetadata?.LicenseShortName?.value).slice(0, 40),
    }));
}

const cleanName = (s) => s.replace(/[^\p{L}\p{N}' ]+/gu, ' ').trim();
const search = (q) => ({ generator: 'search', gsrsearch: q, gsrnamespace: '6', gsrlimit: '20' });
const keyOf = ({ wiki, name, lat, lng }) => wiki || `${cleanName(name).toLowerCase()}@${lat.toFixed(3)},${lng.toFixed(3)}`;

export const cachedInfo = (place) => readCache(keyOf(place));

// { wiki, description, extract, article, photos, nearby }
const loading = new Map();
export function placeInfo(place) {
  const key = keyOf(place);
  if (!loading.has(key)) loading.set(key, loadInfo(place, key).finally(() => loading.delete(key)));
  return loading.get(key);
}

async function loadInfo(place, key) {
  const hit = readCache(key);
  if (hit) return hit;
  const at = `${place.lat.toFixed(5)},${place.lng.toFixed(5)}`;
  const name = cleanName(place.name);
  const info = { wiki: place.wiki || '', description: '', extract: '', article: '', photos: [], nearby: false };

  if (!info.wiki && name) {
    const found = await api('www.wikidata.org', { action: 'query', list: 'search', srsearch: `${name} nearcoord:400m,${at}`, srlimit: '1' });
    info.wiki = found.query?.search?.[0]?.title ?? '';
  }
  if (info.wiki) {
    const data = await api('www.wikidata.org', { action: 'wbgetentities', ids: info.wiki, props: 'descriptions|sitelinks', languages: 'es', sitefilter: 'eswiki' });
    const entity = data.entities?.[info.wiki];
    info.description = entity?.descriptions?.es?.value ?? '';
    const title = entity?.sitelinks?.eswiki?.title;
    if (title) {
      const wiki = await api('es.wikipedia.org', { action: 'query', titles: title, prop: 'extracts|info', exintro: '1', explaintext: '1', exsentences: '3', inprop: 'url' });
      const page = wiki.query?.pages?.[0];
      info.extract = (page?.extract ?? '').trim().slice(0, 700);
      info.article = onlyHttps(page?.fullurl);
    }
    info.photos = await photosFrom(search(`haswbstatement:P180=${info.wiki} filetype:bitmap`));
  }
  if (info.photos.length < 3 && name) {
    const more = await photosFrom(search(`${name} filetype:bitmap nearcoord:300m,${at}`));
    const have = new Set(info.photos.map((p) => p.src));
    info.photos.push(...more.filter((p) => !have.has(p.src)));
  }
  if (!info.photos.length) {
    info.photos = await photosFrom({ generator: 'geosearch', ggscoord: `${place.lat}|${place.lng}`, ggsradius: '80', ggsnamespace: '6', ggslimit: '20' });
    info.nearby = info.photos.length > 0;
  }
  writeCache(key, info);
  return info;
}

// No son sitios que visitar, aunque tengan artículo y coordenadas.
const NOT_A_SIGHT = /\b(ciudad|barrios?|sestier\w*|provincia|municipio|comuna|región|entidad|ente local|distrito|festival|carnaval|universi\w+|universidad|equipo|club|empresa|batalla|atentado)\b/i;

export async function highlights({ lat, lng, km }) {
  const key = `top:${lat.toFixed(2)},${lng.toFixed(2)},${km}`;
  const hit = readCache(key);
  if (hit) return hit;
  const data = await api('es.wikipedia.org', {
    action: 'query', generator: 'search', gsrsearch: `nearcoord:${km * 1000}m,${lat.toFixed(2)},${lng.toFixed(2)}`, gsrsort: 'incoming_links_desc', gsrlimit: '50',
    prop: 'pageimages|coordinates|description|pageprops', ppprop: 'wikibase_item', pithumbsize: '120', pilimit: '50', colimit: '50',
  });
  const list = (data.query?.pages ?? [])
    .sort((a, b) => a.index - b.index)
    .filter((p) => p.coordinates?.[0] && Math.hypot((p.coordinates[0].lat - lat) * 111, (p.coordinates[0].lon - lng) * 111 * Math.cos((lat * Math.PI) / 180)) < km * 1.5 && onlyHttps(p.thumbnail?.source) && !NOT_A_SIGHT.test(`${p.title} ${p.description?.split(/ (en|de) /)[0] ?? ''}`))
    .slice(0, 30)
    .map((p) => ({ name: p.title.replace(/ \([^)]*\)$/, ''), lat: p.coordinates[0].lat, lng: p.coordinates[0].lon, thumb: p.thumbnail.source, wiki: p.pageprops?.wikibase_item ?? '' }));
  writeCache(key, list);
  return list;
}
