// Panel deslizable del móvil. Tres posiciones: 'min' (mapa completo), 'mid' y 'max' (lista completa).
// En pantallas anchas el panel es una columna fija y nada de esto actúa.
const wide = matchMedia('(min-width:820px)');

export function createSheet({ root, panel, head, body, onChange }) {
  let state = 'mid';
  let drag = null;

  const heights = () => {
    const full = root.clientHeight;
    return { min: head.offsetTop + head.offsetHeight + 10, mid: Math.round(full * 0.58), max: full - 64 };
  };
  const setHeight = (px) => root.style.setProperty('--sheet', `${Math.round(px)}px`);

  function set(next) {
    state = next;
    root.dataset.sheet = next;
    const h = heights();
    setHeight(h[next]);
    // Con la lista completa el mapa casi no se ve: se mantiene encuadrado como en la posición media.
    onChange(wide.matches ? 0 : Math.min(h[next], h.mid));
  }

  function begin(x, y, inBody) {
    drag = { x, y, inBody, active: false, from: panel.offsetHeight, last: y, at: performance.now(), speed: 0 };
  }

  // Devuelve true si el gesto mueve el panel (y no la lista ni los días).
  function move(x, y) {
    if (!drag) return false;
    const dy = y - drag.y;
    if (!drag.active) {
      if (Math.hypot(x - drag.x, dy) < 6) return false;
      const vertical = Math.abs(dy) > Math.abs(x - drag.x);
      if (!vertical || (drag.inBody && (dy < 0 || body.scrollTop > 0))) {
        drag = null;
        return false;
      }
      drag.active = true;
      root.classList.add('dragging');
    }
    const now = performance.now();
    drag.speed = (y - drag.last) / Math.max(now - drag.at, 1);
    drag.last = y;
    drag.at = now;
    const h = heights();
    setHeight(Math.min(Math.max(drag.from - dy, h.min), h.max));
    return true;
  }

  function end() {
    const d = drag;
    drag = null;
    if (!d?.active) return false;
    root.classList.remove('dragging');
    const h = heights();
    const now = panel.offsetHeight;
    const order = ['min', 'mid', 'max'];
    let next = order.reduce((a, b) => (Math.abs(h[b] - now) < Math.abs(h[a] - now) ? b : a));
    // Un gesto rápido pasa a la siguiente posición aunque sea corto.
    if (d.speed > 0.4) next = now > h.mid ? 'mid' : 'min';
    if (d.speed < -0.4) next = now < h.mid ? 'mid' : 'max';
    set(next);
    return true;
  }

  panel.addEventListener('touchstart', (e) => {
    if (wide.matches || e.touches.length !== 1) { drag = null; return; }
    begin(e.touches[0].clientX, e.touches[0].clientY, body.contains(e.target));
  }, { passive: true });
  panel.addEventListener('touchmove', (e) => {
    if (move(e.touches[0].clientX, e.touches[0].clientY) && e.cancelable) e.preventDefault();
  }, { passive: false });
  panel.addEventListener('touchend', end);
  panel.addEventListener('touchcancel', end);

  // Ratón en ventanas estrechas: se arrastra desde la cabecera.
  panel.addEventListener('mousedown', (e) => {
    if (wide.matches || e.button !== 0 || body.contains(e.target)) return;
    begin(e.clientX, e.clientY, false);
    const onMove = (ev) => move(ev.clientX, ev.clientY);
    const onUp = () => {
      removeEventListener('mousemove', onMove);
      // Tras arrastrar no debe contar como pulsación en un botón.
      if (end()) {
        const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
        addEventListener('click', stop, { capture: true, once: true });
        setTimeout(() => removeEventListener('click', stop, { capture: true }), 0);
      }
    };
    addEventListener('mousemove', onMove);
    addEventListener('mouseup', onUp, { once: true });
  });

  const refresh = () => set(state);
  addEventListener('resize', refresh);
  return { set, get state() { return state; }, destroy: () => removeEventListener('resize', refresh) };
}
