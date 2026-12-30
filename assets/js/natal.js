/*
 * natal.js · Tu Medio Cielo.
 *
 * La media rueda muestra el cielo que está sobre el horizonte: el este a la izquierda, el oeste a la
 * derecha y el Medio Cielo siempre en la placa de arriba. Al calcular, el cielo vuelve atrás hasta el
 * momento del nacimiento. Todo ocurre en el dispositivo: no se guarda ni se envía ningún dato.
 */
(global => {
  'use strict';

  const C = global.Cielo;
  const raiz = document.querySelector('[data-natal]');
  if (!raiz || !C) return;

  /* Signos, astros y puntos de la carta. Caja de 24 x 24, un solo trazo */
  const GLIFOS = {
    aries: 'M12 21V10.5M12 10.5C12 6 10.2 3.2 7.6 3.2 5.4 3.2 4 4.9 4 6.9c0 2 1.3 3.5 3 3.5M12 10.5c0-4.5 1.8-7.3 4.4-7.3 2.2 0 3.6 1.7 3.6 3.7 0 2-1.3 3.5-3 3.5',
    tauro: 'M4.3 3.2C5.7 7.7 8.3 9.8 12 9.8s6.3-2.1 7.7-6.6M12 9.8a5.6 5.6 0 1 0 0 11.2 5.6 5.6 0 0 0 0-11.2Z',
    geminis: 'M4.8 3.6C7 5 9.3 5.6 12 5.6s5-.6 7.2-2M4.8 20.4C7 19 9.3 18.4 12 18.4s5 .6 7.2 2M9 5.4v13.2M15 5.4v13.2',
    cancer: 'M4.3 8.6C6.2 5.7 9.3 4.3 12.9 4.3c2.8 0 5.2.8 6.9 2.2M19.7 15.4c-1.9 2.9-5 4.3-8.6 4.3-2.8 0-5.2-.8-6.9-2.2M7 6.7a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4ZM17 11.9a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4Z',
    leo: 'M6.9 11.6a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM9.4 13C8.7 10.3 7.3 9 7.3 6.8 7.3 4.6 9.1 3 11.7 3c2.7 0 4.5 1.7 4.5 4.3 0 3.8-3 6.9-3 10.3 0 2.1 1.2 3.4 3 3.4 1.5 0 2.7-.9 3.4-2.3',
    virgo: 'M3 5.5c1.4 0 2 .9 2 2.5v10M5 8c0-1.7 1-2.7 2.4-2.7S9.7 6.3 9.7 8v10M9.7 8c0-1.7 1-2.7 2.4-2.7s2.3 1 2.3 2.7v8.5c0 2.7 1.6 4.5 4.4 4.5M14.4 11.2c.8-1.5 2-2.2 3.2-2.2 1.7 0 2.8 1.2 2.8 3 0 3.5-3.7 6.6-8.2 8.9',
    libra: 'M3.6 20.2h16.8M3.6 16h5.5c-1.7-1-2.8-2.9-2.8-5a5.7 5.7 0 0 1 11.4 0c0 2.1-1.1 4-2.8 5h5.5',
    escorpio: 'M2.8 5.5c1.4 0 2 .9 2 2.5v10M4.8 8c0-1.7 1-2.7 2.4-2.7S9.5 6.3 9.5 8v10M9.5 8c0-1.7 1-2.7 2.4-2.7s2.3 1 2.3 2.7v8.8c0 2 1.2 3.1 3 3.1h3.6M18.6 17.3l2.6 2.6-2.6 2.6',
    sagitario: 'M4.5 19.5l15-15M11.3 4.5h8.2v8.2M6.3 10.8l6.9 6.9',
    capricornio: 'M3.2 5.3C4.9 5.3 5.8 6.5 5.8 8.6v8.2M5.8 9.3c.3-2.5 1.7-4 3.8-4 2.2 0 3.4 1.6 3.4 4.2v6.3c0 3.2-1.5 5.2-4.1 5.2M13 15.7c0-2 1.5-3.5 3.7-3.5 2.1 0 3.6 1.5 3.6 3.6s-1.5 3.6-3.5 3.6c-2 0-3.3-1.4-3.8-3.7Z',
    acuario: 'M2.8 10.3l3.7-3.4 3.7 3.4 3.7-3.4 3.7 3.4 3.6-3.4M2.8 17.3l3.7-3.4 3.7 3.4 3.7-3.4 3.7 3.4 3.6-3.4',
    piscis: 'M5.6 3.2c2.9 2.4 4.2 5.3 4.2 8.8s-1.3 6.4-4.2 8.8M18.4 3.2c-2.9 2.4-4.2 5.3-4.2 8.8s1.3 6.4 4.2 8.8M4 12h16',
    sol: 'M12 4.3a7.7 7.7 0 1 0 0 15.4 7.7 7.7 0 0 0 0-15.4ZM12 11.4a.6.6 0 1 0 0 1.2.6.6 0 0 0 0-1.2Z',
    luna: 'M15.5 3.6a8.6 8.6 0 1 0 0 16.8 10.6 10.6 0 0 1 0-16.8Z',
    mercurio: 'M12 7a4.3 4.3 0 1 0 0 8.6A4.3 4.3 0 0 0 12 7ZM12 15.6V22M8.8 18.9h6.4M7.3 2.3C7.7 5.3 9.5 7 12 7s4.3-1.7 4.7-4.7',
    venus: 'M12 3.2a5.2 5.2 0 1 0 0 10.4 5.2 5.2 0 0 0 0-10.4ZM12 13.6v7.7M8.2 17.7h7.6',
    marte: 'M10.2 8.7a5.7 5.7 0 1 0 0 11.4 5.7 5.7 0 0 0 0-11.4ZM14.3 10.3 20 4.6M14.8 4.1H20.5V9.8',
    jupiter: 'M5.3 8.2C5.6 5.3 7.4 3.5 9.9 3.5c2.5 0 4.3 1.9 4.3 4.6 0 3.9-3.3 6.7-8.6 8.1h13.6M15.9 6.5v14.7',
    saturno: 'M8.7 2.8v12.7M5.3 6h7.4M8.7 11.5c1-1.9 2.5-2.9 4.2-2.9 2.3 0 3.8 1.6 3.8 3.9 0 3-2.8 4.2-2.8 6.6 0 1.4.9 2.3 2.3 2.3 1 0 1.8-.4 2.3-1',
    urano: 'M6.3 3v9.6M17.7 3v9.6M6.3 7.8h11.4M12 3.3v12.5M12 15.8a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2Z',
    neptuno: 'M5.2 4.5v3.7c0 4 2.6 6.6 6.8 6.6s6.8-2.6 6.8-6.6V4.5M12 3v18.5M8.5 18.3h7M3.6 6l1.6-1.7L6.8 6M10.4 4.6 12 2.9l1.6 1.7M17.2 6l1.6-1.7L20.4 6',
    pluton: 'M12 3.3a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4ZM5.9 6.4c0 4 2.4 6.5 6.1 6.5s6.1-2.5 6.1-6.5M12 12.9v8.6M8.5 17.5h7',
    nodo: 'M6.5 15.3a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM17.5 15.3a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM8 15.8C5.9 13.8 4.7 11.7 4.7 9.5 4.7 5.9 7.7 3.3 12 3.3s7.3 2.6 7.3 6.2c0 2.2-1.2 4.3-3.3 6.3',
    quiron: 'M12 2.8v11.4M12 8.3l5-4.7M12 8.3l5 4.7M12 14.2c-2.6 0-4.4 1.5-4.4 3.5s1.8 3.5 4.4 3.5 4.4-1.5 4.4-3.5-1.8-3.5-4.4-3.5Z'
  };

  const $ = s => raiz.querySelector(s);
  const RAD = Math.PI / 180;
  const BUENOS_AIRES = [-34.6037, -58.3816];
  const CLAVES = ['aries', 'tauro', 'geminis', 'cancer', 'leo', 'virgo', 'libra', 'escorpio', 'sagitario', 'capricornio', 'acuario', 'piscis'];
  const quieta = () => !document.documentElement.classList.contains('viva');
  const dos = n => String(n).padStart(2, '0');

  /*
   * TEXTOS A REVISAR POR SABRI Y ROMI
   * Una lectura breve por signo. Se pueden cambiar acá sin tocar nada más: solo el texto que está entre las dos comillas
   * inclinadas (`). Adentro puede haber comillas comunes.
   */
  const LECTURAS = {
    aries: `Tu propósito pide iniciativa. Suele aparecer cuando empezás algo antes de tener el camino armado, y cuando te animás a ir adelante aunque nadie lo haya hecho antes.`,
    tauro: `Tu propósito crece despacio. Suele estar en lo que se cuida con paciencia y se puede tocar: dar forma, sostener y hacer que algo valioso dure.`,
    geminis: `Tu propósito pasa por la palabra. Suele aparecer cuando preguntás, contás y conectás a personas o ideas que todavía no se conocían.`,
    cancer: `Tu propósito tiene que ver con cuidar. Suele estar donde otros encuentran refugio, memoria y pertenencia gracias a tu manera de estar.`,
    leo: `Tu propósito pide que te muestres. Suele aparecer cuando creás desde lo que te es propio y dejás que se vea, sin pedir permiso.`,
    virgo: `Tu propósito está en el oficio. Suele aparecer en los detalles, en el servicio y en esa forma tuya de dejar cada cosa un poco mejor de como estaba.`,
    libra: `Tu propósito se hace con otros. Suele pasar por los vínculos, por la belleza y por encontrar acuerdos donde todos puedan estar.`,
    escorpio: `Tu propósito va a lo profundo. Suele aparecer cuando mirás lo que otros evitan y acompañás a alguien, o a vos, en una transformación.`,
    sagitario: `Tu propósito busca horizonte. Suele estar en aprender, en viajar por fuera o por dentro, y en compartir el sentido que fuiste encontrando.`,
    capricornio: `Tu propósito se construye con tiempo. Suele madurar paso a paso, con compromiso, hasta volverse algo en lo que otros se pueden apoyar.`,
    acuario: `Tu propósito imagina otra forma. Suele estar en lo colectivo y en animarte a proponer lo que todavía no es costumbre.`,
    piscis: `Tu propósito pasa por la sensibilidad. Suele aparecer en el arte, en la compasión y en tu manera de percibir lo que no se dice.`
  };

  /* ---------- La media rueda ---------- */

  const caja = $('.natal__rueda'), lienzo = caja.querySelector('canvas'), x = lienzo.getContext('2d'), signo = $('[data-signo]');
  const trazos = CLAVES.map(k => new Path2D(GLIFOS[k])), astros = Object.fromEntries(C.CUERPOS.map(k => [k, new Path2D(GLIFOS[k])]));
  const ORO = '#c9a86a';
  let U = 0, dpr = 1, visto = null, girando = false, ultimo = '';

  /** Ángulo sobre el horizonte (180 este, 90 Medio Cielo, 0 oeste) de una distancia al Ascendente. */
  const angulo = (d, m) => (d <= m ? 180 - 90 * d / m : 90 - 90 * (d - m) / (180 - m));

  function medir() {
    const ancho = caja.clientWidth;
    if (!ancho) return;
    dpr = Math.min(global.devicePixelRatio || 1, 2);
    U = ancho / 1140;                                    // una unidad del dibujo, en px
    lienzo.width = Math.round(1140 * U * dpr);
    lienzo.height = Math.round(590 * U * dpr);
  }

  /** Reparte los astros (ordenados de este a oeste) para que no se pisen entre sí ni toquen el horizonte. */
  function separar(lista, minimo) {
    lista.forEach(p => { p.v = p.a; });
    for (let vuelta = 0, movio = true; movio && vuelta < 200; vuelta++) {
      movio = false;
      for (const p of lista) p.v = Math.min(177, Math.max(3, p.v));
      for (let i = 1; i < lista.length; i++) {
        const falta = minimo - (lista[i - 1].v - lista[i].v);
        if (falta > 0.01) { lista[i - 1].v += falta / 2; lista[i].v -= falta / 2; movio = true; }
      }
    }
  }

  function pintar(c) {
    if (!U) return;
    const m = C.vuelta(c.asc - c.mc), polar = (r, a) => [r * Math.cos(a * RAD), -r * Math.sin(a * RAD)];
    x.setTransform(U * dpr, 0, 0, U * dpr, 570 * U * dpr, 590 * U * dpr);
    x.clearRect(-570, -590, 1140, 590);
    x.lineCap = x.lineJoin = 'round';

    /* Banda de los signos, divisiones, grados y rombos */
    const centros = [];
    for (let i = 0; i < 12; i++) for (const extra of [0, -360]) {
      const d0 = C.vuelta(c.asc - (i * 30 + 30)) + extra, a = Math.max(d0, 0), b = Math.min(d0 + 30, 180);
      if (b - a < 0.01) continue;
      const t0 = angulo(a, m), t1 = angulo(b, m);
      x.fillStyle = `rgb(42 47 99 / ${i % 2 ? 0.86 : 0.6})`;
      x.beginPath(); x.arc(0, 0, 540, -t0 * RAD, -t1 * RAD); x.arc(0, 0, 468, -t1 * RAD, -t0 * RAD, true); x.fill();
      const medio = (t0 + t1) / 2, fuerza = Math.min(1, Math.max(0, (t0 - t1 - 8) / 5)) * Math.min(1, Math.max(0, (Math.abs(medio - 90) - 6.5) / 3));
      if (fuerza) {
        centros.push(medio);
        const [px, py] = polar(504, medio);
        x.save(); x.globalAlpha = fuerza; x.translate(px, py); x.scale(2.05, 2.05); x.translate(-12, -12); x.strokeStyle = ORO; x.lineWidth = 0.92; x.stroke(trazos[i]); x.restore();
      }
    }
    const lineas = [[], [], []], rombos = new Path2D();
    const primero = Math.ceil(c.asc - 180);
    for (let g = primero; g <= c.asc; g++) {
      const d = c.asc - g;
      if (d < 0 || d > 180) continue;
      const a = angulo(d, m), n = ((g % 30) + 30) % 30;
      lineas[n === 0 ? 0 : n % 10 === 0 ? 1 : 2].push([a, n % 5 === 0 ? 459 : 463.5]);
      if (n && n % 10 === 0 && !centros.some(x => Math.abs(x - a) < 3.4)) { const q = (r, e) => polar(r, a + e); [[505.5, 0], [501, 0.37], [496.5, 0], [501, -0.37]].forEach(([r, e], i) => rombos[i ? 'lineTo' : 'moveTo'](...q(r, e))); rombos.closePath(); }
    }
    const trazar = (lista, r1, ancho, alfa) => { x.globalAlpha = alfa; x.strokeStyle = ORO; x.lineWidth = ancho; x.beginPath(); for (const [a, r0] of lista) { x.moveTo(...polar(r0, a)); x.lineTo(...polar(r1, a)); } x.stroke(); x.globalAlpha = 1; };
    trazar(lineas[0].map(([a]) => [a, 456]), 540, 1.3, 1);
    trazar(lineas[1], 468, 1.3, 0.95);
    trazar(lineas[2], 468, 0.9, 0.7);
    x.fillStyle = ORO; x.fill(rombos);

    /* Astros sobre el horizonte, separados para que no se pisen */
    const vistos = C.CUERPOS.map(k => ({ k, d: C.vuelta(c.asc - c.cuerpos[k]) })).filter(p => p.d < 180).map(p => ({ ...p, a: angulo(p.d, m) })).sort((p, q) => q.a - p.a);
    separar(vistos, 6.2);
    x.strokeStyle = '#fff'; x.lineWidth = 1.2; x.beginPath();
    for (const p of vistos) { x.moveTo(...polar(408, p.a)); x.lineTo(...polar(415, p.a)); x.moveTo(...polar(449, p.a)); x.lineTo(...polar(456, p.a)); }
    x.stroke();
    for (const p of vistos) { const [px, py] = polar(432, p.v); x.save(); x.translate(px, py); x.scale(1.125, 1.125); x.translate(-12, -12); x.lineWidth = 1.25; x.stroke(astros[p.k]); x.restore(); }

    const k = CLAVES[Math.floor(C.vuelta(c.mc) / 30)];
    if (k !== ultimo) { ultimo = k; signo.setAttribute('d', GLIFOS[k]); }
  }

  const mostrar = c => { visto = c; if (!girando) pintar(c); };

  /* Estelas: mientras el cielo gira, cada estrella deja su rastro alrededor del centro de la rueda, como en una foto de exposición larga */
  const estelas = (() => {
    const c = document.querySelector('[data-estelas]'), g = c && c.getContext('2d');
    if (!g) return { pintar() {}, borrar() {} };
    let astros = null, W = 0, H = 0;
    const TONOS = ['#ffffff', '#c9d6ff', '#ffe3b8'];
    function preparar() {
      W = innerWidth; H = innerHeight;
      const e = Math.min(global.devicePixelRatio || 1, 1.5); c.width = Math.round(W * e); c.height = Math.round(H * e); g.setTransform(e, 0, 0, e, 0, 0);
      astros = Array.from({ length: Math.round(Math.min(620, W * H / 2100)) }, (_, i) => ({ r: Math.sqrt(Math.random()), a: Math.random() * 2 * Math.PI, b: 0.16 + 0.84 * Math.random() ** 3, t: TONOS[i % 7 ? (i % 3 ? 0 : 1) : 2] }));
    }
    return {
      /** giro en grados; velocidad en grados por segundo; fuerza de 0 a 1 */
      pintar(giro, velocidad, fuerza) {
        if (!astros || W !== innerWidth) preparar();
        const k = caja.getBoundingClientRect(), cx = k.left + k.width / 2, cy = k.bottom, R = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy));
        c.style.opacity = fuerza.toFixed(3);
        g.clearRect(0, 0, W, H); g.lineCap = 'round';
        const cola = Math.sign(velocidad) * Math.min(62, Math.abs(velocidad) * 0.2) * RAD;
        for (const s of astros) {
          const r = 30 + s.r * R, a = s.a + giro * RAD, atras = a - cola;
          g.strokeStyle = s.t; g.lineWidth = 0.6 + s.b * 1.1;
          g.globalAlpha = s.b * 0.42; g.beginPath(); g.arc(cx, cy, r, Math.min(a, atras), Math.max(a, atras) + 0.0008); g.stroke();
          const medio = a - cola * 0.3; g.globalAlpha = s.b * 0.7; g.beginPath(); g.arc(cx, cy, r, Math.min(a, medio), Math.max(a, medio) + 0.0008); g.stroke();
        }
      },
      borrar() { c.style.opacity = 0; g.clearRect(0, 0, W, H); astros = null; }
    };
  })();

  /* La fecha corre junto con el cielo */
  const reloj = $('[data-reloj]'), [diaMes, anioReloj] = reloj.children, MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const marcarFecha = (dia, mes, anio) => { diaMes.textContent = `${dia} de ${MESES[mes]}`; anioReloj.textContent = anio; };
  const suave = t => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);

  let saltar = false;
  ['pointerdown', 'keydown'].forEach(e => addEventListener(e, () => { if (girando) saltar = true; }, { passive: true }));   // quien no quiere esperar, toca y llega

  /**
   * El cielo va hasta `destino` dando al menos una vuelta entera: hacia atrás si es una fecha anterior, con los signos
   * volviendo por donde salieron. `llegar` se llama una sola vez, cuando el cielo ya está frenando.
   */
  function girarHacia(destino, duracion, fecha, llegar) {
    const desde = visto;
    if (quieta() || !desde) { mostrar(destino); return llegar(); }
    const atras = destino.ms < desde.ms, arco = atras ? -C.vuelta(desde.ramc - destino.ramc) - 360 : C.vuelta(destino.ramc - desde.ramc) + 360, corto = (a, b) => { const d = C.vuelta(b - a); return d > 180 ? d - 360 : d; };
    const t0 = performance.now(); let llego = false;
    girando = true; saltar = false;
    document.documentElement.classList.add('viaje');
    reloj.hidden = false; reloj.classList.remove('natal__reloj--sale');
    const paso = t => {
      const p = saltar ? 1 : Math.min(1, Math.max(0, t - t0) / duracion), k = suave(p), cuerpos = {}, velocidad = arco * (suave(Math.min(1, p + 0.01)) - suave(Math.max(0, p - 0.01))) / 0.02 / duracion * 1000;
      for (const n of C.CUERPOS) cuerpos[n] = C.vuelta(desde.cuerpos[n] + corto(desde.cuerpos[n], destino.cuerpos[n]) * k);
      const eje = C.ejes(C.vuelta(desde.ramc + arco * k), desde.eps + (destino.eps - desde.eps) * k, desde.lat + (destino.lat - desde.lat) * k);
      pintar(p < 1 ? { ...eje, cuerpos } : destino);
      estelas.pintar(arco * k, velocidad, Math.min(1, p / 0.12, (1 - p) / 0.22));
      if (global.Nubes) global.Nubes.prisa = p < 1 ? 1 + velocidad / 36 : 1;
      const q = suave(Math.min(1, p / 0.7)), f = new Date(desde.ms + (destino.ms - desde.ms) * q);      // la fecha llega un poco antes que el cielo, para poder leerla
      if (q < 1) marcarFecha(f.getUTCDate(), f.getUTCMonth(), f.getUTCFullYear()); else marcarFecha(fecha.dia, fecha.mes - 1, fecha.anio);
      if (p > 0.8 && !llego) { llego = true; reloj.classList.add('natal__reloj--sale'); document.documentElement.classList.remove('viaje'); setTimeout(() => { reloj.hidden = true; llegar(); }, saltar ? 0 : 200); }
      if (p < 1) return requestAnimationFrame(paso);
      girando = false; visto = destino; estelas.borrar();
    };
    requestAnimationFrame(paso);
  }

  const enElCielo = (ms, ...lugar) => Object.assign(C.cielo(ms, ...lugar), { ms });
  medir();
  mostrar(enElCielo(Date.now(), ...BUENOS_AIRES));
  new ResizeObserver(() => { medir(); if (visto && !girando) pintar(visto); }).observe(caja);

  /* ---------- Fecha y hora: alcanza con escribir los números ---------- */

  const campos = { fecha: $('#fecha'), hora: $('#hora'), lugar: $('#lugar') };

  /*
   * Mientras se tipea agrega las barras o los dos puntos, y el cero que falta: 4 -> 04/, 6 -> 06:.
   * `topes` es el primer dígito más alto posible de cada parte. Lo pegado o autocompletado no se toca, y en la hora
   * tampoco si hay letras: «6:40 pm» también vale.
   */
  function armar(campo, largos, topes, sep, letras = false) {
    let previo = '';
    campo.addEventListener('input', () => {
      const v = campo.value, tipeo = v.length === previo.length + 1 && v.startsWith(previo);
      previo = v;
      if (!tipeo || (letras && /[a-z]/i.test(v))) return;
      const digitos = v.replace(/\D/g, ''), corte = /\D$/.test(v), partes = [];
      let i = 0;
      for (let k = 0; k < largos.length && i < digitos.length; k++) {
        const primero = digitos[i];
        if (topes[k] !== undefined && +primero > topes[k]) { partes.push('0' + primero); i++; continue; }
        const p = digitos.slice(i, i + largos[k]);
        i += p.length;
        partes.push(corte && i === digitos.length && p.length === 1 && largos[k] === 2 ? '0' + p : p);
      }
      const ultima = partes.length - 1, llena = ultima >= 0 && ultima < largos.length - 1 && partes[ultima].length === largos[ultima];
      campo.value = previo = partes.join(sep) + (llena ? sep : '');
    });
  }
  armar(campos.fecha, [2, 2, 4], [3, 1], '/');
  armar(campos.hora, [2, 2], [2], ':', true);
  campos.hora.addEventListener('blur', () => { const h = leerHora(campos.hora.value); if (!h.error && /[a-z]/i.test(campos.hora.value)) campos.hora.value = `${dos(h.h)}:${dos(h.min)}`; });   // muestra cómo se entendió: 18:40
  function leerFecha(texto) {
    const m = texto.trim().match(/^(\d{1,2})\D+(\d{1,2})\D+(\d{4})$/);
    if (!m) return { error: 'Escribí la fecha completa, por ejemplo 14/03/1991.' };
    const [dia, mes, anio] = m.slice(1).map(Number), f = new Date(Date.UTC(anio, mes - 1, dia));
    if (f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== dia) return { error: 'Esa fecha no existe. Revisá el día y el mes.' };
    if (anio < 1920) return { error: 'Por ahora calculamos desde 1920. Escribinos y lo vemos.' };
    if (f.getTime() > Date.now()) return { error: 'Esa fecha todavía no llegó. Revisá el año.' };
    return { dia, mes, anio };
  }
  function leerHora(texto) {
    const t = texto.trim().toLowerCase(), v = t.replace(/\W*y\s+media.*/, ':30').replace(/\W*y\s+cuarto.*/, ':15').replace(/\D+$/, ''), noche = /noche/.test(t), tarde = noche || /p\.?\s*m|tarde/.test(t), temprano = /a\.?\s*m|madrug|ma[nñ]ana/.test(t);
    const m = v.match(/^(\d{1,2})\D+(\d{2})$/) || v.match(/^(\d{1,2})(\d{2})$/) || v.match(/^(\d{1,2})$/);
    if (!m || /menos/.test(t)) return { error: t ? 'Escribí la hora de 0 a 23, por ejemplo 06:40.' : 'Escribí la hora en que naciste.' };
    let h = +m[1]; const min = +(m[2] || 0);
    if (h < 12 && (noche ? h > 5 : tarde || (h < 4 && /medio\s*d/.test(t)))) h += 12; else if (h === 12 && (noche || (temprano && !/ma[nñ]ana/.test(t)))) h = 0;
    if (h > 23 || min > 59) return { error: 'Escribí la hora de 0 a 23, por ejemplo 18:30.' };
    return { h, min };
  }

  /* ---------- Ciudad: lista que filtra mientras se escribe ---------- */

  const lista = $('#lugares');
  const plano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  let LUGARES = null, opciones = [], marcada = -1, elegido = null, cargando = null;

  /* La lista (21 KB comprimida) se pide recién cuando alguien va a usarla */
  function cargar() {
    return cargando || (cargando = new Promise((listo, falla) => {
      const s = document.createElement('script');
      s.src = new URL('lugares.js', document.querySelector('script[src*="natal.js"]').src).href;
      s.onload = () => {
        const { husos, datos, barrios } = global.LUGARES, lugar = (nombre, zona, lat, lon, huso, barrio = false) => {
          const argentina = /Argentina|Buenos_Aires/.test(huso), capital = /CABA/.test(zona), zonaPlana = plano(zona).replace(/[()]/g, '');
          return { nombre, zona, lat: +lat, lon: +lon, huso, barrio, argentina, clave: plano(nombre), zonaPlana, busca: ` ${plano(nombre)} ${zonaPlana}${capital ? ' buenos aires' : ''}${argentina ? ' argentina' : ''}` };
        };
        LUGARES = datos.split('\n').map(f => { const [nombre, zona, lat, lon, h] = f.split('|'); return lugar(nombre, zona, lat, lon, husos[h]); });
        const capital = LUGARES[0]; LUGARES.push(...barrios.split(',').map(b => lugar(b, capital.zona, capital.lat, capital.lon, capital.huso, true)));
        listo(LUGARES);
      };
      s.onerror = () => { cargando = null; falla(new Error('lugares')); };
      document.head.append(s);
    }));
  }
  ['focus', 'pointerenter'].forEach(e => campos.lugar.addEventListener(e, () => cargar().then(() => { if (document.activeElement === campos.lugar && campos.lugar.value && !elegido) filtrar(); }).catch(() => {}), { passive: true }));

  /* Cómo se escriben de verdad: apodos y abreviaturas */
  const APODOS = { caba: 'buenos aires', 'c.a.b.a': 'buenos aires', 'c.a.b.a.': 'buenos aires', capital: 'buenos aires', 'capital federal': 'buenos aires', 'cap. fed.': 'buenos aires', 'cap fed': 'buenos aires', 'ciudad de buenos aires': 'buenos aires', 'ciudad autonoma de buenos aires': 'buenos aires', 'ciudad autonoma': 'buenos aires', bsas: 'buenos aires', 'bs as': 'buenos aires', 'bs. as.': 'buenos aires', 'bs.as.': 'buenos aires', mdq: 'mar del plata', 'gregorio de laferrere': 'laferrere', 'boulogne sur mer': 'boulogne', 'new york': 'nueva york', london: 'londres', 'sao paulo': 'san pablo', 'mexico df': 'ciudad de mexico' };
  const CORTES = [[/\bsta\.?\s/g, 'santa '], [/\bsto\.?\s/g, 'santo '], [/\bgral\.?\s/g, 'general '], [/\bcnel\.?\s/g, 'coronel '], [/\bpte\.?\s/g, 'presidente '], [/\bing\.?\s/g, 'ingeniero ']];
  const partir = texto => CORTES.reduce((t, [a, b]) => t.replace(a, b), plano(texto)).split(/\s*[,()/]\s*|\s+-\s+/).filter(Boolean);
  const nombreDe = q => APODOS[q] || q.replace(/ capital$/, '');

  function buscar(texto) {
    const [primera, ...resto] = partir(texto), q = primera && nombreDe(primera), zona = resto.filter(p => !APODOS[p]);
    if (!q) return LUGARES.slice(0, 6);
    const palabras = q.split(/\s+/).filter(w => !/^(de|del|la|el|los|las)$/.test(w)), igual = [], empieza = [], barrio = [], contiene = [], enZona = [], sueltas = [];
    for (const l of LUGARES) {
      if (zona.some(p => !l.busca.includes(p))) continue;
      if (l.clave === q) (l.barrio ? barrio : igual).push(l);
      else if (l.clave.startsWith(q)) (l.barrio ? contiene : empieza).push(l);
      else if (l.clave.includes(' ' + q)) contiene.push(l);
      else if (!l.barrio && q.length > 2 && ` ${l.zonaPlana}`.includes(' ' + q)) enZona.push(l);
      else if (palabras.length > 1 && palabras.every(w => l.busca.includes(' ' + w))) sueltas.push(l);
    }
    /* Palermo, para quien escribe desde acá, es el barrio; San Nicolás, en cambio, es la ciudad */
    const hay = [...igual, ...empieza].some(l => l.argentina), lista = [...(hay ? [igual, empieza, barrio] : [barrio, igual, empieza]), contiene, enZona, sueltas].flat();
    return lista.length || !/^ciudad de /.test(q) ? lista.slice(0, 7) : buscar(q.slice(10));
  }
  /** Sin elegir de la lista, solo se toma sola una coincidencia que no deja dudas. */
  function clara(texto) {
    const r = buscar(texto), q = nombreDe(partir(texto)[0] || ''), iguales = r.filter(l => l.clave === q), propias = iguales.filter(l => l.argentina);
    if (r.length === 1) return r[0];
    if (!iguales.length && /^ciudad de /.test(q)) return clara(q.slice(10));
    const [una, otra] = propias.length ? propias : iguales;
    if (!una || otra || una.barrio) return null;
    if (una.argentina) return iguales.length === 1 || LUGARES.indexOf(una) < 200 ? una : null;      // Córdoba sí; Lima, que también es la de Perú, no
    return r.some(l => l.argentina && l.clave.startsWith(q)) ? null : una;
  }
  const rotulo = l => `${l.nombre}, ${l.zona}`;
  function cerrar() { lista.hidden = true; marcada = -1; campos.lugar.setAttribute('aria-expanded', 'false'); campos.lugar.removeAttribute('aria-activedescendant'); }
  function marcar(i) {
    marcada = i;
    [...lista.children].forEach((li, j) => { li.setAttribute('aria-selected', j === i); if (j === i) li.scrollIntoView({ block: 'nearest' }); });
    if (i >= 0) campos.lugar.setAttribute('aria-activedescendant', `lugar-${i}`); else campos.lugar.removeAttribute('aria-activedescendant');
  }
  function filtrar() {
    if (!LUGARES || document.activeElement !== campos.lugar) return;       // con la red lenta, llegaba cuando la persona ya estaba en otra cosa
    opciones = buscar(campos.lugar.value);
    if (!opciones.length && campos.lugar.hasAttribute('aria-invalid')) return cerrar();   // el aviso ya está debajo del campo
    lista.replaceChildren(...(opciones.length ? opciones.map((l, i) => {
      const li = document.createElement('li'), z = document.createElement('span');
      li.id = `lugar-${i}`; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false');
      z.textContent = l.zona; li.append(l.nombre, z);
      return li;
    }) : [Object.assign(document.createElement('li'), { className: 'lugares__vacio', textContent: 'No la encontramos. Probá con la ciudad grande más cercana.' })]));
    lista.hidden = false;
    campos.lugar.setAttribute('aria-expanded', 'true');
    marcar(-1);
    lista.scrollIntoView({ block: 'nearest', behavior: 'instant' });       // en una ventana baja, la lista quedaba debajo del borde
  }
  function elegir(l) { elegido = l; campos.lugar.value = rotulo(l); limpiarError('lugar'); cerrar(); }

  campos.lugar.addEventListener('input', () => { elegido = null; limpiarError('lugar'); cargar().then(filtrar).catch(() => {}); });
  campos.lugar.addEventListener('click', () => { if (lista.hidden && !elegido) cargar().then(filtrar).catch(() => {}); });
  campos.lugar.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (lista.hidden) return void cargar().then(filtrar).catch(() => {});
      if (opciones.length) marcar((marcada + (e.key === 'ArrowDown' ? 1 : -1) + opciones.length + (marcada < 0 && e.key === 'ArrowUp' ? 1 : 0)) % opciones.length);
    } else if (e.key === 'Enter' && !lista.hidden && opciones.length) { e.preventDefault(); elegir(opciones[Math.max(marcada, 0)]); }
    else if (e.key === 'Tab' && !lista.hidden) { if (marcada >= 0) elegir(opciones[marcada]); else cerrar(); }
    else if (e.key === 'Escape' && !lista.hidden) { e.preventDefault(); cerrar(); }
  });
  lista.addEventListener('pointerdown', e => { if (opciones.length) e.preventDefault(); });        // no quitar el foco al tocar una opción
  lista.addEventListener('click', e => { const li = e.target.closest('[role="option"]'); if (li) elegir(opciones[[...lista.children].indexOf(li)]); });
  document.addEventListener('pointerdown', e => { if (!lista.hidden && !e.target.closest('.campo--lugar')) cerrar(); });   // tocar afuera la cierra aunque el campo siga con el foco
  campos.lugar.addEventListener('blur', () => {
    if (!elegido && LUGARES && campos.lugar.value.trim()) { const l = clara(campos.lugar.value); if (l) elegir(l); }
    cerrar();
  });

  /* ---------- Errores ---------- */

  function limpiarError(k) { const p = $(`#error-${k}`); p.hidden = true; p.textContent = ''; campos[k].removeAttribute('aria-invalid'); }
  function error(k, texto) { const p = $(`#error-${k}`); p.textContent = texto; p.hidden = false; campos[k].setAttribute('aria-invalid', 'true'); }
  Object.keys(campos).forEach(k => campos[k].addEventListener('input', () => limpiarError(k)));

  /* ---------- Calcular y responder ---------- */

  const pregunta = $('[data-pregunta]'), respuesta = $('[data-respuesta]'), lectura = $('[data-lectura]'), formulario = $('[data-formulario]');
  const escribir = [...document.querySelectorAll('[data-escribir], .cabecera__lado .boton, .cabecera__wa, #menu a[href*="wa.me"], [data-fijo]')], base = escribir.map(a => a.href);
  let veces = 0, ocupado = false;

  formulario.addEventListener('submit', async e => {
    e.preventDefault();
    if (ocupado || girando) return;                                        // Enter dos veces seguidas no calcula dos veces
    ocupado = true;
    try { await cargar(); } catch { return error('lugar', 'No pudimos cargar las ciudades. Revisá tu conexión y probá de nuevo.'); } finally { ocupado = false; }
    if (!elegido && campos.lugar.value.trim()) { const l = clara(campos.lugar.value); if (l) elegir(l); }
    const f = leerFecha(campos.fecha.value), h = leerHora(campos.hora.value);
    ['fecha', 'hora', 'lugar'].forEach(limpiarError); cerrar();
    if (f.error) error('fecha', f.error);
    if (h.error) error('hora', h.error);
    if (!campos.hora.value.trim()) $('#error-hora').append(' ', Object.assign(document.createElement('a'), { href: '#sin-hora', textContent: '¿No la sabés?' }));
    if (!elegido) error('lugar', !campos.lugar.value.trim() ? 'Escribí la ciudad donde naciste.' : buscar(campos.lugar.value).length ? 'Elegí una ciudad de la lista.' : 'No la encontramos. Probá con la ciudad grande más cercana.');
    const mal = Object.values(campos).find(c => c.getAttribute('aria-invalid'));
    if (mal) { mal.focus(); if (mal === campos.lugar && mal.value.trim()) filtrar(); return; }

    const lugar = elegido, posibles = C.instantes(f.anio, f.mes, f.dia, h.h, h.min, lugar.huso), [c, otro] = posibles.map(ms => enElCielo(ms, lugar.lat, lugar.lon));
    responder(c, { partes: f, reloj: avisoDeReloj(posibles.salteada, c, otro), fecha: `${dos(f.dia)}/${dos(f.mes)}/${f.anio}`, hora: `${dos(h.h)}:${dos(h.min)}`, lugar: rotulo(lugar) });
  });

  /** Las noches de cambio de horario hay una hora que no existió o que ocurrió dos veces. */
  function avisoDeReloj(salteada, c, otro) {
    if (salteada) return 'Esa noche se adelantó el reloj y esa hora no existió, así que conviene revisar el dato.';
    const segundo = otro && C.enSigno(otro.mc).nombre;
    return segundo && segundo !== C.enSigno(c.mc).nombre ? `Esa noche se atrasó el reloj y esa hora ocurrió dos veces. Tomamos la primera; con la segunda, tu Medio Cielo estaría en ${segundo}.` : '';
  }

  function responder(c, datos) {
    const s = C.enSigno(c.mc), clave = CLAVES[s.indice];
    const limite = Math.min(s.dentro, 30 - s.dentro) < 1;
    const vecino = C.SIGNOS[(s.indice + (s.dentro < 15 ? 11 : 1)) % 12];
    $('[data-nombre]').textContent = s.nombre;
    $('[data-grado]').textContent = `Tu Medio Cielo está a ${s.grado}° de`;
    $('[data-texto]').textContent = LECTURAS[clave];
    const aviso = $('[data-limite]');
    aviso.textContent = datos.reloj || (limite ? `Está justo en el límite con ${vecino}: unos minutos de diferencia en la hora cambian el signo, así que conviene confirmarla.` : '');
    aviso.hidden = !aviso.textContent;
    $('[data-otros]').replaceChildren(...[['Sol', c.cuerpos.sol], ['Luna', c.cuerpos.luna], ['Ascendente', c.asc]].map(([n, l]) => {
      const d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = n; dd.textContent = C.enSigno(l).nombre; d.append(dt, dd); return d;
    }));
    $('[data-resumen]').textContent = `${datos.fecha}, ${datos.hora} h, ${datos.lugar}.`;
    const mensaje = `Hola, Sabri y Romi. Vengo de la web de MedioCielo. Calculé mi Medio Cielo y está en ${s.nombre}. Nací el ${datos.fecha} a las ${datos.hora} en ${datos.lugar}. Quiero saber más sobre mi carta.`;
    escribir.forEach(a => { a.href = `https://wa.me/5491161604359?text=${encodeURIComponent(mensaje)}`; });
    compartir.dataset.texto = `Mi Medio Cielo está en ${s.nombre}. ¿Y el tuyo?`;

    const primera = !veces++;
    raiz.classList.add('natal--gira');
    const arriba = raiz.getBoundingClientRect().top;
    if (arriba < -40 || arriba > 140) { if (global.Vida) global.Vida.llevar(raiz, quieta()); else raiz.scrollIntoView({ block: 'start', behavior: 'instant' }); }
    girarHacia(c, primera ? 2900 : 1700, datos.partes, () => {          // la respuesta entra cuando el cielo ya frena
      pregunta.hidden = true; formulario.hidden = true; respuesta.hidden = false; lectura.hidden = false;
      raiz.classList.remove('natal--gira'); raiz.classList.add('natal--listo');
      respuesta.focus({ preventScroll: true });
      $('[data-aviso]').textContent = `Tu Medio Cielo está en ${s.nombre}, a ${s.grado} grados.`;
    });
  }

  $('[data-cambiar]').addEventListener('click', () => {
    pregunta.hidden = false; formulario.hidden = false; respuesta.hidden = true; lectura.hidden = true;
    raiz.classList.remove('natal--listo');
    escribir.forEach((a, i) => { a.href = base[i]; });
    campos.fecha.focus();
  });

  const compartir = $('[data-compartir]');
  if (navigator.share) {
    compartir.hidden = false;
    compartir.addEventListener('click', () => navigator.share({ title: 'MedioCielo', text: compartir.dataset.texto, url: location.href.split('#')[0] }).catch(() => {}));
  }
})(globalThis);
