// Guardado en el navegador (IndexedDB): viajes y fotos por separado.
import { tripPhotoIds } from './model.js';

let opening;
function open() {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('gestion-viajes', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('trips', { keyPath: 'id' });
      req.result.createObjectStore('photos');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return opening;
}

async function run(stores, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const req = fn(tx);
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('No se ha podido guardar.'));
  });
}

export const listTrips = () => run('trips', 'readonly', (tx) => tx.objectStore('trips').getAll());
export const getTrip = (id) => run('trips', 'readonly', (tx) => tx.objectStore('trips').get(id));
export const getPhoto = (id) => run('photos', 'readonly', (tx) => tx.objectStore('photos').get(id));
export const putPhoto = (id, blob) => run('photos', 'readwrite', (tx) => tx.objectStore('photos').put(blob, id));

export async function saveTrip(trip, photos = new Map()) {
  await run(['trips', 'photos'], 'readwrite', (tx) => {
    tx.objectStore('trips').put(trip);
    for (const [id, blob] of photos) tx.objectStore('photos').put(blob, id);
  });
  navigator.storage?.persist?.().catch(() => {});
}

export const deleteTrip = (id) => run('trips', 'readwrite', (tx) => tx.objectStore('trips').delete(id));

// Borra las fotos que ya no usa ningún viaje. Solo se llama al arrancar,
// para no tocar fotos recién añadidas en un formulario sin guardar.
export async function cleanPhotos() {
  const used = new Set((await listTrips()).flatMap(tripPhotoIds));
  const keys = await run('photos', 'readonly', (tx) => tx.objectStore('photos').getAllKeys());
  const orphans = keys.filter((k) => !used.has(k));
  if (orphans.length) await run('photos', 'readwrite', (tx) => orphans.forEach((k) => tx.objectStore('photos').delete(k)));
}
