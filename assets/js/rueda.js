/*
 * rueda.js · pone en hora la rueda zodiacal de la portada.
 *
 * El dibujo está en el HTML. Acá solo se calcula el cielo de este momento sobre Buenos Aires y se
 * pasa a CSS: --giro es el Ascendente (queda a la izquierda, como en cualquier carta) y --l la
 * longitud de cada astro. Las líneas del centro son los aspectos reales de este instante, y el rombo
 * de afuera marca el Medio Cielo.
 */
(global => {
  'use strict';

  const C = global.Cielo;
  const BUENOS_AIRES = [-34.6037, -58.3816];
  const RAD = Math.PI / 180;

  /* Aspecto: ángulo exacto y orbe en grados */
  const ASPECTOS = [[60, 4], [90, 6], [120, 6], [180, 7]];

  const punto = (r, l) => { const t = (180 + l) * RAD; return `${(r * Math.cos(t)).toFixed(1)} ${(-r * Math.sin(t)).toFixed(1)}`; };
  const distancia = (a, b) => { const d = C.vuelta(a - b); return d > 180 ? 360 - d : d; };

  /** Separa los símbolos que caerían encimados, sin cambiarles el orden; la marca del grado exacto no se mueve. */
  function separar(astros, minimo) {
    const orden = astros.map(a => ({ ...a, v: a.l })).sort((a, b) => a.l - b.l), n = orden.length;
    for (let vuelta = 0, movio = true; movio && vuelta < 200; vuelta++) {
      movio = false;
      for (let i = 0; i < n; i++) {
        const a = orden[i], b = orden[(i + 1) % n], falta = minimo - (b.v + (i === n - 1 ? 360 : 0) - a.v);
        if (falta > 0.01) { a.v -= falta / 2; b.v += falta / 2; movio = true; }
      }
    }
    return orden;
  }
  function poner(rueda, ms) {
    const c = C.cielo(ms, ...BUENOS_AIRES);
    const astros = separar(C.CUERPOS.map(k => ({ k, l: c.cuerpos[k] })), 6.4);
    let marcas = '', lineas = '';
    for (const a of astros) {
      const el = rueda.querySelector(`[data-astro="${a.k}"]`);
      if (!el) continue;
      el.style.setProperty('--l', `${a.v.toFixed(2)}deg`);
      el.classList.toggle('rueda__astro--bajo', C.vuelta(a.l - c.asc) < 180);        // está debajo del horizonte
      const s = C.enSigno(a.l);
      el.querySelector('text').textContent = `${el.dataset.nombre || (el.dataset.nombre = el.querySelector('text').textContent)}, ${s.grado}° ${s.nombre}`;
      marcas += `M${punto(408, a.l)}L${punto(415, a.l)}M${punto(449, a.l)}L${punto(456, a.l)}`;
    }
    for (let i = 0; i < C.CUERPOS.length; i++) for (let j = i + 1; j < C.CUERPOS.length; j++) {
      const a = c.cuerpos[C.CUERPOS[i]], b = c.cuerpos[C.CUERPOS[j]], d = distancia(a, b);
      if (ASPECTOS.some(([g, orbe]) => Math.abs(d - g) <= orbe)) lineas += `M${punto(408, a)}L${punto(408, b)}`;
    }
    rueda.querySelector('[data-marcas]').setAttribute('d', marcas);
    rueda.querySelector('[data-aspectos]').setAttribute('d', lineas);
    rueda.querySelector('[data-medio-cielo]').setAttribute('d', `M${punto(580, c.mc)}L${punto(563, c.mc + 1.2)}L${punto(546, c.mc)}L${punto(563, c.mc - 1.2)}Z`);
    return c;
  }

  /** En la portada el logo va adentro de la rueda: el símbolo que tocaría la M, la luna o su órbita de puntos no se dibuja. */
  function despejar(rueda, giro) {
    const portada = document.querySelector('.portada'), logo = document.querySelector('.insignia');
    if (!portada || !logo) return;
    const caja = rueda.parentElement, R = caja.offsetWidth / 2, em = parseFloat(getComputedStyle(logo).fontSize), alto = logo.offsetParent.offsetTop + logo.offsetTop - 0.45 * em;   // medidas sin el movimiento del scroll
    const M = [-0.61, 0.63, 0.26, 1.38], LUNA = [-0.18, 0.46, 0.63, 1.26], radio = 14 * R / 570 / em;      // todo en la letra del logo, desde el centro y el borde de arriba
    const toca = (x, y, [a, b, c, d]) => Math.hypot(Math.max(0, a - x, x - c), Math.max(0, b - y, y - d)) < radio + 0.05;
    rueda.querySelectorAll('[data-astro]').forEach(e => {
      const t = (180 + parseFloat(e.style.getPropertyValue('--l')) - giro) * RAD, x = R * 0.758 * Math.cos(t) / em, y = (caja.offsetTop + R - R * 0.758 * Math.sin(t) - alto) / em;
      e.classList.toggle('rueda__astro--tapado', toca(x, y, M) || toca(x, y, LUNA) || (x > 0.35 && y < 1.7 && Math.abs(Math.hypot(x + 0.04, y - 0.92) - 0.9) < radio));
    });
  }

  /** Las dos leyendas van grabadas a los lados del punto más alto; si el rombo del Medio Cielo pasa por ahí, le hacen lugar. */
  function acomodar(rueda, c) {
    const rombo = C.vuelta(c.asc - c.mc) - 90;                                         // grados desde lo más alto; positivo hacia la derecha
    rueda.querySelectorAll('[data-leyenda]').forEach(e => {
      const lado = e.dataset.leyenda === 'luces' ? 1 : -1, medio = e.getComputedTextLength() / 583 / RAD / 2, centro = Math.max(29.6, rombo * lado + 3.6 + medio);
      e.setAttribute('startOffset', `${(50 + lado * centro / 1.6).toFixed(2)}%`);
    });
  }

  function iniciar(rueda) {
    let c = poner(rueda, Date.now());
    let giro = c.asc;
    rueda.classList.add('rueda--lista');
    rueda.style.setProperty('--giro', `${giro}deg`);
    const despejada = () => despejar(rueda, giro);
    despejada(); addEventListener('resize', despejada, { passive: true });

    setInterval(() => {
      if (document.hidden) return;
      const n = poner(rueda, Date.now());
      giro += C.vuelta(n.asc - C.vuelta(giro));      // siempre hacia adelante, sin saltar en 360
      rueda.style.setProperty('--giro', `${giro}deg`); despejada(); acomodar(rueda, n);
    }, 60000);

    const luces = `Sol en ${C.enSigno(c.cuerpos.sol).nombre}, Luna en ${C.enSigno(c.cuerpos.luna).nombre}`, grabar = (k, t) => { const e = rueda.querySelector(`[data-leyenda="${k}"]`); if (e) e.textContent = t; };
    grabar('lugar', 'El cielo de ahora sobre Buenos Aires'); grabar('luces', luces);
    acomodar(rueda, c); if (document.fonts) document.fonts.ready.then(() => acomodar(rueda, c));
    const texto = document.querySelector('[data-cielo-ahora]');
    if (texto) texto.textContent = `La rueda muestra el cielo de ahora sobre Buenos Aires: ${luces}. Las estrellas del fondo son las de esta noche.`;
  }

  /* El arco del día (inicio): al llegar arriba queda el signo que pasa ahora por el Medio Cielo de Buenos Aires */
  function cenit(caja) {
    const c = C.cielo(Date.now(), ...BUENOS_AIRES), s = C.enSigno(c.mc);
    caja.style.setProperty('--mc', c.mc.toFixed(2));
    caja.querySelector(`[data-signo="${s.indice}"]`).classList.add('llega');
    caja.querySelector(`[data-placa="${s.indice}"]`).removeAttribute('hidden');
    for (const k of ['sol', 'luna']) caja.querySelector(`[data-cenit="${k}"]`).setAttribute('transform', `rotate(${(-c.cuerpos[k]).toFixed(2)})`);
    const texto = document.querySelector('[data-cenit-ahora]');
    if (texto) texto.textContent = `Ahora mismo pasa ${s.nombre}.`;
  }

  if (C) document.querySelectorAll('[data-rueda]').forEach(iniciar);
  const arco = document.querySelector('.cenit__cielo');
  if (C && arco) cenit(arco);
})(globalThis);
