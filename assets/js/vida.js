/*
 * vida.js · lo que se mueve con la persona.
 *
 * Una noche que pasa: bajar la página es avanzar en el tiempo, de la noche cerrada al alba. El cielo va lento y
 * nunca llega; los instrumentos (rueda, arco, láminas, logo) van hasta su lugar exacto y se quedan. El texto no
 * se mueve. Cada escena recibe un número, --p, de 0 a 1, y el dibujo de cada una está en el CSS.
 * Sin html.viva (con «menos movimiento» en el sistema, o con el botón del pie) todo aparece ya en su lugar.
 */
(global => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const raiz = document.documentElement;
  const entre = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mezcla = (a, b, k) => a + (b - a) * k;
  const aparte = f => { try { return f(); } catch (e) { console.error(e); } };
  let viva = raiz.classList.contains('viva'); const llana = () => raiz.classList.contains('llana');   // llana: sin placa de video (nubes.js)

  /* ---------- Un solo cuadro para todo lo que sigue al scroll y al puntero ----------
     Primero se mide todo y después se mueve todo: intercalado, el navegador recalcula la página varias veces por cuadro. */

  const medidas = [], tareas = []; let cuadro = 0, antes = 0, Y = scrollY, VH = innerHeight, recorrido = 1;
  const pedir = () => { if (!cuadro && !document.hidden) cuadro = requestAnimationFrame(paso); };
  function paso(ms) {
    cuadro = 0;
    const lapso = (ms - (antes || ms - 16)) / 1000, dt = Math.min(0.12, lapso); antes = ms;
    let sigue = correrse(lapso);                                                           // primero la página, después lo que la sigue
    Y = scrollY; VH = innerHeight; recorrido = Math.max(1, raiz.scrollHeight - VH);
    for (const m of medidas) m();
    for (const t of tareas) sigue = t(dt) || sigue;
    if (sigue) pedir(); else antes = 0;
  }
  /** Se acerca a la meta con inercia; devuelve la meta cuando ya no se nota la diferencia. */
  const acercar = (v, meta, dt, prisa = 9, fin = 0.0006) => { const s = v + (meta - v) * (1 - Math.exp(-dt * prisa)); return Math.abs(meta - s) < fin ? meta : s; };

  /* ---------- El scroll, apenas más suave ----------
     La ruedita del mouse mueve la página de a saltos, y hay computadoras donde el navegador no los suaviza. Acá cada salto es un envión corto que
     frena solo, y la página se corre en el mismo cuadro en que se mide todo lo demás: ninguna escena queda atrás. El panel táctil, el dedo, el
     teclado y la barra siguen siendo los del navegador, y cualquiera de ellos corta el envión. */

  const RUEDITA = 16;                                                                    // cuánto apura cada salto: con 10 es más lento y suave; con 24, más directo
  let envion = null, rodo = 0, saltos = false;                                           // envion: dónde está la página (y), a qué velocidad (v), hasta dónde va (meta) y con cuánta prisa
  const tope = () => Math.max(0, raiz.scrollHeight - innerHeight), posar = y => scrollTo({ top: y, behavior: 'instant' }), soltar = () => { envion = null; };
  /** Si a la página la corrió otra cosa: de a poco, es el contenido que se acomoda (una frase que se cierra) y el envión sigue desde ahí; de golpe, manda lo otro. */
  const conciliar = () => { const s = envion, d = s ? scrollY - s.puesta : 0; if (Math.abs(d) < 2) return; if (Math.abs(d) > innerHeight * 0.2) return soltar(); s.y += d; s.meta += d; s.puesta += d; };
  function correrse(dt) {
    if (!viva) soltar(); conciliar();
    const s = envion; if (!s) return false;
    if (s.en) s.meta = entre(s.en.getBoundingClientRect().top + scrollY - s.aire, 0, tope());                 // el destino puede acomodarse mientras se llega
    const x = s.y - s.meta, k = Math.max(s.prisa, Math.min(16, 640 / Math.abs(x))), c = s.v + k * x, e = Math.exp(-k * dt), punto = devicePixelRatio || 1;   // un resorte sin rebote, que en los últimos puntos no se demora
    s.y = s.meta + (x + c * dt) * e; s.v = (s.v - c * k * dt) * e;
    const fin = Math.abs(s.y - s.meta) < 0.5 && Math.abs(s.v) < 40;
    posar(fin ? s.meta : Math.round(s.y * punto) / punto); s.puesta = scrollY; if (fin) soltar();
    return !fin;
  }
  if (!/^(Mac|iP)/.test(navigator.platform)) addEventListener('wheel', e => {               // en una Mac la ruedita ya viene suave
    if (e.deltaMode || !e.deltaY) return;                                                  // y Firefox trae la suya
    const d = e.deltaY, largo = Math.abs(d), w = Math.abs(e.wheelDeltaY || 0);
    if (e.timeStamp - rodo > 250) saltos = w > 0 && w % 120 === 0 && largo > 12 && w !== largo && w !== largo * 3;   // un mouse manda saltos enteros; el panel táctil, de a poquito
    rodo = e.timeStamp;
    if (!viva || !saltos || !e.cancelable || e.defaultPrevented || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey || (global.visualViewport && visualViewport.scale > 1.01) || (e.target.closest && e.target.closest('dialog, .lugares'))) return;
    e.preventDefault(); conciliar();
    const y = envion ? envion.y : scrollY, suma = envion && !envion.en && (envion.meta - y) * d > 0;          // girar para el otro lado manda enseguida
    envion = { y, v: envion ? envion.v : 0, meta: entre((suma ? envion.meta : y) + d, 0, tope()), prisa: RUEDITA, puesta: scrollY };
    pedir();
  }, { passive: false });
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, soltar, { capture: true, passive: true });

  /** Lleva la página hasta un elemento, o hasta arriba de todo. El navegador dice dónde queda, con sus márgenes; acá se pone solo el viaje. */
  const llevar = (en, enseguida) => {
    soltar();
    const desde = scrollY; if (en) en.scrollIntoView({ block: 'start', behavior: 'instant' }); else posar(0);
    const hasta = scrollY, largo = Math.abs(hasta - desde); if (!viva || enseguida || largo < 2) return;
    const aire = en ? en.getBoundingClientRect().top : 0; posar(desde);
    envion = { y: desde, v: 0, meta: hasta, en: hasta < tope() - 1 ? en : null, aire, prisa: 2 / entre(0.1 + Math.sqrt(largo) / 300, 0.14, 0.3), puesta: scrollY };
    pedir();
  };
  global.Vida = { llevar };

  /* Los enlaces a esta misma página la recorren en vez de saltar o de cargarla de nuevo. El inicio puede llamarse «/» o «/index.html» */
  const lugar = ruta => ruta.replace(/(^|\/)index(\.html)?$/, '$1').replace(/\.html$/, '');
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey || a.target || a.protocol !== location.protocol || a.host !== location.host || lugar(a.pathname) !== lugar(location.pathname)) return;
    const en = a.hash ? document.getElementById(a.hash.slice(1)) : null, menu = a.closest('dialog[open]'); if (a.hash && !en) return;
    e.preventDefault(); if (menu) menu.close();
    const y = scrollY; if (a.hash) location.hash = a.hash; else if (location.hash) history.pushState(null, '', location.pathname + location.search);
    posar(y); llevar(en, !e.detail);                                                       // con el teclado, sin viaje
  });

  /* ---------- Escenas ----------
     El número se anota en las piezas que lo usan (data-mueve) y no en la sección entera, para no recalcular también sus textos. */

  const escenas = $$('[data-escena]').map(e => { const m = $$('[data-mueve]', e); return { e, d: e.dataset, en: m.length ? m : [e], p: null, meta: 0, cerca: false }; });
  const anotar = (s, p) => { if (p !== s.p) { s.p = p; for (const x of s.en) x.style.setProperty('--p', p.toFixed(4)); } };
  const ultima = $('[data-escena="entra"]'); let techo = 9, dia = 0;                      // el cierre: a cuántas pantallas está, y cuánto amaneció
  const avance = ({ e, d }) => {
    const r = e.getBoundingClientRect(); if (e === ultima) techo = r.top / VH;
    if (d.escena === 'fijo' && r.height > VH * 1.3) return entre(-r.top / (r.height - VH));
    if (d.escena === 'entra') return entre((VH - r.top) / (VH * 0.98));
    const paso = (VH - r.top) / (VH + r.height), a = d.escena === 'fijo' ? 0.2 : +d.desde || 0, b = d.escena === 'fijo' ? 0.52 : +d.hasta || 1;
    return entre((paso - a) / (b - a));
  };
  const cab = $('[data-cabecera]'), cielo = $('[data-cielo]'), alba = $('.cielo__alba'), velo = $('.cielo__velo'), noche = $('.cielo__noche'), hondo = $('.cielo__hondo'), estrellas = $('[data-estrellas]'), final = escenas.find(s => s.e === ultima);
  let giro = 0;
  medidas.push(() => { for (const s of escenas) if (s.cerca || s.p === null || (s === final && !viva)) s.meta = avance(s); });
  tareas.push(dt => {
    let sigue = false;
    for (const s of escenas) {
      if (viva && !s.cerca && s.p !== null) continue;
      const meta = viva ? s.meta : 1, p = s.p === null || !viva ? meta : acercar(s.p, meta, dt, s === final ? 14 : 9);
      anotar(s, p);
      if (p !== meta) sigue = true;
    }
    if (!cielo) return sigue;
    /* La noche se ahonda donde se lee, y al final aclara. Lo que está tapado del todo no se dibuja */
    const luz = final ? (viva ? final.p : final.meta) : 0; dia = entre((luz - 0.1) / 0.88) ** 1.4;
    if (llana()) {                                                                       // de a un cielo por vez, y un velo liso para pasar de uno a otro (12-sin-placa.css)
      const bajo = entre((Y - VH * 0.45) / (VH * 0.55)), cruce = 1 - Math.abs(2 * bajo - 1), cierra = entre((1.2 - techo) / 0.3), de_noche = !dia && cierra < 1;
      noche.style.opacity = de_noche && bajo < 0.5 ? '' : 0; hondo.style.opacity = +(de_noche && bajo >= 0.5); alba.style.opacity = +(dia > 0);
      velo.style.opacity = (dia ? 1 - dia : Math.max(cruce * cruce * (3 - 2 * cruce), cierra)).toFixed(3);
      if (global.Pulso) global.Pulso.brillo = entre(1 - dia * 1.3);                       // las que titilan están encima del velo: se apagan solas
    } else {
      const bajo = entre((Y - VH * 0.45) / (VH * 0.7));
      alba.style.opacity = dia.toFixed(3); hondo.style.opacity = dia < 1 ? bajo.toFixed(3) : 0; noche.style.opacity = bajo < 1 && dia < 1 ? '' : 0;
      if (global.Pulso) global.Pulso.brillo = 1;
    }
    const meta = viva && !llana() ? Y / recorrido * 11 : 0; giro = meta || giro > 0.01 ? acercar(giro, meta, dt, 5, 0.002) : 0;
    estrellas.style.transform = giro ? `rotate(${giro.toFixed(3)}deg)` : '';
    if (cab) cab.style.setProperty('--luz', luz.toFixed(3));
    if (global.Nubes) global.Nubes.alba(luz);
    return sigue || giro !== meta;
  });
  const vigia = new IntersectionObserver(es => {
    es.forEach(x => {
      const s = escenas.find(e => e.e === x.target); s.cerca = x.isIntersecting; s.e.classList.toggle('cerca', s.cerca);
      if (!s.cerca && s.p !== null) anotar(s, viva ? avance(s) : 1);                   // quien salta de una punta a la otra no se lleva el alba consigo
    });
    pedir();
  }, { rootMargin: '25% 0px' });
  escenas.forEach(s => vigia.observe(s.e));

  /* ---------- Sin placa de video ----------
     Girar una superficie grande es lo más caro para el procesador. Un aro es igual a sí mismo en cualquier ángulo: queda quieto, y
     los signos con sus divisiones pasan a un dibujo aparte, donde gira cada uno por su cuenta (12-sin-placa.css) */

  const partir = () => {
    if (!llana()) return;
    const plan = $('.plan__rueda');
    raiz.style.setProperty('--punto', `${1 / (devicePixelRatio || 1)}px`);               // un punto de pantalla: lo que se corre de a puntos enteros no se vuelve a calcular
    $$('.aro:not(.aro--moviles) > .aro__moviles').forEach(g => { const aro = g.parentElement, otro = aro.cloneNode(false); otro.classList.add('aro--moviles'); otro.append(g); aro.after(otro); });
    if (plan && !$('.plan__base', plan)) {                                                 // lo que se mueve, arriba de todo: así lo quieto entra en un solo dibujo
      const base = document.createElement('div'); base.className = 'plan__base'; base.append($('.plan__capa--anillo', plan), $('.plan__capa--casas', plan));
      plan.prepend(base); plan.append(...$$('.aro--moviles, .plan__capa--rapidos, .plan__capa--lentos', plan));
    }
  };
  partir(); addEventListener('placa', partir); addEventListener('resize', partir, { passive: true });

  /* ---------- Cabecera, y el logo grande que se guarda en ella ---------- */

  aparte(() => {
    const chica = $('[data-marca]'), grande = $('[data-insignia]'), orbita = $('.insignia__orbita'), angosta = matchMedia('(max-width: 68rem)');
    if (!cab) return;
    let ultimo = scrollY, m = null, guardada = false;
    const poner = (c, si) => cab.classList.toggle(c, si);
    const medir = () => {
      if (!grande) return;
      grande.style.transform = ''; poner('cabecera--baja', true);                     // se mide el destino como va a quedar
      const g = grande.getBoundingClientRect(), n = $('.insignia__nombre', grande), c = chica.getBoundingClientRect(), t = $('span', chica);
      m = { x: g.left + g.width / 2, y: g.top + scrollY, dx: c.left + c.width / 2, dy: c.top - cab.getBoundingClientRect().top, k: parseFloat(getComputedStyle(t).fontSize) / parseFloat(getComputedStyle(n).fontSize), recorrido: innerHeight * (angosta.matches ? 0.36 : 0.46) };
      poner('cabecera--baja', guardada); pedir();
    };
    tareas.push(() => {
      const y = Y, baja = y > ultimo + 6, sube = y < ultimo - 6;
      if (grande && m) {
        const p = viva ? entre(y / m.recorrido) : 0, llego = viva ? p >= 1 : y > m.y - 40;
        grande.style.transform = p ? `translate3d(${(p * (m.dx - m.x)).toFixed(2)}px, ${(p * (m.dy - m.y + y)).toFixed(2)}px, 0) scale(${mezcla(1, m.k, p).toFixed(4)})` : '';
        orbita.style.opacity = entre(1 - p * 1.6).toFixed(3); cab.style.setProperty('--guarda', entre(p * 6).toFixed(2)); grande.style.opacity = llego ? 0 : 1; poner('cabecera--espera', !llego);
        guardada = llego;                                                              // el velo entra con el logo ya en su lugar: antes, lo taparía
      } else guardada = y > 30;
      poner('cabecera--baja', guardada);
      if (baja || sube) { poner('cabecera--oculta', angosta.matches && baja && y > VH * 0.7); ultimo = y; }
      return false;
    });
    document.fonts.ready.then(medir); addEventListener('resize', medir, { passive: true });

    /* En pantallas anchas «Escribinos» toma el dorado cuando no hay otro botón principal a la vista */
    const boton = $('.cabecera__lado .boton', cab), a_la_vista = new Set();
    if (boton) { const ojo = new IntersectionObserver(es => { es.forEach(e => a_la_vista[e.isIntersecting ? 'add' : 'delete'](e.target)); boton.classList.toggle('boton--linea', a_la_vista.size > 0 || scrollY < 40); }, { rootMargin: '-70px 0px 0px' }); $$('main .boton:not(.boton--linea)').forEach(b => ojo.observe(b)); }
  });

  /* ---------- La luz pasa por el metal del logo, cada tanto ---------- */

  aparte(() => {
    const logo = $('[data-insignia]'), brillo = $('.insignia__brillo');
    if (!brillo || !brillo.animate) return;
    let visible = false, luz = null; new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(logo);
    addEventListener('scroll', () => { if (luz && luz.playState === 'running') luz.updatePlaybackRate(5); }, { passive: true });     // al bajar, termina enseguida: el logo ya está en viaje
    const pasar = () => {
      if (viva && visible && !document.hidden && Y < 24) luz = brillo.animate([{ visibility: 'visible', transform: 'translateX(-90px) skewX(-18deg)' }, { visibility: 'visible', transform: 'translateX(560px) skewX(-18deg)' }], { duration: 1650, easing: 'cubic-bezier(.45, 0, .2, 1)' });
      setTimeout(pasar, 7500);
    };
    setTimeout(pasar, 1500);
  });

  /* ---------- La rueda: se pone en hora al llegar y se inclina hacia el puntero ---------- */

  aparte(() => {
    const rueda = $('[data-rueda]');
    if (!rueda) return;
    const conMouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (viva && !llana() && rueda.animate) {
      const curva = 'cubic-bezier(.23, 1, .32, 1)', capas = conMouse ? $$('.rueda__capa', rueda) : [rueda];
      const giros = capas.map((c, i) => { const t = getComputedStyle(c).transform, base = t === 'none' ? '' : t; return c.animate([{ transform: `${base} rotate(-15deg)` }, { transform: `${base} rotate(0deg)` }], { duration: 1500 + i * 180, easing: curva }); });
      addEventListener('placa', () => { if (llana()) giros.forEach(g => g.cancel()); }, { once: true });
    }
    if (!conMouse) return;
    let meta = [0, 0], v = [0, 0], x = [0, 0], visible = true;                          // resorte: rigidez 60, amortiguación 14
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(rueda);
    addEventListener('pointermove', e => { if (!viva || !visible || llana()) return; meta = [(e.clientX / innerWidth - 0.5) * 7, (0.5 - e.clientY / innerHeight) * 5]; pedir(); }, { passive: true });
    tareas.push(dt => {
      if (!viva || llana()) { if (x[0] || x[1]) { x = [0, 0]; rueda.style.transform = ''; } return false; }
      if (!visible) return false;
      let quieta = true; dt = Math.min(dt, 0.05);
      x = x.map((p, i) => { v[i] += ((meta[i] - p) * 60 - v[i] * 14) * dt; const s = p + v[i] * dt; if (Math.abs(meta[i] - s) > 0.004 || Math.abs(v[i]) > 0.01) quieta = false; return s; });
      rueda.style.transform = `perspective(1500px) rotateX(${x[1].toFixed(3)}deg) rotateY(${x[0].toFixed(3)}deg)`;
      return !quieta;
    });
  });

  /* ---------- Plan de estudio: cada año suma su capa al mismo dibujo ---------- */

  aparte(() => {
    const plan = $('[data-plan]');
    if (!plan) return;
    const dibujo = $('.plan__fijo', plan), anios = $$('.anio', plan), v = anios.map(() => null), capas = ['.plan__base', '.plan__capa--orbitas', '.plan__capa--vinculo', '.plan__capa--rayos']; let metas = [];
    medidas.push(() => { metas = anios.map(a => entre((VH * 0.82 - a.getBoundingClientRect().top) / (VH * 0.42))); });
    tareas.push(dt => {
      let sigue = false;
      metas.forEach((m, i) => {
        const meta = viva ? m : 1, p = v[i] === null || !viva ? meta : acercar(v[i], meta, dt, 6, llana() ? 0.015 : 0.0006);
        if (p !== v[i]) { v[i] = p; dibujo.style.setProperty(`--a${i}`, p.toFixed(4)); const c = llana() && capas[i] && $(capas[i], dibujo); if (c) c.classList.toggle('lista', p === 1); }
        if (p !== meta) sigue = true;
      });
      return sigue;
    });
  });

  /* ---------- Cada tanto, una estrella fugaz ---------- */

  aparte(() => {
    if (!cielo || !cielo.animate) return;
    const e = document.createElement('i'), azar = (a, b) => a + Math.random() * (b - a);
    e.className = 'cielo__fugaz'; cielo.append(e);
    const pasar = () => {
      if (viva && !document.hidden && dia < 0.2) {
        const der = Math.random() < 0.5, giro = der ? azar(142, 160) : azar(20, 38), largo = azar(240, 460), desde = `translate(${(innerWidth * (der ? azar(0.6, 0.95) : azar(0.02, 0.35))).toFixed(0)}px, ${(innerHeight * azar(0.05, 0.34)).toFixed(0)}px) rotate(${giro.toFixed(1)}deg)`;
        e.animate([{ opacity: 0, transform: `${desde} scaleX(.1)` }, { opacity: 0.9, transform: `${desde} translateX(${(largo * 0.45).toFixed(0)}px) scaleX(1)`, offset: 0.4 }, { opacity: 0, transform: `${desde} translateX(${largo.toFixed(0)}px) scaleX(.55)` }], { duration: azar(620, 900), easing: 'linear' });
      }
      setTimeout(pasar, azar(14000, 32000));
    };
    setTimeout(pasar, 5200);
  });

  /* ---------- Las frases: el rombo va hasta la que está abierta ---------- */

  aparte(() => {
    const lista = $('[data-frases]');
    if (!lista) return;
    const rombo = $('.trae__rombo', lista), ir = () => { const s = $('.momento[open] summary', lista); if (s) rombo.style.setProperty('--rombo', s.offsetTop + parseFloat(getComputedStyle(s).fontSize) * 0.78); };
    document.fonts.ready.then(ir); const ojo = new ResizeObserver(ir); [lista, ...$$('.momento', lista)].forEach(e => ojo.observe(e));
  });

  /* ---------- Láminas: en el teléfono se enderezan al pasar por el centro ---------- */

  aparte(() => {
    const mano = $('[data-mano]');
    if (!mano) return;
    const hojas = $$('li', mano), fila = matchMedia('(max-width: 47.99rem)');
    const acomodar = () => { if (!fila.matches) return; const c = mano.getBoundingClientRect().left + mano.clientWidth / 2; hojas.map(h => { const r = h.getBoundingClientRect(); return entre((r.left + r.width / 2 - c) / r.width, -1.4, 1.4); }).forEach((l, i) => hojas[i].style.setProperty('--lugar', l.toFixed(3))); };
    let espera = 0; mano.addEventListener('scroll', () => { espera = espera || requestAnimationFrame(() => { espera = 0; acomodar(); }); }, { passive: true });
    addEventListener('resize', acomodar, { passive: true }); acomodar();
  });

  /* ---------- Detener el movimiento ---------- */

  aparte(() => {
    const b = $('[data-calma]');
    if (!b) return;
    const poner = calma => {
      /* Quieto, el arco del día no necesita recorrido: la página se acorta, y lo que se estaba mirando sigue en su lugar */
      const boton = b.getBoundingClientRect(), medio = innerHeight / 2, centro = document.elementFromPoint(innerWidth / 2, medio), alto = raiz.scrollHeight;
      const ancla = boton.top >= 0 && boton.top < innerHeight ? b : (centro && centro.closest('.cenit__cuadro, main > *, .pie')) || $$('main > *, .pie').find(s => s.getBoundingClientRect().top > medio) || b;   // entre una sección y otra, la que sigue
      const y = ancla.getBoundingClientRect().top; viva = !calma; raiz.classList.toggle('viva', viva);
      if (viva) escenas.forEach(s => { s.p = null; });                                  // cada escena se vuelve a medir: si no, el cielo quedaba en el alba
      const d = ancla.getBoundingClientRect().top - y;
      if (d && !b.hidden) { scrollBy({ top: d, behavior: 'instant' }); if (Math.abs(ancla.getBoundingClientRect().top - y) > 1) scrollBy({ top: raiz.scrollHeight - alto - d, behavior: 'instant' }); }
      b.setAttribute('aria-pressed', calma); b.textContent = calma ? 'Poner en movimiento' : 'Detener el movimiento';
      if (global.Nubes) global.Nubes.calma = calma;
      pedir();
    };
    b.hidden = false; poner(!viva);
    /* Al volver con «atrás», la página estaba guardada como se la dejó: se fija si en otra se eligió distinto */
    addEventListener('pageshow', e => { if (!e.persisted) return; try { const elegido = localStorage.getItem('calma'), calma = elegido ? elegido === '1' : raiz.classList.contains('menos'); if (calma === viva) poner(calma); } catch { /* sin permiso para leer */ } });
    b.addEventListener('click', () => { const calma = viva; poner(calma); try { localStorage.setItem('calma', calma ? '1' : '0'); } catch { /* sin permiso para guardar: vale para esta página */ } });
  });

  let freno = 0;                                                                         // .corre: mientras dura el scroll, nada reacciona al mouse que le pasa por encima
  const correr = () => { if (!freno) raiz.classList.add('corre'); clearTimeout(freno); freno = setTimeout(() => { freno = 0; raiz.classList.remove('corre'); }, 140); };
  addEventListener('scroll', () => { pedir(); correr(); }, { passive: true });
  addEventListener('resize', pedir, { passive: true });
  document.addEventListener('visibilitychange', pedir);
  pedir();
})(globalThis);
