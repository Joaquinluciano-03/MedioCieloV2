/*
 * pulso.js · lo que se mueve solo: las estrellas que titilan y un único reloj, lento a propósito.
 *
 * Doce veces por segundo alcanza para que una estrella parpadee, y entre una vez y otra el navegador descansa. Se
 * detiene con la pestaña escondida y con «menos movimiento» en el sistema.
 *
 * Las estrellas son las que esta noche se ven a simple vista sobre Buenos Aires (firmamento.js dice dónde están).
 * Cada una espera, destella y vuelve a su brillo, a su propio ritmo. En cada pulso solo cambian las que están
 * destellando. Cuando un texto le pasa por delante, la estrella se apaga: nunca parece un signo de la frase.
 */
(global => {
  'use strict';

  const viva = document.documentElement.classList.contains('viva'), PASO = 84;
  const azar = (a, b) => a + Math.random() * (b - a);
  const oyentes = []; let turno = 0, antes = 0;

  /* ---------- El reloj ---------- */

  const latir = () => {
    turno = 0;
    const ahora = performance.now(), dt = Math.min(0.3, (ahora - (antes || ahora - PASO)) / 1000); antes = ahora;
    for (const f of oyentes) f(ahora / 1000, dt);
    if (viva) pedir(PASO); else antes = 0;
  };
  const pedir = (espera = 0) => { if (!turno && !document.hidden) turno = setTimeout(latir, espera); };
  document.addEventListener('visibilitychange', () => { clearTimeout(turno); turno = antes = 0; pedir(); });
  if (!viva) addEventListener('scroll', () => pedir(PASO), { passive: true });                  // quietas, igual se apagan detrás del texto

  /* ---------- Los textos a la vista ---------- */

  const textos = new Map(), ojo = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) textos.set(e.target, null); else textos.delete(e.target); }));
  const mirarTextos = () => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), vistos = new Set();
    while (w.nextNode()) { const e = w.currentNode.parentElement; if (w.currentNode.data.trim() && !vistos.has(e) && !e.closest('script, style, noscript, svg, dialog, [aria-hidden="true"]')) { vistos.add(e); ojo.observe(e); } }
  };
  /** Cuánto sobresale el texto de verdad respecto de la caja de su elemento: se mide una vez y después alcanza con la caja. */
  const rango = document.createRange();
  const alcance = (e, c) => { rango.selectNodeContents(e); const r = rango.getBoundingClientRect(); return [r.left - c.left, r.top - c.top, r.right - c.right, r.bottom - c.bottom]; };
  addEventListener('resize', () => textos.forEach((_, e) => textos.set(e, null)), { passive: true });

  /* ---------- Las estrellas ---------- */

  let caja = null, estrellas = [], ancho = 0, alto = 0;

  /** Las más brillantes, bien repartidas: ninguna muy cerca de otra más brillante. */
  const elegir = (lista, w, h) => {
    const n = Math.round(Math.min(58, Math.max(15, w * h / 34000))), lejos = Math.sqrt(w * h / n) * 0.62, elegidas = [];
    for (const e of lista.filter(([x, y]) => x > 6 && x < w - 6 && y > 6 && y < h - 6).sort((a, b) => a[2] - b[2])) {
      if (elegidas.every(o => Math.hypot(o[0] - e[0], o[1] - e[1]) > lejos)) elegidas.push(e);
      if (elegidas.length === n) break;
    }
    return elegidas;
  };

  const poner = (donde, lista, sobra) => {
    caja = donde; ancho = caja.clientWidth - 2 * sobra; alto = caja.clientHeight - 2 * sobra;
    estrellas.forEach(s => s.e.remove());
    const elegidas = elegir(lista, ancho, alto), grandes = Math.max(3, Math.round(elegidas.length * 0.14)), medias = Math.round(elegidas.length * 0.5), t = performance.now() / 1000, hoja = document.createDocumentFragment();
    estrellas = elegidas.map(([x, y, m, tono], i) => {
      const e = document.createElement('i'), clase = i < grandes ? 'grande' : i < medias ? 'media' : 'chica';
      e.className = `estrella estrella--${clase}`; e.style.cssText = `left:${(x + sobra).toFixed(1)}px;top:${(y + sobra).toFixed(1)}px;--tono:${tono}`; hoja.append(e);
      return { e, x, y, grande: clase === 'grande', pico: { grande: 1, media: 0.95, chica: 0.85 }[clase], reposo: { grande: 0.34, media: 0.26, chica: 0.16 }[clase], desde: t + azar(0, 5), dura: azar(0.7, 1.6), onda: azar(0, 6), libre: 1, v: -1 };
    });
    caja.append(hoja); pedir();
  };

  oyentes.push((t, dt) => {
    if (!caja) return;
    const g = (parseFloat(caja.style.transform.slice(7)) || 0) * Math.PI / 180, c = Math.cos(g), s = Math.sin(g), cx = ancho / 2, cy = alto / 2, letras = [];
    for (const [e, sale] of textos) { const r = e.getBoundingClientRect(); if (!r.width) continue; const d = sale || alcance(e, r); if (!sale) textos.set(e, d); letras.push([r.left + d[0] - 16, r.top + d[1] - 12, r.right + d[2] + 16, r.bottom + d[3] + 12]); }
    const k = viva ? 1 - Math.exp(-dt * 6) : 1;
    for (const q of estrellas) {
      const X = cx + (q.x - cx) * c - (q.y - cy) * s, Y = cy + (q.x - cx) * s + (q.y - cy) * c;
      q.libre += ((letras.some(l => X > l[0] && X < l[2] && Y > l[1] && Y < l[3]) ? 0 : 1) - q.libre) * k;
      let brillo = 0;
      if (viva) {
        const p = (t - q.desde) / q.dura;
        if (p >= 1) { q.desde = t + azar(1.1, 6.5); q.dura = azar(0.55, 1.7); q.onda = azar(0, 6); }                        // cada una a su ritmo, nunca dos iguales
        else if (p > 0) brillo = Math.sin(Math.PI * p) ** 1.3 * (0.8 + 0.2 * Math.sin(p * 17 + q.onda));                    // el aire la hace temblar mientras destella
      } else brillo = 0.4;
      const v = Math.round((q.reposo + (q.pico - q.reposo) * brillo) * q.libre * global.Pulso.brillo * 40) / 40;
      if (v === q.v) continue;
      q.v = v; q.e.style.opacity = v; if (q.grande) q.e.style.transform = `scale(${(0.62 + 0.38 * v).toFixed(3)})`;
    }
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mirarTextos); else mirarTextos();

  /* ---------- Sin placa de video ----------
     Al procesador le cuesta el triple dibujar un <canvas> que una imagen. Lo que ya está pintado y no cambia se pasa a una
     imagen sin comprimir, que es lo más rápido: un BMP son 122 bytes de cabecera y los puntos tal como están. */

  /** alto negativo: las filas van de arriba abajo. nubes.js la usa también en su hilo: no puede depender de nada de afuera. */
  const bmp = (puntos, ancho, alto, opaca) => {
    const c = new DataView(new ArrayBuffer(122)), n = (donde, v) => c.setUint32(donde, v, true);
    c.setUint16(0, 0x4d42, true); n(2, 122 + puntos.byteLength); n(10, 122); n(14, 108); c.setInt32(18, ancho, true); c.setInt32(22, alto, true);
    c.setUint16(26, 1, true); c.setUint16(28, 32, true); n(30, 3); n(34, puntos.byteLength);
    n(54, 0xff); n(58, 0xff00); n(62, 0xff0000); if (!opaca) n(66, 0xff000000); n(70, 0x73524742);
    return new Blob([c, puntos], { type: 'image/bmp' });
  };

  /** Espera a que una imagen se pueda mostrar sin demora. En una página que todavía no se ve (la que se prepara antes del clic) el navegador no
      descomprime nada: ahí alcanza con que haya llegado, y se descomprime en el primer cuadro. */
  const lista = i => { if (!document.prerendering) return i.decode(); i.decoding = 'sync'; return new Promise((si, no) => { i.onload = si; i.onerror = no; }); };

  /** Pone una imagen igual en el lugar del lienzo, que queda escondido por si hay que volver a pintarlo. */
  const cuajar = async (lienzo, opaca) => {
    const { width: w, height: h } = lienzo, i = new Image(), vez = lienzo.vez = (lienzo.vez || 0) + 1; if (!w || !h) return;
    i.alt = ''; try { i.src = URL.createObjectURL(bmp(lienzo.getContext('2d').getImageData(0, 0, w, h).data, w, -h, opaca)); } catch { return; }   // con una foto abierta desde el disco no se puede: queda el lienzo
    try { await lista(i); } catch { return; } finally { URL.revokeObjectURL(i.src); }
    if (lienzo.vez !== vez) return;
    const previa = lienzo.nextElementSibling; if (previa && previa.localName === 'img') previa.remove();
    lienzo.after(i); lienzo.style.display = 'none';
  };

  /** sumar(f): f(segundos, desde el pulso anterior) corre en cada pulso. estrellas(caja, lista, sobra): las de esta noche. brillo: 0 las apaga. */
  global.Pulso = { brillo: 1, sumar: f => { oyentes.push(f); pedir(); }, estrellas: poner, pedir, bmp, lista, cuajar };
})(globalThis);
