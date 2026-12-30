/*
 * talleres.js · las seis láminas. La elegida sube del horizonte y su constelación se despliega detrás del texto.
 * Sin JavaScript, las láminas son enlaces y los seis talleres se leen uno debajo del otro.
 */
(() => {
  'use strict';

  const raiz = document.querySelector('[data-talleres]');
  if (!raiz) return;
  const pista = raiz.querySelector('[data-pista]');
  const laminas = [...pista.querySelectorAll('a')], paneles = laminas.map(a => document.getElementById(a.hash.slice(1))), N = laminas.length;
  const fila = matchMedia('(max-width: 47.99rem)');
  const viva = () => document.documentElement.classList.contains('viva');
  let activo = 0;

  pista.setAttribute('role', 'tablist');
  pista.setAttribute('aria-label', 'Elegí un taller');
  laminas.forEach((a, i) => { a.parentElement.setAttribute('role', 'presentation'); a.setAttribute('role', 'tab'); a.setAttribute('aria-controls', paneles[i].id); a.draggable = false; });
  paneles.forEach((p, i) => { p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', laminas[i].id); });
  raiz.classList.add('talleres--vivo');

  /** La constelación sale de la lámina y crece hasta su lugar, detrás del texto. */
  function desplegar(i) {
    const de = laminas[i].querySelector('.emblema'), a = paneles[i].querySelector('.taller__dibujo'), r = de.getBoundingClientRect(), s = a.getBoundingClientRect();
    if (!s.width || !a.animate) return;
    const x = r.left + r.width / 2 - s.left - s.width / 2, y = r.top + r.height / 2 - s.top - s.height / 2;
    a.animate([{ transform: `translate(${x}px, ${y}px) scale(${parseFloat(getComputedStyle(de).width) / s.width}) rotate(-42deg)` }, { transform: 'none' }], { duration: 1100, easing: 'cubic-bezier(.23, 1, .32, 1)' });
    paneles[i].querySelector('.taller__grilla').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease' });
  }
  const centrar = (i, behavior) => { const l = laminas[i].parentElement; pista.scrollTo({ left: l.offsetLeft + l.offsetWidth / 2 - pista.clientWidth / 2, behavior }); };

  /** Con el teclado el cambio es inmediato; con el mouse o el dedo, la lámina sube. */
  function elegir(i, { teclado = false, direccion = true, mover = true } = {}) {
    i = (i + N) % N;
    const cambia = i !== activo;
    activo = i;
    raiz.classList.toggle('talleres--teclado', teclado);
    raiz.style.setProperty('--elegido', i);
    laminas.forEach((a, j) => { a.setAttribute('aria-selected', j === i); a.tabIndex = j === i ? 0 : -1; });
    paneles.forEach((p, j) => { p.hidden = j !== i; });
    if (fila.matches && mover) centrar(i, teclado || !viva() || !cambia ? 'instant' : 'smooth');
    if (teclado) laminas[i].focus({ preventScroll: true });
    else if (cambia && viva()) desplegar(i);
    if (direccion) history.replaceState(null, '', laminas[i].hash);
  }

  pista.addEventListener('click', e => {
    const a = e.target.closest('a');
    if (!a) return;
    e.preventDefault();
    elegir(laminas.indexOf(a));
  });
  pista.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (d) { e.preventDefault(); elegir(activo + d, { teclado: true }); }
    else if (e.key === 'Home') { e.preventDefault(); elegir(0, { teclado: true }); }
    else if (e.key === 'End') { e.preventDefault(); elegir(N - 1, { teclado: true }); }
    else if (e.key === ' ') { e.preventDefault(); elegir(laminas.indexOf(document.activeElement), { teclado: true }); }
  });

  /* En el teléfono se pasan con el dedo: vale la que queda en el centro */
  let espera = 0;
  pista.addEventListener('scroll', () => {
    if (!fila.matches) return;
    clearTimeout(espera);
    espera = setTimeout(() => {
      const medio = pista.scrollLeft + pista.clientWidth / 2, lejos = laminas.map(a => Math.abs(a.parentElement.offsetLeft + a.parentElement.offsetWidth / 2 - medio)), i = lejos.indexOf(Math.min(...lejos));
      if (i !== activo) elegir(i, { mover: false });
    }, 110);
  }, { passive: true });
  fila.addEventListener('change', () => { pista.scrollLeft = 0; if (fila.matches) centrar(activo, 'instant'); });

  const deDireccion = () => paneles.findIndex(p => p.id === location.hash.slice(1));
  const mostrar = behavior => { if (behavior === 'smooth' && globalThis.Vida) Vida.llevar(raiz); else raiz.scrollIntoView({ block: 'start', behavior }); };   // hay navegadores que no suavizan nada: el viaje es el de mediocielo.js
  addEventListener('hashchange', () => { const i = deDireccion(); if (i >= 0) { elegir(i, { direccion: false }); mostrar('instant'); } });
  document.querySelectorAll('.temas a').forEach(a => a.addEventListener('click', e => {       // los nombres de la entrada llevan a su lámina
    e.preventDefault();
    elegir(laminas.findIndex(p => p.hash === a.hash));
    mostrar(viva() ? 'smooth' : 'instant');
    laminas[activo].focus({ preventScroll: true });
  }));

  const inicial = deDireccion();
  activo = Math.max(inicial, 0);
  elegir(activo, { direccion: false });
  if (inicial >= 0) {                                    // el navegador va solo hasta el taller: que frene arriba de las láminas
    paneles[inicial].style.scrollMarginTop = `${paneles[inicial].getBoundingClientRect().top - raiz.getBoundingClientRect().top}px`;
    mostrar('instant');
    let quieta = true;                                   // y al terminar de cargar se realinea, si nadie se movió
    ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(e => addEventListener(e, () => { quieta = false; }, { once: true, passive: true }));
    addEventListener('load', () => { if (quieta) { mostrar('instant'); if (fila.matches) centrar(activo, 'instant'); } }, { once: true });
  }
})();
