import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTrip, parseCoords, directionsUrl, dayCount, safeUrl } from '../js/model.js';
import { tripToHash, hashToTrip, tripToFileText, fileTextToTrip, fileName } from '../js/share.js';
import { demoTrip } from '../js/demo.js';

const demo = normalizeTrip(demoTrip);

test('el enlace conserva el viaje entero', async () => {
  const hash = await tripToHash(demo);
  assert.deepEqual(await hashToTrip(hash), demo);
  assert.ok(hash.length < 4000, `enlace de ${hash.length} caracteres`);
});

test('un enlace cortado da un error claro', async () => {
  const hash = await tripToHash(demo);
  await assert.rejects(hashToTrip(hash.slice(0, -40)), /incompleto/);
  await assert.rejects(hashToTrip('#v1='), /incompleto/);
});

test('el archivo conserva viaje y fotos', async () => {
  const trip = structuredClone(demo);
  trip.places[0].photos = ['foto1'];
  trip.days[1].photos = ['foto2', 'perdida'];
  const bytes = { foto1: new Uint8Array([1, 2, 255]), foto2: new Uint8Array(20000).fill(7) };
  const out = await tripToFileText(trip, async (id) => bytes[id] && new Blob([bytes[id]], { type: 'image/jpeg' }));
  const back = fileTextToTrip(out);
  assert.deepEqual(back.trip, trip);
  assert.deepEqual([...back.photos.keys()], ['foto1', 'foto2']);
  assert.deepEqual(new Uint8Array(await back.photos.get('foto1').arrayBuffer()), bytes.foto1);
});

test('rechaza archivos ajenos y limpia datos peligrosos', () => {
  assert.throws(() => fileTextToTrip('hola'), /no es un viaje/);
  assert.throws(() => fileTextToTrip('{"a":1}'), /no es un viaje/);
  const t = normalizeTrip({ name: 5, places: [{ lat: 1, lng: 2, url: 'javascript:alert(1)', type: '__proto__', photos: ['../x', 'ok'] }, { lat: 'x' }] });
  assert.equal(t.places.length, 1);
  assert.equal(t.places[0].url, '');
  assert.equal(t.places[0].type, 'see');
  assert.deepEqual(t.places[0].photos, ['ok']);
  assert.equal(safeUrl('https://a.com/x'), 'https://a.com/x');
});

test('fechas, coordenadas, indicaciones y nombre de archivo', () => {
  assert.equal(dayCount(demo), 3);
  assert.equal(normalizeTrip({ ...demoTrip, end: '2027-03-12' }).places.at(-3).day, null);
  assert.deepEqual(parseCoords('45.43, 12.33'), { lat: 45.43, lng: 12.33 });
  assert.deepEqual(parseCoords('https://www.google.com/maps/place/X/@45.1,12.1,17z/data=!3d45.2!4d12.2'), { lat: 45.2, lng: 12.2 });
  assert.equal(parseCoords('Rialto'), null);
  assert.match(directionsUrl(demo.places.slice(0, 3)), /origin=45\.4411%2C12\.321/);
  assert.equal(fileName({ name: 'Cádiz & Ñ' }), 'Viaje-Cadiz-N.txt');
});
