import { TYPES, dayColor, dayCount, dayDate, directionsUrl, googleMapsUrl, newId, normalizeTrip, parseCoords, wazeUrl } from './model.js';
import { hashToTrip, tripToHash } from './share.js';
import * as store from './store.js';
import { cachedInfo, highlights, placeInfo } from './places-info.js';
import { searchPlaces } from './search.js';
import { demoTrip } from './demo.js';
import { createSheet } from './sheet.js';

const root = document.getElementById('app');
const toastEl = document.getElementById('toast');

// ---------- utilidades ----------

// Crea elementos con texto seguro: nunca se inserta HTML procedente de un viaje.
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') Object.entries(v).forEach(([p, x]) => el.style.setProperty(p, x));
    else if (k in el && k !== 'list' && k !== 'form') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
}

let toastTimer;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('on'), 4500);
}

const fail = (e) => {
  console.error(e);
  toast(e?.name === 'QuotaExceededError' ? 'No queda espacio en el dispositivo para guardar.' : e?.message || 'Algo ha fallado.');
};
const safely = (fn) => async (...args) => {
  try {
    return await fn(...args);
  } catch (e) {
    fail(e);
  }
};

const fmt = (d, opts) => new Intl.DateTimeFormat('es', { timeZone: 'UTC', ...opts }).format(d);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function dateRange(trip) {
  if (!trip.start) return 'Sin fechas';
  const o = { day: 'numeric', month: 'short', year: 'numeric' };
  return trip.start === trip.end ? fmt(dayDate(trip, 1), o) : `${fmt(dayDate(trip, 1), { day: 'numeric', month: 'short' })} – ${fmt(new Date(trip.end), o)}`;
}

function openDialog(title, build) {
  const dlg = h('dialog', { class: 'dialog', 'aria-label': title });
  const close = () => dlg.close();
  dlg.append(h('header', {}, h('h2', {}, title), h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Cerrar', onclick: close }, '✕')), build(close, dlg));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}

function choose(title, message, options) {
  return new Promise((resolve) => {
    let result = null;
    openDialog(title, (close) =>
      h('div', { class: 'dialog-body' }, message.map((m) => h('p', {}, m)),
        h('div', { class: 'stack' }, options.map(([value, label, cls]) =>
          h('button', { type: 'button', class: `btn ${cls ?? ''}`, onclick: () => { result = value; close(); } }, label)))),
    ).addEventListener('close', () => resolve(result));
  });
}

const field = (label, control, hint) => h('label', { class: 'field' }, h('span', {}, label), control, hint && h('small', {}, hint));

// ---------- información y fotos de internet ----------

const credit = (p) => `Foto: ${p.author}${p.license ? ` · ${p.license}` : ''}`;
const out = (href, label, cls = 'btn small') => h('a', { class: cls, target: '_blank', rel: 'noopener noreferrer', href }, label);
const mapLinks = (p) => [out(googleMapsUrl(p, view.trip.city), 'Fotos y reseñas en Google'), out(wazeUrl(p), 'Waze')];

function showPhotos(photos, start) {
  let i = start;
  openDialog('Fotos', () => {
    const img = h('img', { class: 'photo-full', alt: '' });
    const foot = h('p', { class: 'muted' });
    const count = h('span', {});
    const go = (delta) => {
      i = (i + delta + photos.length) % photos.length;
      const p = photos[i];
      img.src = p.big;
      count.textContent = `${i + 1} de ${photos.length}`;
      foot.replaceChildren(credit(p), ' · ', out(p.page, 'Wikimedia Commons ↗', ''));
    };
    go(0);
    return h('div', { class: 'dialog-body' }, img,
      h('div', { class: 'row between' }, h('button', { type: 'button', class: 'btn small', 'aria-label': 'Anterior', onclick: () => go(-1) }, '←'), count, h('button', { type: 'button', class: 'btn small', 'aria-label': 'Siguiente', onclick: () => go(1) }, '→')), foot);
  });
}

// Se rellena solo cuando llegan los datos.
function infoBlock(place) {
  const box = h('div', { class: 'info', 'aria-live': 'polite' });
  const fill = (info) => box.replaceChildren(...[
    info.photos.length
      ? h('div', { class: 'strip' }, info.photos.map((p, i) => h('button', { type: 'button', class: 'photo', 'aria-label': `Ver foto ${i + 1}`, onclick: () => showPhotos(info.photos, i) }, h('img', { src: p.src, alt: '', loading: 'lazy' }))))
      : h('p', { class: 'muted' }, 'No hay fotos libres de este sitio. Puedes verlas en Google.'),
    info.nearby && h('p', { class: 'muted' }, 'Fotos hechas cerca; puede que no sean de este sitio.'),
    (info.extract || info.description) && h('p', { class: 'extract' }, info.extract || info.description),
    info.article && out(info.article, 'Leer más en Wikipedia ↗', 'link'),
  ].filter(Boolean));
  const load = () => {
    box.replaceChildren(h('p', { class: 'muted' }, 'Buscando fotos…'));
    placeInfo(place).then(fill, (e) => box.replaceChildren(h('p', { class: 'muted' }, e.message), h('button', { type: 'button', class: 'btn small', onclick: load }, 'Reintentar')));
  };
  const ready = cachedInfo(place);
  if (ready) fill(ready); else load();
  return box;
}

// Ficha de un punto de interés que todavía no está en el viaje.
function openSight(s) {
  openDialog(s.name, (close) => h('div', { class: 'dialog-body' }, infoBlock(s),
    h('button', { type: 'button', class: 'btn primary', onclick: () => { close(); addPlace({ ...s, wiki: s.wiki || cachedInfo(s)?.wiki }); } }, '＋ Añadir al viaje'),
    h('div', { class: 'row' }, ...mapLinks(s), out(directionsUrl([s]), 'Cómo llegar'))));
}

// ---------- recibir viajes ----------

async function receiveTrip(trip) {
  const mine = await store.getTrip(trip.id);
  const when = (t) => new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' }).format(t);
  const about = [`${dateRange(trip)} · ${plural(trip.places.length, 'sitio', 'sitios')}`];
  let answer;
  if (mine) {
    about.push(`Tu versión es del ${when(mine.updated)} y la recibida, del ${when(trip.updated)}.`);
    if (mine.updated > trip.updated) about.push('Ojo: la tuya es más reciente. Si la sustituyes, perderás esos cambios.');
    answer = await choose(`Ya tienes «${mine.name}»`, about, [['replace', 'Sustituir por la recibida', mine.updated > trip.updated ? '' : 'primary'], ['copy', 'Guardar como copia'], [null, 'Cancelar', 'quiet']]);
  } else {
    answer = await choose(`Has recibido «${trip.name}»`, about, [['replace', 'Guardar viaje', 'primary'], [null, 'Cancelar', 'quiet']]);
  }
  if (!answer) return false;
  const saved = answer === 'copy' ? { ...trip, id: newId(), name: `${trip.name} (copia)`.slice(0, 80) } : trip;
  await store.saveTrip(saved);
  goTo(saved.id);
  return true;
}

// ---------- compartir ----------

const openShare = safely(async (trip) => {
  const url = `${location.origin}${location.pathname}${await tripToHash(trip)}`;

  const shareLink = safely(async () => {
    if (navigator.share) {
      try {
        return await navigator.share({ title: trip.name, text: `Nuestro viaje: ${trip.name}`, url });
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    await copyLink();
  });
  const copyLink = safely(async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      throw new Error('El navegador no ha dejado copiar el enlace.');
    }
    toast('Enlace copiado. Pégalo en WhatsApp.');
  });
  openDialog('Compartir viaje', () => h('div', { class: 'dialog-body' },
    h('p', {}, 'La otra persona toca el enlace y se le abre el viaje.'),
    url.length > 15000 && h('p', { class: 'warn' }, 'Este viaje tiene mucho texto y el enlace es muy largo. Si no se abre, acorta las notas.'),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn primary', onclick: shareLink }, 'Enviar enlace'), h('button', { type: 'button', class: 'btn', onclick: copyLink }, 'Copiar')),
    h('p', { class: 'muted' }, 'Quien tenga el enlace podrá ver el viaje.')));
});

// ---------- inicio ----------

async function renderHome() {
  const trips = (await store.listTrips()).sort((a, b) => b.updated - a.updated);
  root.className = 'home';
  root.replaceChildren(
    h('header', { class: 'hero' }, h('h1', {}, 'Nuestros viajes'), h('p', {}, 'El plan y el mapa, en un solo sitio.'),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn sun', onclick: () => editTrip() }, '＋ Nuevo viaje'))),
    h('main', { class: 'trip-grid' },
      trips.map((t) => {
        const photo = t.places.map((p) => cachedInfo(p)?.photos[0]).find(Boolean);
        const cover = h('div', { class: 'cover' }, photo && h('img', { src: photo.src, alt: '', title: credit(photo) }));
        return h('a', { class: 'trip-card', href: `#viaje=${t.id}` }, cover,
          h('div', {}, h('h2', {}, t.name), h('p', {}, dateRange(t)), h('p', { class: 'muted' }, `${plural(dayCount(t), 'día', 'días')} · ${plural(t.places.length, 'sitio', 'sitios')}`)));
      }),
      !trips.some((t) => t.id === demoTrip.id) && h('button', { type: 'button', class: 'trip-card demo', onclick: safely(async () => {
        const t = normalizeTrip(demoTrip);
        await store.saveTrip(t);
        goTo(t.id);
      }) }, h('div', {}, h('h2', {}, 'Probar con Venecia'), h('p', { class: 'muted' }, 'Un viaje de ejemplo de tres días para curiosear y cambiar.')))),
  );
}

function editTrip(trip) {
  openDialog(trip ? 'Datos del viaje' : 'Nuevo viaje', (close) => {
    const name = h('input', { required: true, maxLength: 80, value: trip?.name ?? '', placeholder: 'Escapada a Venecia' });
    const city = h('input', { required: !trip, maxLength: 120, value: trip?.city ?? '', placeholder: 'Venecia, Italia' });
    const start = h('input', { type: 'date', value: trip?.start ?? '' });
    const end = h('input', { type: 'date', value: trip?.end ?? '' });
    start.addEventListener('change', () => { end.min = start.value; if (!end.value || end.value < start.value) end.value = start.value; });
    const submit = h('button', { class: 'btn primary' }, trip ? 'Guardar' : 'Crear viaje');
    return h('form', { class: 'dialog-body', onsubmit: safely(async (e) => {
      e.preventDefault();
      submit.disabled = true;
      try {
        let center = trip?.center;
        const place = city.value.trim();
        if (place && place !== trip?.city) {
          const [hit] = await searchPlaces(place);
          if (!hit) throw new Error('No encuentro ese destino. Prueba con ciudad y país.');
          center = [hit.lng, hit.lat];
        }
        const next = normalizeTrip({ ...(trip ?? {}), name: name.value, city: place, start: start.value, end: end.value, center, updated: Date.now() });
        await store.saveTrip(next);
        close();
        if (trip) renderTrip(next.id); else goTo(next.id);
      } finally {
        submit.disabled = false;
      }
    }) },
      field('Nombre', name), field('Destino', city), h('div', { class: 'cols' }, field('Ida', start), field('Vuelta', end)),
      trip && h('p', { class: 'muted' }, 'Si acortas el viaje, los sitios de los días que desaparecen pasan a «Sin día» y se pierden las notas de esos días.'),
      submit,
      trip && h('button', { type: 'button', class: 'btn danger', onclick: safely(async () => {
        if (await choose(`¿Borrar «${trip.name}»?`, ['Se borrará de este dispositivo y no se podrá deshacer. Si quieres conservarlo, guarda antes su enlace desde Compartir.'], [['yes', 'Borrar viaje', 'danger'], [null, 'Cancelar', 'quiet']])) {
          await store.deleteTrip(trip.id);
          close();
          goTo();
        }
      }) }, 'Borrar viaje'));
  });
}

// ---------- viaje ----------

let view = null; // { trip, map, day, selected }

async function renderTrip(id) {
  const trip = await store.getTrip(id);
  if (!trip) {
    toast('Ese viaje no está en este dispositivo.');
    return goTo();
  }
  const day = view?.trip.id === id && (typeof view.day !== 'number' || view.day <= dayCount(trip)) ? view.day : 'all';
  closeView();
  const mapEl = h('div', { class: 'map', 'aria-label': 'Mapa del viaje' });
  const banner = h('div', { class: 'pick-banner', hidden: true });
  const tiltBtn = h('button', { type: 'button', class: 'map-btn', onclick: () => { tiltBtn.textContent = view.map?.tilt() ? '2D' : '3D'; } }, '3D');
  const sightsBtn = h('button', { type: 'button', class: 'map-btn sights-btn', 'aria-pressed': String(sightsOn), title: 'Mostrar u ocultar los lugares destacados', onclick: () => {
    sightsOn = !sightsOn;
    sightsBtn.setAttribute('aria-pressed', String(sightsOn));
    view.area = null;
    updateSights(view);
  } }, '★ Destacados');
  const panel = h('section', { class: 'panel' });
  const body = h('div', { class: 'panel-body' });
  const days = h('nav', { class: 'days', 'aria-label': 'Días' });
  const grip = h('button', { type: 'button', class: 'grip', 'aria-label': 'Ampliar o reducir el mapa', onclick: () => view.sheet.set(view.sheet.state === 'min' ? 'mid' : 'min') }, h('i'));
  const addBtn = h('button', { type: 'button', class: 'btn primary add', onclick: () => openAdd() }, '＋ Añadir sitio');
  const head = h('div', { class: 'sheet-head' }, grip,
    h('header', { class: 'trip-head' }, h('a', { class: 'icon-btn', href: '#', 'aria-label': 'Volver a mis viajes' }, '←'),
      h('button', { type: 'button', class: 'trip-title', onclick: () => editTrip(view.trip) }, h('strong', {}, trip.name), h('span', {}, `${dateRange(trip)} · Editar`)),
      h('button', { type: 'button', class: 'btn', onclick: () => openShare(view.trip) }, 'Compartir')),
    days);
  panel.append(head, body, addBtn);
  root.className = 'trip';
  root.replaceChildren(h('div', { class: 'map-wrap' }, mapEl, banner, tiltBtn, sightsBtn), panel);
  view = { trip, map: null, day, selected: null, days, body, banner, pick: null };
  view.sheet = createSheet({ root, panel, head, body, onChange: (px) => { if (view) { view.covered = px; view.map?.setCovered(px); } } });
  draw();
  view.sheet.set('mid');
  const current = view;
  try {
    const { createMap } = await import('./map.js');
    if (view !== current) return;
    view.map = createMap(mapEl, {
      center: trip.center,
      onPlace: (pid) => {
        select(pid, false);
        if (view.sheet.state !== 'min') return;
        // Con el mapa completo, se abre el panel para ver la ficha del sitio.
        view.sheet.set('mid');
        view.map.center(view.trip.places.find((p) => p.id === pid), view.covered);
      },
      onPoi: openSight,
      onHighlight: openSight,
      onMove: () => updateSights(current),
      onPick: (coords) => { const cb = view.pick; stopPick(); cb?.(coords); },
    });
    view.map.setCovered(view.covered, false);
    draw();
    updateSights(current);
    view.map.fit(visible().flatMap((g) => g.places), trip.center);
  } catch (e) {
    console.error(e);
    mapEl.append(h('p', { class: 'map-error' }, 'No se puede mostrar el mapa en este dispositivo o sin conexión. El plan sigue disponible.'));
  }
}

// Lugares destacados de la zona visible. Solo se piden otra vez si el mapa cambia bastante.
let sightsOn = true;
let sightsTimer;
// No se repiten los que ya están en el viaje.
function paintSights(v) {
  const taken = new Set(v.trip.places.map((p) => p.wiki).filter(Boolean));
  v.map?.showSights(sightsOn ? (v.sights ?? []).filter((s) => !taken.has(s.wiki)) : []);
}
function updateSights(v) {
  clearTimeout(sightsTimer);
  sightsTimer = setTimeout(async () => {
    if (view !== v || !v.map) return;
    const area = v.map.area();
    if (!sightsOn || area.zoom < 10.5) {
      v.area = null;
      v.sights = [];
      return paintSights(v);
    }
    const km = [0.5, 1, 2, 4, 8].find((r) => r >= area.km) ?? 8;
    const old = v.area;
    const moved = old ? Math.hypot((area.lat - old.lat) * 111, (area.lng - old.lng) * 111 * Math.cos((area.lat * Math.PI) / 180)) : Infinity;
    if (old && old.km === km && moved < km * 0.4) return;
    v.area = { ...area, km };
    try {
      const list = await highlights({ ...area, km });
      if (view !== v || !sightsOn) return;
      v.sights = list;
      paintSights(v);
    } catch (e) {
      console.error(e); // El mapa y el plan siguen funcionando sin destacados.
      v.area = null;
    }
  }, 500);
}

function closeView() {
  view?.sheet?.destroy();
  view?.map?.destroy();
  view = null;
  delete root.dataset.sheet;
}

// Los sitios de un día se ordenan por su posición en la lista.
const placesOf = (day) => view.trip.places.filter((p) => p.day === day);
function visible() {
  if (view.day !== 'all') return [{ day: view.day, places: placesOf(view.day) }];
  const all = Array.from({ length: dayCount(view.trip) }, (_, i) => ({ day: i + 1, places: placesOf(i + 1) }));
  return [...all, { day: null, places: placesOf(null) }];
}

async function commit(change) {
  const next = structuredClone(view.trip);
  change(next);
  next.updated = Date.now();
  const clean = normalizeTrip(next);
  await store.saveTrip(clean);
  view.trip = clean;
  draw();
  paintSights(view);
}

const dayName = (day, opts = { weekday: 'short', day: 'numeric' }) => {
  if (!day) return 'Sin día';
  const d = dayDate(view.trip, day);
  return d ? `Día ${day} · ${fmt(d, opts)}` : `Día ${day}`;
};

function setDay(day) {
  view.day = day;
  view.selected = null;
  draw();
  view.body.scrollTop = 0;
  view.map?.fit(visible().flatMap((g) => g.places), view.trip.center);
}

function select(pid, fly = true) {
  view.selected = view.selected === pid && fly ? null : pid;
  draw();
  const p = view.trip.places.find((x) => x.id === view.selected);
  if (p && fly) view.map?.focus(p);
  if (p) view.body.querySelector('.place.on')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function draw() {
  const { trip, day } = view;
  const chip = (value, label, color) => h('button', { type: 'button', class: `chip${day === value ? ' on' : ''}`, 'aria-pressed': String(day === value), style: color ? { '--c': color } : null, onclick: () => setDay(value) }, label);
  view.days.replaceChildren(chip('all', 'Todo'), ...Array.from({ length: dayCount(trip) }, (_, i) => chip(i + 1, dayName(i + 1), dayColor(i + 1))), chip(null, 'Sin día'));

  const groups = visible();
  view.body.replaceChildren(...groups.filter((g) => day !== 'all' || g.places.length || g.day).map((g) => {
    const info = g.day ? trip.days[g.day - 1] : null;
    return h('section', { class: 'day', style: { '--c': g.day ? dayColor(g.day) : '#6b6f76' } },
      h('div', { class: 'day-head' }, h('h3', {}, dayName(g.day, { weekday: 'long', day: 'numeric', month: 'long' })),
        g.day && h('button', { type: 'button', class: 'link', onclick: () => editDay(g.day) }, info.notes ? 'Editar notas' : 'Añadir notas')),
      info?.notes && h('p', { class: 'day-notes' }, info.notes),
      g.places.length ? h('ol', {}, g.places.map((p, i) => placeCard(p, i, g))) : h('p', { class: 'muted' }, 'Todavía no hay sitios aquí.'),
      g.day && g.places.length > 1 && h('a', { class: 'link', target: '_blank', rel: 'noopener noreferrer', href: directionsUrl(g.places) }, 'Ruta a pie en Google Maps ↗'));
  }));
  view.map?.show(groups, view.selected);
}

function placeCard(p, i, group) {
  const on = p.id === view.selected;
  const move = (delta) => safely(() => commit((t) => {
    const a = t.places.findIndex((x) => x.id === p.id);
    const b = t.places.findIndex((x) => x.id === group.places[i + delta].id);
    [t.places[a], t.places[b]] = [t.places[b], t.places[a]];
  }));
  return h('li', { class: `place${on ? ' on' : ''}${p.done ? ' done' : ''}` },
    h('button', { type: 'button', class: 'place-main', 'aria-expanded': String(on), onclick: () => select(p.id) },
      h('span', { class: 'num' }, group.day ? String(i + 1) : '·'),
      h('span', { class: 'place-text' }, h('strong', {}, p.name), h('small', {}, [p.time, `${TYPES[p.type].icon} ${TYPES[p.type].label}`].filter(Boolean).join(' · ')))),
    on && h('div', { class: 'place-more' },
      p.notes && h('p', {}, p.notes),
      infoBlock(p),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn small', onclick: safely(() => commit((t) => { const x = t.places.find((q) => q.id === p.id); x.done = !x.done; })) }, p.done ? 'Marcar pendiente' : '✓ Visitado'),
        h('button', { type: 'button', class: 'btn small', onclick: () => editPlace(p) }, 'Editar'),
        h('a', { class: 'btn small', target: '_blank', rel: 'noopener noreferrer', href: directionsUrl([p]) }, 'Cómo llegar'),
        ...mapLinks(p),
        p.url && h('a', { class: 'btn small', target: '_blank', rel: 'noopener noreferrer', href: p.url }, 'Web'),
        i > 0 && h('button', { type: 'button', class: 'btn small', 'aria-label': 'Subir', onclick: move(-1) }, '↑'),
        i < group.places.length - 1 && h('button', { type: 'button', class: 'btn small', 'aria-label': 'Bajar', onclick: move(1) }, '↓'))));
}

function editDay(day) {
  const info = view.trip.days[day - 1];
  openDialog(dayName(day), (close) => {
    const notes = h('textarea', { rows: 4, maxLength: 4000, value: info.notes });
    return h('form', { class: 'dialog-body', onsubmit: safely(async (e) => {
      e.preventDefault();
      await commit((t) => { t.days[day - 1] = { notes: notes.value }; });
      close();
    }) }, field('Notas', notes), h('button', { class: 'btn primary' }, 'Guardar'));
  });
}

function startPick(message, cb) {
  if (!view.map) return toast('El mapa no está disponible.');
  view.pick = cb;
  view.map.setPicking(true);
  view.beforePick = view.sheet.state;
  view.sheet.set('min');
  view.banner.hidden = false;
  view.banner.replaceChildren(message, h('button', { type: 'button', class: 'btn small', onclick: stopPick }, 'Cancelar'));
}

function stopPick() {
  view.pick = null;
  view.map?.setPicking(false);
  view.sheet.set(view.beforePick ?? 'mid');
  view.banner.hidden = true;
}

// Abre el formulario con los datos de un resultado, un icono del mapa o un punto marcado.
const addPlace = (found) => editPlace({ id: newId(), type: found.type ?? 'see', time: '', notes: '', url: '', done: false, wiki: found.wiki ?? '', day: typeof view.day === 'number' ? view.day : view.day === 'all' ? 1 : null, name: found.name ?? '', lat: found.lat, lng: found.lng }, true);

function openAdd() {
  const add = addPlace;
  openDialog('Añadir sitio', (close) => {
    const q = h('input', { type: 'search', required: true, maxLength: 1000, placeholder: 'Ca’ d’Oro, un hotel, una calle…', enterKeyHint: 'search' });
    const results = h('div', { class: 'results', 'aria-live': 'polite' });
    const btn = h('button', { class: 'btn primary' }, 'Buscar');
    return h('div', { class: 'dialog-body' },
      h('form', { class: 'search', onsubmit: safely(async (e) => {
        e.preventDefault();
        const coords = parseCoords(q.value);
        if (coords) { close(); return add(coords); }
        btn.disabled = true;
        results.replaceChildren(h('p', { class: 'muted' }, 'Buscando…'));
        try {
          const found = await searchPlaces(q.value.trim(), view.map?.viewbox());
          results.replaceChildren(...(found.length
            ? found.map((r) => h('button', { type: 'button', class: 'result', onclick: () => { close(); add(r); } }, h('strong', {}, r.name), h('small', {}, r.detail)))
            : [h('p', {}, 'Sin resultados. Prueba con otro nombre o márcalo en el mapa.')]));
        } catch (err) {
          results.replaceChildren();
          throw err;
        } finally {
          btn.disabled = false;
        }
      }) }, q, btn),
      h('small', { class: 'muted' }, 'También puedes pegar coordenadas o un enlace largo de Google Maps. Búsqueda: © OpenStreetMap.'),
      results,
      h('button', { type: 'button', class: 'btn', onclick: () => { close(); startPick('Toca el punto en el mapa', add); } }, 'Marcar en el mapa'));
  });
}

function editPlace(place, isNew = false) {
  const draft = structuredClone(place);
  openDialog(isNew ? 'Nuevo sitio' : 'Editar sitio', (close) => {
    const name = h('input', { required: true, maxLength: 120, value: draft.name });
    const type = h('select', {}, Object.entries(TYPES).map(([k, t]) => h('option', { value: k, selected: k === draft.type }, `${t.icon} ${t.label}`)));
    const day = h('select', {}, h('option', { value: '' }, 'Sin día'), Array.from({ length: dayCount(view.trip) }, (_, i) => h('option', { value: String(i + 1), selected: draft.day === i + 1 }, dayName(i + 1))));
    const time = h('input', { type: 'time', value: draft.time });
    const notes = h('textarea', { rows: 3, maxLength: 4000, value: draft.notes });
    const url = h('input', { type: 'url', maxLength: 1000, value: draft.url, placeholder: 'https://…' });
    const read = () => Object.assign(draft, { name: name.value, type: type.value, day: day.value ? Number(day.value) : null, time: time.value, notes: notes.value, url: url.value });
    return h('form', { class: 'dialog-body', onsubmit: safely(async (e) => {
      e.preventDefault();
      read();
      await commit((t) => {
        const i = t.places.findIndex((x) => x.id === draft.id);
        if (i >= 0) t.places[i] = draft; else t.places.push(draft);
      });
      close();
      if (view.day !== 'all' && view.day !== draft.day) setDay(draft.day);
      view.selected = null;
      select(draft.id);
    }) },
      field('Nombre', name), h('div', { class: 'cols' }, field('Tipo', type), field('Hora', time)), field('Día', day), field('Notas', notes), field('Enlace', url, 'Reserva, entradas, web…'),
      h('button', { type: 'button', class: 'btn', onclick: () => { read(); close(); startPick('Toca la nueva ubicación', (c) => editPlace({ ...draft, ...c }, isNew)); } }, 'Cambiar ubicación en el mapa'),
      h('button', { class: 'btn primary' }, 'Guardar'),
      !isNew && h('button', { type: 'button', class: 'btn danger', onclick: safely(async () => {
        if (await choose(`¿Quitar «${place.name}»?`, ['Se quitará del viaje, con sus notas.'], [['yes', 'Quitar sitio', 'danger'], [null, 'Cancelar', 'quiet']])) {
          view.selected = null;
          await commit((t) => { t.places = t.places.filter((x) => x.id !== place.id); });
          close();
        }
      }) }, 'Quitar sitio'));
  });
}

// ---------- navegación ----------

function goTo(id) {
  const hash = id ? `#viaje=${id}` : '';
  if (location.hash === hash) return route();
  location.hash = hash;
}

const route = safely(async () => {
  document.querySelectorAll('dialog').forEach((d) => d.close());
  const { hash } = location;
  if (hash.startsWith('#v1=')) {
    // Se quita el viaje de la barra de direcciones antes de preguntar.
    history.replaceState(null, '', location.pathname);
    closeView();
    await renderHome();
    return receiveTrip(await hashToTrip(hash));
  }
  const m = /^#viaje=([A-Za-z0-9_-]+)$/.exec(hash);
  if (m) return renderTrip(m[1]);
  closeView();
  await renderHome();
});

window.addEventListener('hashchange', route);

(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
  await route();
})();
