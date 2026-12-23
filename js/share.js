// Convierte un viaje en enlace y al revés.
import { normalizeTrip } from './model.js';

const MAX_JSON = 2_000_000; // tamaño máximo de un enlace ya descomprimido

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
