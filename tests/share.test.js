import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTrip, parseCoords, directionsUrl, dayCount, safeUrl, googleMapsUrl, typeOfPoi } from '../js/model.js';
import { tripToHash, hashToTrip } from '../js/share.js';
import { GROUPS, airbnbUrl, bookingUrl, findPlaces, isSquare, samePlace } from '../js/discover.js';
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

test('limpia datos peligrosos y fotos de versiones anteriores', () => {
  const t = normalizeTrip({ name: 5, places: [{ lat: 1, lng: 2, url: 'javascript:alert(1)', type: '__proto__', wiki: 'Q1|Q2', photos: ['ok'] }, { lat: 'x' }] });
  assert.equal(t.places.length, 1);
  assert.equal(t.places[0].url, '');
  assert.equal(t.places[0].type, 'see');
  assert.equal(t.places[0].wiki, '');
  assert.equal('photos' in t.places[0], false);
  assert.equal(safeUrl('https://a.com/x'), 'https://a.com/x');
});

test('fechas, coordenadas, indicaciones y enlaces', () => {
  assert.equal(dayCount(demo), 3);
  assert.equal(normalizeTrip({ ...demoTrip, end: '2027-03-12' }).places.at(-3).day, null);
  assert.deepEqual(parseCoords('45.43, 12.33'), { lat: 45.43, lng: 12.33 });
  assert.deepEqual(parseCoords('https://www.google.com/maps/place/X/@45.1,12.1,17z/data=!3d45.2!4d12.2'), { lat: 45.2, lng: 12.2 });
  assert.equal(parseCoords('Rialto'), null);
  assert.match(directionsUrl(demo.places.slice(0, 3)), /origin=45\.4411%2C12\.321/);
  assert.match(googleMapsUrl({ name: 'Bar & Co' }, 'Venecia'), /query=Bar\+%26\+Co%2C\+Venecia/);
  assert.equal(typeOfPoi('lodging'), 'stay');
});

test('descubrir: filtra, quita duplicados y reconoce plazas', () => {
  const at = { lat: 45.4, lng: 12.3 };
  const raw = { pois: [{ ...at, name: 'Hotel A', subclass: 'hotel' }, { ...at, name: 'Hotel A', subclass: 'hotel' }, { ...at, name: 'B', subclass: 'hostel' }, { ...at, name: '', subclass: 'hotel' }], squares: [{ ...at, name: 'Campo X' }, { lat: 45.401, lng: 12.3, name: 'Campo X' }], beaches: [] };
  const sleep = GROUPS.find((g) => g.id === 'sleep');
  assert.deepEqual(findPlaces(sleep, new Set(), raw).map((p) => p.name), ['Hotel A', 'B']);
  assert.deepEqual(findPlaces(sleep, new Set(['hostel']), raw).map((p) => p.name), ['B']);
  assert.deepEqual(findPlaces(GROUPS[0], new Set(['square']), raw).map((p) => p.name), ['Campo X']);
  for (const n of ['Campo San Polo', 'Piazza San Marco', 'Plaza Mayor', 'Alexanderplatz', 'Trafalgar Square']) assert.ok(isSquare(n), n);
  for (const n of ['Calle del Campo', 'Rue de Rivoli', 'Placer', 'Campo']) assert.ok(!isSquare(n), n);
  assert.ok(samePlace({ ...at, name: 'Hotel a' }, { ...at, name: 'Hotel A' }));
});

test('enlaces de alojamiento con fechas solo si el viaje es futuro', () => {
  assert.match(bookingUrl(demo, 'Hotel A', '2027-01-01'), /ss=Hotel\+A%2C\+Venecia%2C\+Italia&checkin=2027-03-12&checkout=2027-03-14/);
  assert.match(airbnbUrl(demo, '2027-01-01'), /\/s\/Venecia--Italia\/homes\?checkin=2027-03-12/);
  assert.doesNotMatch(airbnbUrl(demo, '2028-01-01'), /checkin/);
});
