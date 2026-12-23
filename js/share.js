// Convierte un viaje en enlace (sin fotos) o en archivo (con fotos) y al revés.
import { normalizeTrip, tripPhotoIds } from './model.js';

const APP = 'gestion-viajes';
const MAX_JSON = 2_000_000; // tamaño máximo de un enlace ya descomprimido
export const MAX_FILE = 100_000_000;

async function pipe(bytes, stream, limit = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error('El enlace contiene demasiados datos.');
    }
    parts.push(value);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

function toBase64Url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

const fromBase64Url = (s) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

export async function tripToHash(trip) {
  const json = new TextEncoder().encode(JSON.stringify(trip));
  return `#v1=${toBase64Url(await pipe(json, new CompressionStream('deflate-raw')))}`;
}

export async function hashToTrip(hash) {
  const m = /^#v1=([A-Za-z0-9_-]+)$/.exec(hash);
  if (!m) throw new Error('El enlace está incompleto. Pide que te lo envíen otra vez.');
  try {
    const bytes = await pipe(fromBase64Url(m[1]), new DecompressionStream('deflate-raw'), MAX_JSON);
    return normalizeTrip(JSON.parse(new TextDecoder().decode(bytes)));
  } catch (e) {
    throw new Error('El enlace está incompleto o dañado. Pide que te lo envíen otra vez.', { cause: e });
  }
}

async function blobToBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}

// getPhoto(id) devuelve un Blob o undefined.
export async function tripToFileText(trip, getPhoto) {
  const photos = {};
  for (const id of tripPhotoIds(trip)) {
    const blob = await getPhoto(id);
    if (blob) photos[id] = { type: blob.type, data: await blobToBase64(blob) };
  }
  return JSON.stringify({ app: APP, version: 1, trip, photos });
}

export function fileTextToTrip(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('Este archivo no es un viaje o está dañado.');
  }
  if (raw?.app !== APP) throw new Error('Este archivo no es un viaje de esta aplicación.');
  if (raw.version !== 1) throw new Error('Este viaje se creó con una versión más nueva. Recarga la aplicación.');
  const trip = normalizeTrip(raw.trip);
  const photos = new Map();
  for (const id of tripPhotoIds(trip)) {
    const p = raw.photos && Object.hasOwn(raw.photos, id) ? raw.photos[id] : null;
    if (!p || !/^image\/(jpeg|png|webp)$/.test(p.type) || typeof p.data !== 'string') continue;
    try {
      photos.set(id, new Blob([Uint8Array.from(atob(p.data), (c) => c.charCodeAt(0))], { type: p.type }));
    } catch {
      // Una foto dañada no impide importar el resto del viaje.
    }
  }
  return { trip, photos };
}

// Extensión .txt a propósito: Chrome no incluye .json entre los tipos que deja compartir.
export function fileName(trip) {
  const base = trip.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `Viaje-${base || 'sin-nombre'}.txt`;
}
