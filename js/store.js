// Guardado de los viajes en el navegador (IndexedDB).

let opening;
function open() {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('gestion-viajes', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('trips', { keyPath: 'id' });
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

export async function saveTrip(trip) {
  await run('trips', 'readwrite', (tx) => tx.objectStore('trips').put(trip));
  navigator.storage?.persist?.().catch(() => {});
}

export const deleteTrip = (id) => run('trips', 'readwrite', (tx) => tx.objectStore('trips').delete(id));
