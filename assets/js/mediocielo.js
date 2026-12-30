/*
 * mediocielo.js · todo lo que se mueve y se calcula en el sitio, en un solo archivo: así baja de una vez.
 *
 * Está en partes. Para ir a una, buscá su nombre en mayúsculas:
 *   CIELO        las posiciones de los astros, el Ascendente y el Medio Cielo
 *   ESTRELLAS    el catálogo de estrellas
 *   FIRMAMENTO   el cielo de esta noche, como fondo
 *   LUNA         la Luna con la fase del día
 *   PULSO        las estrellas que titilan, y el reloj que las mueve
 *   RUEDA        la rueda zodiacal en hora
 *   SITIO        el menú, el botón de WhatsApp y los detalles comunes
 *   NUBES        las nubes
 *   VIDA         lo que se mueve con el scroll y con el mouse
 *
 * Los talleres y Tu Medio Cielo suman lo suyo: talleres.js y natal.js.
 */

/** Cada parte corre por su cuenta: si una falla, las demás siguen. */
const parte = f => { try { f(globalThis); } catch (e) { console.error(e); } };

/** Las que mueven algo esperan al primer cuadro: primero aparece la página y después se anima. Pero no más de un instante: si la placa de video está
    ocupada, ese cuadro tarda, y mientras tanto el procesador puede ir adelantando. Van de a una, para que no se trabe. */
const luego = (() => {
  const cola = [], { port1, port2 } = new MessageChannel(), sigue = () => port2.postMessage(0); let empezo = false;
  const empezar = () => { if (!empezo) { empezo = true; sigue(); } };
  port1.onmessage = () => { parte(cola.shift()); if (cola.length) sigue(); else port1.close(); };
  if (document.prerendering || document.hidden) empezar(); else { requestAnimationFrame(empezar); setTimeout(empezar, 60); }
  return f => cola.push(f);
})();

/*
 * CIELO · el cielo de un momento y un lugar. Sin dependencias.
 *
 * Da longitudes eclípticas geocéntricas aparentes (zodíaco tropical), Ascendente y Medio Cielo,
 * y convierte una hora de reloj en instante real con la historia de husos y horarios de verano.
 *
 * Precisión medida contra una efeméride de referencia entre 1920 y 2050:
 * Medio Cielo y Ascendente 0,01'; Sol 0,6'; Luna 0,4'; planetas por debajo de 1,7'.
 *
 * Métodos: J. Meeus, Astronomical Algorithms (Sol, Luna, tiempo sidéreo, nutación);
 * E. M. Standish, JPL, Keplerian Elements for Approximate Positions of the Major Planets.
 */
parte(global => {
  'use strict';

  const RAD = Math.PI / 180;
  const sin = g => Math.sin(g * RAD);
  const cos = g => Math.cos(g * RAD);
  const tan = g => Math.tan(g * RAD);
  const atan2 = (y, x) => Math.atan2(y, x) / RAD;
  const vuelta = g => ((g % 360) + 360) % 360;

  /* ---------- Tiempo ---------- */

  /** Diferencia TT - UT en segundos (Espenak y Meeus), suficiente entre 1900 y 2100. */
  function deltaT(anio) {
    const y = anio;
    if (y < 1920) { const t = y - 1900; return -2.79 + t * (1.494119 + t * (-0.0598939 + t * (0.0061966 - 0.000197 * t))); }
    if (y < 1941) { const t = y - 1920; return 21.20 + t * (0.84493 + t * (-0.0761 + 0.0020936 * t)); }
    if (y < 1961) { const t = y - 1950; return 29.07 + t * (0.407 + t * (-1 / 233 + t / 2547)); }
    if (y < 1986) { const t = y - 1975; return 45.45 + t * (1.067 + t * (-1 / 260 - t / 718)); }
    if (y < 2005) { const t = y - 2000; return 63.86 + t * (0.3345 + t * (-0.060374 + t * (0.0017275 + t * (0.000651814 + 0.00002373599 * t)))); }
    if (y < 2015) return 64.7 + (y - 2005) * 0.33;
    return 67.9 + (y - 2015) * 0.14;
  }

  function tiempos(ms) {
    const jd = ms / 864e5 + 2440587.5;
    const anio = 2000 + (jd - 2451545) / 365.25;
    const tUT = (jd - 2451545) / 36525;
    const T = tUT + deltaT(anio) / 86400 / 36525;
    return { jd, tUT, T };
  }

  /** Nutación (términos principales) y oblicuidad verdadera, en grados. */
  function nutacion(T) {
    const om = 125.04452 - 1934.136261 * T;
    const L = 280.4665 + 36000.7698 * T;
    const Lm = 218.3165 + 481267.8813 * T;
    const dpsi = (-17.20 * sin(om) - 1.32 * sin(2 * L) - 0.23 * sin(2 * Lm) + 0.21 * sin(2 * om)) / 3600;
    const deps = (9.20 * cos(om) + 0.57 * cos(2 * L) + 0.10 * cos(2 * Lm) - 0.09 * cos(2 * om)) / 3600;
    const eps = 23.4392911 - (46.8150 * T + 0.00059 * T * T - 0.001813 * T * T * T) / 3600 + deps;
    return { dpsi, eps };
  }

  /* ---------- Sol ---------- */

  function sol(T) {
    const L = 280.46646 + T * (36000.76983 + 0.0003032 * T);
    const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
    const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
    const C = (1.914602 - T * (0.004817 + 0.000014 * T)) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M);
    const lon = L + C;
    const R = 1.000001018 * (1 - e * e) / (1 + e * cos(M + C));
    // perturbaciones de Venus, Júpiter y la Luna sobre la longitud de la Tierra
    const p = 0.00134 * cos(153.23 + 22518.7541 * T) + 0.00154 * cos(216.57 + 45037.5082 * T) +
      0.002 * cos(312.69 + 32964.3577 * T) + 0.00179 * sin(350.74 + 445267.1142 * T) + 0.00178 * sin(231.19 + 20.2 * T);
    return { lon: lon + p, R, aberracion: -20.4898 / 3600 / R };
  }

  /* ---------- Luna (Meeus, cap. 47: longitud) ---------- */

  // D, M, M', F, coeficiente en millonésimas de grado
  const LUNA = [0, 0, 1, 0, 6288774, 2, 0, -1, 0, 1274027, 2, 0, 0, 0, 658314, 0, 0, 2, 0, 213618, 0, 1, 0, 0, -185116, 0, 0, 0, 2, -114332,
    2, 0, -2, 0, 58793, 2, -1, -1, 0, 57066, 2, 0, 1, 0, 53322, 2, -1, 0, 0, 45758, 0, 1, -1, 0, -40923, 1, 0, 0, 0, -34720, 0, 1, 1, 0, -30383,
    2, 0, 0, -2, 15327, 0, 0, 1, 2, -12528, 0, 0, 1, -2, 10980, 4, 0, -1, 0, 10675, 0, 0, 3, 0, 10034, 4, 0, -2, 0, 8548, 2, 1, -1, 0, -7888,
    2, 1, 0, 0, -6766, 1, 0, -1, 0, -5163, 1, 1, 0, 0, 4987, 2, -1, 1, 0, 4036, 2, 0, 2, 0, 3994, 4, 0, 0, 0, 3861, 2, 0, -3, 0, 3665,
    0, 1, -2, 0, -2689, 2, 0, -1, 2, -2602, 2, -1, -2, 0, 2390, 1, 0, 1, 0, -2348, 2, -2, 0, 0, 2236, 0, 1, 2, 0, -2120, 0, 2, 0, 0, -2069,
    2, -2, -1, 0, 2048, 2, 0, 1, -2, -1773, 2, 0, 0, 2, -1595, 4, -1, -1, 0, 1215, 0, 0, 2, 2, -1110, 3, 0, -1, 0, -892, 2, 1, 1, 0, -810,
    4, -1, -2, 0, 759, 0, 2, -1, 0, -713, 2, 2, -1, 0, -700, 2, 1, -2, 0, 691, 2, -1, 0, -2, 596, 4, 0, 1, 0, 549, 0, 0, 4, 0, 537, 4, -1, 0, 0, 520];

  function luna(T) {
    const L = 218.3164477 + T * (481267.88123421 - T * (0.0015786 - T / 538841));
    const D = 297.8501921 + T * (445267.1114034 - T * (0.0018819 - T / 545868));
    const M = 357.5291092 + T * (35999.0502909 - 0.0001536 * T);
    const Mp = 134.9633964 + T * (477198.8675055 + T * (0.0087414 + T / 69699));
    const F = 93.272095 + T * (483202.0175233 - T * (0.0036539 + T / 3526000));
    const E = 1 - T * (0.002516 + 0.0000074 * T);
    let s = 3958 * sin(119.75 + 131.849 * T) + 1962 * sin(L - F) + 318 * sin(53.09 + 479264.29 * T);
    for (let i = 0; i < LUNA.length; i += 5) {
      const m = Math.abs(LUNA[i + 1]);
      s += LUNA[i + 4] * (m ? (m === 2 ? E * E : E) : 1) * sin(LUNA[i] * D + LUNA[i + 1] * M + LUNA[i + 2] * Mp + LUNA[i + 3] * F);
    }
    return L + s / 1e6;
  }

  /* ---------- Planetas (elementos keplerianos, J2000) ---------- */

  // a, e, I, L, perihelio, nodo + variación por siglo de cada uno (1800 a 2050)
  const PLANETAS = {
    mercurio: [0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593, 0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
    venus: [0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255, 0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418],
    tierra: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0, 0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
    marte: [1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
    jupiter: [5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
    saturno: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
    urano: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503, -0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
    neptuno: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574, 0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
    pluton: [39.48211675, 0.24882730, 17.14001206, 238.92903833, 224.06891629, 110.30393684, -0.00031596, 0.00005170, 0.00004818, 145.20780515, -0.04062942, -0.01183482]
  };

  function heliocentrica(nombre, T) {
    const p = PLANETAS[nombre];
    const [a, e, I, L, w, O] = [0, 1, 2, 3, 4, 5].map(i => p[i] + p[i + 6] * T);
    let M = vuelta(L - w);
    if (M > 180) M -= 360;
    let E = M + (e / RAD) * sin(M);
    for (let i = 0; i < 8; i++) E += (M - (E - (e / RAD) * sin(E))) / (1 - e * cos(E));
    const x = a * (cos(E) - e), y = a * Math.sqrt(1 - e * e) * sin(E), o = w - O;
    const X = (cos(o) * cos(O) - sin(o) * sin(O) * cos(I)) * x + (-sin(o) * cos(O) - cos(o) * sin(O) * cos(I)) * y;
    const Y = (cos(o) * sin(O) + sin(o) * cos(O) * cos(I)) * x + (-sin(o) * sin(O) + cos(o) * cos(O) * cos(I)) * y;
    const d = perturbacion(nombre, T);
    return [X * cos(d) - Y * sin(d), X * sin(d) + Y * cos(d), sin(o) * sin(I) * x + cos(o) * sin(I) * y];
  }

  /*
   * Tirones entre planetas: corrección en longitud, en grados, ajustada por mínimos cuadrados
   * entre 1915 y 2060. Cada término es [i, j, coseno, seno] sobre i·L(a) + j·L(b).
   */
  const LMEDIA = { E: [100.46457, 35999.37245], M: [-4.55343, 19140.30268], J: [34.39644, 3034.74612775], S: [49.95424, 1222.49362201], U: [313.2381, 428.48202785] };
  const TIRONES = {
    marte: [0.00009, -0.00118, ['M', 'J', [1, -1, 0.00026, -0.00709, 1, -2, -0.0029, 0.00537, 2, -2, -0.00006, 0.00446]], ['M', 'E', [2, -1, -0.00245, -0.00282, 1, -1, 0.00008, -0.0022, 3, -2, -0.00101, -0.00177]]],
    jupiter: [-0.00357, -0.05503, ['J', 'S', [2, -2, -0.00116, 0.05505, 1, -2, -0.00639, 0.03579, 2, -3, -0.01732, 0.01308, 1, -1, 0.00015, -0.02198, 3, -3, -0.00157, 0.00501, 1, -5, 0.00465, 0.00219, 3, -4, 0.00374, -0.00202, 3, -2, -0.00087, 0.00325, 2, -4, 0.00201, -0.00144]]],
    saturno: [0.02763, 0.15261, ['J', 'S', [1, -2, 0.02296, -0.12088, 2, -4, -0.10579, -0.05816, 0, 1, -0.20332, -0.01489, 2, -2, -0.00007, -0.00934, 1, -1, 0.0074, 0.00186, 2, -3, -0.0066, 0.00655, 2, -6, -0.07768, -0.02406, 1, 0, 0.00278, 0.0009, 1, -3, -0.00694, 0.0088, 3, -3, 0.00006, -0.00205]]],
    urano: [-0.09281, -1.28276, ['U', 'S', [3, -1, -0.32688, -1.23732, 1, -1, -0.00171, -0.00628, 2, -1, 0.08305, 0.0005, 1, 1, 0.00041, 0.00127]], ['U', 'J', [1, -1, -0.00006, -0.01468, 1, 0, 0.05586, -0.02278]]]
  };

  function perturbacion(nombre, T) {
    const t = TIRONES[nombre];
    if (!t || T < -0.85 || T > 0.6) return 0;
    let d = t[0] + t[1] * T;
    for (const [a, b, c] of t.slice(2)) {
      const la = LMEDIA[a][0] + LMEDIA[a][1] * T, lb = LMEDIA[b][0] + LMEDIA[b][1] * T;
      for (let i = 0; i < c.length; i += 4) { const g = c[i] * la + c[i + 1] * lb; d += c[i + 2] * cos(g) + c[i + 3] * sin(g); }
    }
    return d;
  }
  function planeta(nombre, T) {
    const t = heliocentrica('tierra', T);
    let dt = 0, g;
    for (let i = 0; i < 3; i++) {                       // tiempo de luz
      const p = heliocentrica(nombre, T - dt);
      g = [p[0] - t[0], p[1] - t[1], p[2] - t[2]];
      dt = Math.hypot(g[0], g[1], g[2]) * 0.0057755183 / 36525;
    }
    const lon = atan2(g[1], g[0]);
    return lon + 1.3969713 * T + 0.0003086 * T * T;     // precesión J2000 -> eclíptica de la fecha
  }

  /* ---------- Ángulos ---------- */

  /** Medio Cielo y Ascendente a partir de la ascensión recta del meridiano (ramc). */
  function ejes(ramc, eps, lat) {
    return {
      mc: vuelta(atan2(sin(ramc), cos(ramc) * cos(eps))),
      asc: vuelta(atan2(cos(ramc), -(sin(ramc) * cos(eps) + tan(lat) * sin(eps))))
    };
  }

  function angulos(tUT, T, lat, lon) {
    const { dpsi, eps } = nutacion(T);
    const gmst = 280.46061837 + 360.98564736629 * (tUT * 36525) + tUT * tUT * (0.000387933 - tUT / 38710000);
    const ramc = vuelta(gmst + dpsi * cos(eps) + lon);
    return { ...ejes(ramc, eps, lat), ramc, eps, dpsi };
  }

  const CUERPOS = ['sol', 'luna', 'mercurio', 'venus', 'marte', 'jupiter', 'saturno', 'urano', 'neptuno', 'pluton'];

  /**
   * El cielo de un instante (ms UTC) visto desde lat/lon en grados (este y norte positivos).
   */
  function cielo(ms, lat, lon) {
    const { tUT, T } = tiempos(ms);
    const { mc, asc, ramc, eps, dpsi } = angulos(tUT, T, lat, lon);
    const s = sol(T);
    const cuerpos = { sol: vuelta(s.lon + s.aberracion + dpsi), luna: vuelta(luna(T) + dpsi) };
    for (const n of CUERPOS) if (!(n in cuerpos)) {
      const l = planeta(n, T);
      cuerpos[n] = vuelta(l + dpsi - 20.4898 / 3600 * cos(s.lon - l));   // con aberración anual
    }
    return { mc, asc, ramc, eps, lat, cuerpos, fase: vuelta(cuerpos.luna - cuerpos.sol) };
  }

  /* ---------- Hora de reloj a instante real ---------- */

  const formatos = {};
  function formato(tz) {
    return formatos[tz] || (formatos[tz] = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric'
    }));
  }

  /** Diferencia hora local menos UTC, en ms, vigente en ese instante. */
  function desfase(ms, tz) {
    const p = {};
    for (const x of formato(tz).formatToParts(ms)) p[x.type] = +x.value;
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
  }

  /**
   * Instantes UTC que corresponden a una hora de reloj. Normalmente uno; dos cuando el reloj se
   * atrasó y esa hora ocurrió dos veces; si la hora no existió, el instante real siguiente y `salteada`.
   */
  function instantes(anio, mes, dia, hora, minuto, tz) {
    const local = Date.UTC(anio, mes - 1, dia, hora, minuto);
    const antes = desfase(local - 864e5, tz), despues = desfase(local + 864e5, tz);
    const validos = [...new Set([antes, despues])].map(o => local - o).filter(ms => desfase(ms, tz) === local - ms).sort((a, b) => a - b);
    return validos.length ? validos : Object.assign([local - antes], { salteada: true });
  }

  /* ---------- Signos ---------- */

  const SIGNOS = ['Aries', 'Tauro', 'Géminis', 'Cáncer', 'Leo', 'Virgo', 'Libra', 'Escorpio', 'Sagitario', 'Capricornio', 'Acuario', 'Piscis'];

  /** Signo (0 a 11), grado entero dentro del signo y nombre. */
  function enSigno(longitud) {
    const l = vuelta(longitud), i = Math.floor(l / 30);
    return { indice: i, nombre: SIGNOS[i], grado: Math.floor(l - i * 30), dentro: l - i * 30 };
  }

  global.Cielo = { cielo, ejes, instantes, enSigno, vuelta, CUERPOS, SIGNOS };
});

/*
 * ESTRELLAS · las estrellas que se ven a simple vista desde Buenos Aires, y sus figuras.
 *
 * Fuente: Yale Bright Star Catalogue, 5.ª edición (Hoffleit y Warren, 1991; CDS V/50), dominio público.
 * 1894 estrellas hasta magnitud 5,2. Faltan las que nunca salen acá (declinación mayor que +55,4°), y las
 * que están a menos de 2' una de otra van sumadas en un solo punto, como las ve el ojo.
 *
 * DATOS lleva 5 caracteres por estrella, de más a menos brillante: un número en base 92 que junta
 * ascensión recta (0,01°), declinación (0,008°) y color B-V (0,25), J2000. ESCALONES dice cuántas
 * hay en cada décima de magnitud desde -1,5. FIGURAS son trazos: índices en ese mismo orden.
 */
parte(global => {
  'use strict';

  const DATOS = "<sThp;Rx@w[2xe[Y^S4mjAHex7+$s&77lHS@Ajm!)93uj9an+dXto]1RaR!-o'J;K4!<;~VIu%qb4+H,@e)@~z},4_T%[#=r=#m9IqKY8=fe7;7i@X?@&+NPR|@>Ef=;QC7p2sP8NHNoB;.tyFA84Nwnoe$0'_]!>D).9TJx568i51Y9{P@p<Gt0XC+Ov{WqD+GcI>J:fS-FHiR@o4q<$L[%k<Qd+.<rC;Kc5wDQx;RG9xi2`<!:ukQ30U#TT~L'Lnx=/$cKn96?bJP=5[#VBNw!Y)V;`fE,AMz%3GE*w<C+85fHIE~eBiS]5Ap^bag^ghT_.q(4~GAtD)?FX&|+JYZp)WD)ayZv~/{[@Xeg`A9QxcR'Sw$aO%mM;eH,PY8=0dlhs$fqK*-v=aur{E0ec.^+dq?D4-jFu_pK`_AHtrX{&,{K#B~*@e,G89x~]8bW%J9|_=PN'mgsQRE<lQ~/anXD6$}[RlTX]VgyVbad6rk|3:g5|0~&>wRTIL>z`NS3HWzSCk=[X?0(_!F.(c_?'kCa7i;{f,XFOi?iKlnhsCL#p{*?$^Dl56_j!U7{[$18Ix}AB/^rRL(ZMUQz?_oTV^^(TzV[@V.npb[u<L{^eG2wb8ruhbZ1fuby}H;f*p^tfwF&oih`0D*XkuY.FS(Y.l}/K1SbF.1zd[K24XV};M2vW=3L^s?VBOXS]}6l]ax~2_~rE_`8U$ca_w7cehY9,lJ:eJmiOCBna2z~uOGFpvNA0mxO6Bzz'3h,+<Gn_+uwCv18y*~25`iU6=?Vz8Vv/-;=X1S<l@bL>$X=RHI0e;HPSN9MiiD5Q!hhLRtrIhV$|i<W}55~Zbv!/^cD7;f2v>&g3RGzhBMF2l0c46vvdn^w`Wel9I)RCE4j%REK28oFoM<`GO9.hJgQa%LOx==OJnDJSy/H/!It0mc!0aOd'ZCae,@ROi,$:dp|n[Sr&(uv1R./75R&{V6QtK.6X+|W<H${xGXn$~[D*Km]p@#}aO%Z:c~>eme,B=0g@a]9jtTF`kft}|pC|GZt=y>D%R6<M'7?:X4PsuF6}Zq$:ycN-=)A<??bO1L@|9~KJ4lbNKDLAbN(Qr.Y'bf;!fn$Sdw=h,e)zi<eU/5}ei(CjgvjO`iAbFll9l<#zkP_D(^6^L*7W3L.o)VI39z/j41fj]7eUC@8H*C!<t=~^D^#{gF4+#9JFBKwJHV/hTT#_9W%ZiEW|f*E]:zCt]x(vG`@')wg,mI%l5ZM<mJ_A[rQQ~'yz7=!'F2j7)^[fg-JM!51:eV82E7YB41<%H9#$t2=xn4S?-#6fAL0{YBdBvjH-]$HI-tTjIkB0zJHeT,NAL>$O:_-p!ZMlr]N.;t_^STrc'G@zfTlm?ibhXxk2e80k_Rl-oV6HlwzJ~czGe%;zP>YR$9BkG(Dtif(p]g`):~t7+e1,.-q}P!0*I(J1]VLz3N5jR7=-tL91ZQo=DQqC>F-54>}#g1@_u.t@dPB/D7pZEEe:&BGL6Q.I~Vj0NFTtKP(!X+PFXV@RBf`fT{/=]Yt<?MZaOeM]rvP(^pM=4c^fRCcl.;pf.Iung(JXep4YF-pkJ~@r&2&^{:D;6%$Mz@%DF&]*.,K}*HCun/gBTs08<l^0Z+Fd1DI$h3YVtB5Z%sZ5ktZM8]L$19i)1T9{QcpA1F#DDKF(CHEO`'P+G@ATN&3r[Z')R]8p;@^:Pvq^yqt(_JBwp_eCe1go@EdhGDRbhKbQOoA})fs/AuGsj{.QtH~]ju2c0.v%K$oy/yLxz_S5q{fK!{|7p+H-v%<y/,MR61A/T$1F@db3kuZZ41%xN4Z*f86@D8=8?;am9K6>l>*~[A?Mw$&@>v!xC><[GD9|-mE2UZREh14KFbTO0J}QJ`K,$49KcP=qLe!r2LfIZ.XT5$=[cUX0_61.Bad7#}b=)5(cOu=Vf_z(ig58)lhLuK~iOY`[l,Hh,lu[|6mc^A}noMvdpQaKSr2FSBraXYBv-Vk@wg`0Fxa]Nzy>CiB}Si2V#Z>N$$a#Xm&!b0}'Dx$8*l2@>.;i/E.L%L4/;[|H1@<AK1J'{D2Sk/237G=O4^YUA4iFPY80|ky93J.O;H0ZX;o`o:=L2he>i`Ir@M&K0C=vV!DQmHKDYc&^D]X%*FH1ozH%qu/HqmO3J:eB*KI%[fMc:?mN?ldiNP-O2NaEI*R:E/ZRi~sYS('WNSFsH,Vl1S1XVTn{[<6zd[G8<P^gU_R`*QxR`-%//a)s?(a>$3CaWWOzbKgEHd1[<(gfG{Nhq9BEj78*Dm4>9Ko1=4,oGuoVr[R80s=D9!tO'yR{kmCt(o.Q`*:/P4*`0.l+i~.R.,_B,..y*u2;1AD2t<~$3*~[<3rGEf58^F^9L9^}9y8jA:yIY}<Adfj=3$*S>uY#}@PMKD@!'?sD6xe0Dt'>AES[`TE^$]QF5{NgJsTv*P*FgFQR^g+Qe]{,R1Wm8VJ8Im[@oi@!ltz*_f8Wz`g@GXaWtO[h$55Lh@G_<je4MKkQS0-kVrV'kjqyukvmTom9u7&mA4&:o`sA4p!P0bqR9bFqhTrfu]mnvy2LrfyV9_rz;qI0zMtg@|9FCT|Ysa[~wU/V&%5Ps)3y4.)!ED!,'vw<-4/5A-4exj-;-u@-Oyc6.^hO_/*.#W0N0%?3<dBf5xD0s7bOO48R_5f:0Cna=L_k|>(na<@-p8&@{}4qBo{9DD(C*aDP)*JGb&O8Hj7WtKX]9+M/F*cNPw<pNf|0yP.&aVQ?v#DR,GV]W|XzHY`DK^Y{,S8Z:Qm![(pc|[Jd8H]&g{7]Yedq^XC-(^nRaA_YG)7d-O>He_,Mnf5J$giml?xjoN;IlHXt0lKsDMoA`@]rX1Ilry~Z9sp|8ptsf{ev@>(Zx@A*8y5<<p{4,*$}alGX}dKy|$=$Ky-uSKn0o,2T1LsC<1OqLb1_,v63z94+8.bcH::OT?;pIdr>XU|H?auF7A7z<bAL`^wD(J<>K,2=$QI_:4Wf3gFW|;vVYN%ENYblB_^&i|>_w3jz`1BYe`X~tz`f-vla[.{gb?o80bOxq2b!|0tc(F8Tenh$Ijtq%bj}Q;{k?%%vl6P4To&(+Cpi*kLrUuO<tX<5Qu17)!vM%+0xEJ$Fyu7_@z8rMWz<j6rzs7a^|'/!J|0>G5&gFc$'%(tD'K`TF'U*U-)fHy&,FfD&,M]_|-OE/h-TBe1/i_ZW0_9:,0qE@S1F>&X1Z2_*2h)+,3@HKx3CDZ53zyH.4#t2=4Z[}e4`jei4iJLu4vj,-5%IB06gSX'7H!Eq9}pac;Qpa]<%;}I?!7,Z@Y@H-B5l1ZC-T'LD9dVPDI@s9D[!m:EFsdqFRsViGR4G<K'o+xKo8:4Ls#q|OQ|3FP@ZC<PSb(nQ3+oER1*>xS%k!4S/h5gTECIzTG9b)U:JRoUWc#tV:ixVX.EF,Xh#!?XhGv'Yy`)1ZDGQ)[yc4>][^w3]_[qX^v?aD`jpar`ryRFb>6V&e.-t^eNA~@eofajet[cHfN_8?fk/3'h)G[xi9=kMkLmagm=IOBr*ZRttt!&Hv?W|SvB*DLwd?_dwy>sXy?]=R{WDX~|w>6b}W'G*#.^oW#y.jE%Csn:%Mg9t%ilzN&-20b&_9hV)O/w:*:f`C+PWDl/9-Ap0L@8X1KsTy2!g,h3>|<=3Ey<O5VR'J5ct@i7#P>H86y>l8F5@P8GXhe9$Yow9]E5)9o[J?:Nab(:|Sz^;'O&><7V'|<HiRQ=2|{f=Wxr$>TEAo?$cUJATqP4Al`o=B1bvZB8CY$BUc+]B|I)YD/#?yDD>ObDgs{DGp15?InqN.M1bhqM>OQdRcU*]ULD;XY%k!5YQ^q]Z-`k9Z@7|vZenXe[qfF,!`''V_KgL}b&8ycb!2bBchadReO;:Xf,L.zgsk?~hRqyShSxu|iLsTtj|ol'kZ}3slaqczlq.wkm]en(n0b3NnDM4gnJ,$Zo[i7!q1n;6rHdGArans?t[@[,tfb~3w24@9xm#5fy4$(a|<='P|A^tE|h<}g|k|IF}8Z?R$2p/D%q{ah&3lOF'XATK-U8{v-eiPq-lOGv-zx9R/l.Ml1{Yze2F<`o4$,eY4N,3B4wKax5}oEV6);Vf6yqUp7#h:E7@NRg9>[]p9BM-S9~N?5:hSvk;k]Pr<+`=j<8)ez<lj2{='@4]>!Nc'?er$k?~djP@65L.@u55lA3|+#BEzYwBp:mUD]a$,EP4dMEm}z1F('&sG(YzsGCS4^GdW.PG~yUlIl)gUInoy4J_.T2KYE6ML9%U7Mu2prN6mwqP6ra8PIA*+QPey^UL]>,VBhRjWo`&bYrakcZr2e6!>J>O!i$@9]:iQ!]zuRF]|&>o^i[kg_/+RJaq*Ebb'/.tbD*DGepJ3bg3>Yuh*jC&hbGTxjmC|]m}4N]n/.KNoKVWvp^,V;rL.n)r`$&6swj,'t*D[JtG)Shu>auxv=O),wbFuxwol;@x4-**y&v;Vy9^=Lyt]A$z_$7n{En#L{V7H({X1;V{xtP-}n$.3}q};T~zzh:#96,V#BG&f$+V2*%]o{J*:BfL/7%ak0rOIX18A<Y29ns93PLk>6Cq`S6KRfK7sIla85:.y8IcRi8`&ov9W&R4:9>|/>t95m?Snc.@*b~H@Z]`UA6TACA^TQaDKu/<Ev1MRE~}VcFP@chGC,q6GSl2}Ga$P|HkB~uHn+b8I^DYVJWE4]L+ueILyP,lMN67$MW;/>Mzh6VN.1uMOD{/*SSX5LTN;R:UYv:8Z?hhb[9]Rl[T4j*[xFe3^+Xit^_W9@_,sJ0_^B<]_f9fv_pMR2_uhk<`-$JY`S}~ia+g$~a!!g:ax_<hayiq3b*e89fI8k>fV7[#g~*nph#9g(hKLi4hOr)Bi|XO^j->|&kN5>ulB#-Am4T0An0^bxo75-lod+;[olxa'qlmXOr{ex&stohRuF&rQx^49*xr]cKyb*BC|L@/i|~CkB~:FR4%%oH2'5)-h'VvNZ'dU$J*#(6&*B7FP*zLMd,>ud|-KKe6.IN@`.O(ar0E;o:0E+7L0LN$`1x<(R2@cGt3<c3$4%R@.4P'fU4p$Bq5al^F5o_aC6LTf@6R(s:7FD&G7Mjq27UWIp8(Au48H~Wt9I_UM9[YTL:FHVv<ZvOi=O=B{=U,z!>fEkk>~AZ$?k4z|@;!0V@vWmBAfV/:BES>8BJ}+^BU8K}Bx4jFDIY1xE:*^HEpmcfFqz5#F|'N`G8;G;Gy^$;IAPAKJ|^J/K)4uXK:A-*Kkps-Kky%bLiH.2M;!d=OP?QNOdzN&P#ia`P8/UVQ&R!KQ:[ePR?,=$SOr~+ScU.ESuFRzSy!DBU6`l@Uy+(uU}xHUVq[c[W$<D[WI3c-Wkkx^X.9eCX6D^~XPGu#^~4rl_$JXn_1Ew.`R.=p`eGm[`nup>cP6&>chYzpe5L#%e;qB6g|bxEh=~d5i.Ev+iO?R>io{~rj`nsJjltg/mPi)?moZLzn@9m>o;][0oD}@)qu#<Ir~e`OsM-k`sULDPt.rXyt[6cluom%~usn>yv1>+>v4NK@wQ~zjwR0Q`xw%G@z*!nV{Gilb{i:u-}:Qj8}E'R7}U:y+~nH[u#,Ih'#xzy*$k.rO%#UV4%bM%D%nmvt&FSx4(*16L(Z.WZ(i,RR*OI1.*S~K%+6(O1+R&@D,d]$Z-4X]r-5yk6-WgV$-t]ox-x$R4/Qg@a/bfFv/fKie379<s3rdYy4<k$-5bTnr618WS6:2{=6jqri7&MD57<Dt$8:$F68^04q9Qo'F9rSwp:^U[I<P~qf<Q@p?=$;zD=Ht^[>F!~I>hbi<>t9ss@BI9MAQYYAAa'`HB4yeDB8'hPBFIBCBRI(>C$zJjC+QTbD=:dOFS(&WFgrVNFl,+hFnog2Ge{$RH.<xjH?J^XJX5(:JgEGAK<H|zKK`'#Kd{2*L$E<8L/IT6M4-g%NE6}3NeAmlO*zj4RIbI@RR_m^Ra),.S6)5jS7cwvTLcPKTgT;FU;{c(Uk=%RUy;Q/VW'+kW6-acY<W'<Y?R+jYaGG[Yl3!6Y|%x]Z-x07ZL'G][I]9/![F$F!e=KU]>:2n_5Xs2_g~16_h5Zv`Lo^Z`Ox0z`t,E>aNhL*ae.n@b8l$VbFzafcLj,]d6:Q.e9f/4eU(t{f0D=jfe5:<g<brNgBki{g{76Bh2RKLiYGQ5js>bCjw603kJZ=8k[k-?l#6SLlp1{doW?i`or@L$pOVr=p[<jIpj,fbpzyyzqNsstqvSQor+mwTrh{'zs&ArTsgl]-svcHWtktRjw_s_Nx>*mCx_luZy*)!ny:Pn~yH<tcy{uDR{XtQ6}lAs}~r6J!#=avo#eG.J%ja9U&.3&Z'd<t4'p0;&(:r~w(N'&_)J%K(*L]E>+LpZ7+hBog,@aKp,nzIv,z~+2-DHy#.KB!u/LFLJ/`SIp3$o<<39l8-3JiPE3]-~b3cziP4DR,w5RVd^6-@MH6:1(H7$g~s7G&987x1#<8l<{F8s?Da9=^~f9@wxV9UiB*:?YA';;g5';XP`^<M3tX=`f$>>)NSE>Nv{8>W6.`>`NO`?f&Mu@,>j$@@t`$@H+Un@ihBFA]!55As~p5Cvbq.D4YC~D@DIRDokRlE5Ix%E=o!#FOF'[H3wkXHz42-H~4gNIt!rTK>V,iK@MzrKc(.EKk(kxL?Gc@MP&)ROhu}kP&raqP.)fIPM=a*P{+p`S_H`;S_iXRT7&g|T=$DMTFH<0ToUCUTr2{VU&bH~UXSl%UbSF^UeIlfUvl!*V~@c:W~#OJYB%msYmH/mYvP,}Z+(1NZ/!ox[?%X`[RcBV[XY?B[v#C.!TR'~!yxeL]Hq&.]ZIr{^%'XB`4loF`S?{va)tbaa2R*~ae37~b.[`tbOVLxbk5pRdL>M/dOJLWfw,U&giVZcgoKR]i?-OXjh-91jli[qkE?q:kcxu&keDzzkm#(&llA/pn'a`Yn]2:2ni>,|oCxp3oE@QFp,qq[p8}j6qSZQCq}5N%r&<ITrQ4:_r^o[wrl,-:rnyGxub;XSwz/_(ymB>mz)t!>z6VE-z!@%Jzo([,|;K1m|q3?b}yW!<~si_r~ugFf#0ewZ#_q?P'BfL_'lu$Q)B}Dx)Q?}q)V^Jh)jTqd*mu?&+*hJ;+;a!B+s[n,,.OW1.IT!C.Uz,|/Szfg/e,yl/re{H0=R;r14mh!15!CL2Hr_x3!s?S40A.S42`pk4m[~V5T..r6>E@86NkBh6Y'}~6]Mwi70:WM7K=2g7[wif7eB_$7fUdL7g5@y8i`Ry9`$:j9c!Oe9xnKs:-&/f:58V6:NDF*:d2z=:i#K0:~mjf;&q3.<gIR>=8TB'=9-zj=Wy?'=Xn`G>#v@?>a<H[>u]^0?$M}!?9G)V?@goB?MI&0?etD}?}@5H@hh|NA1r-FA9#nQBQQT|CTH0NCs3ehD6Pq8ErmpKF4mz3GSXGLGZmr2G`H?aGrD*tJk+Z6KIsk>Lsf$AM5>6KN[*R>N])B@NxrEvO6J@bO:3~'OxHvyPB8grQ=3XXR%PQFR&LAoR4smMR<{V-R]6v*R`Or?Rd$-3SrQ2<UFxFdUXV}PV!|$;VdJI#W&E6&WN9~kWO-d4W~t0ZXJ5Y>YJRxfZKih0!$h`b]tifX]{9'o^L[M?^Qk.|_'Q7L_t.5N`2Vn%`<R;X`Gv^R`S,7saG5HIb/fbhb{UMic[U*-d:vl@dB;sYe=]6`eA6e:eKAOYg<Cl|gv}*WhHUZuhIp]jhLLEVhe:<jhfRS;i;[w1i~{-Bjc'#4jot:pkP95BkuOY_lxVD>m-fbfmBd/FmIK0]mi54In$;Ehn1[n(niq9znx]7#o&V>Io)+]|oQLnlovl-OpUFd}pVo]CqV&Dzr+nC6roihks.(z(t@D?Ct^G$fuo5$5vR>SDv^qM(wp%f<x`z!8ydB?szv3=)|BG/.}>Y'>}`n}E~)Xmk~+](!~m@x*#-zHh#x5yE$F{0E$kw9Q%+<z.%?L&Z%C4U9&,VeL&.nsf'h:0r(eT,,)EHBf*>|HD*Pbt^*j6B@+D1w(,LrV9.@i5p.egjx/?_]./zL-w0I&]~0K@Az1XDt^1]l+21_w~|1wk@h3qS?v4>AA94R.w54o?Mo4soir5$0Ct5Z~?w6YJwt6dzF$701i87USnM7eUWv7p;WT7x2q`8IcJz9Ba0f:6OLN:KQ:?:UDBr:^=)S:h%ZM;.+.};jQQ:</t5n=%tji=3M94=e>fd=s[(q>(1g0>R/'k>bCT2?#^Js?$6Vz?7mUl?8?5k?=;},?QU?:?c(z+@$CzJ@5ji.@Bg/@@W*se@q3kd@r#<MA.!m*AOL{|AYoDEA}/ttB*L,vBS,<xBnlmABy=pBC?WZLCIBeiD1*(eDt:/gF*n.pFT)!qG2B=@GSX1zG^(JxG^dXHH(_GHHYGqUHa9I6HpBdrI2g*^Id_>&K:6%HKD#U>KP%DcKTj@BK]Z+QL+A7~Lg)YdM-oHcM5nBYMc$:?N]{WbN^&G,N|k6PO3@l%P;:T[R#DX8R@7hXS;E*uS{FQ&Ut|rDVI@EkVO:+KVbQ@|YM>#5YZ2h,Yu=;&Z)[8HZ4VP%!;R6t]VJc`]dGZ`^e~:[_gxJi`$fXS`FdiJa$6x_a<rO<c=U_^dO:~Hdh0l3dno5PeNrg|eb%Spg:vDGhCzt5hNTGehT]^yi?r-CiC3lCiGQ]6iRv}Di}.6,j$ZO@j6=4hjid0ikMv&)k]H;}kd!all9q~Dl}~ZYm;'q:n';|AnH|($nRg%to&(z;o(p76oeT>/ogdAzo{mpFp)x*3qlal^r/@YUr4[Khr4ad-rf7w<rx)}gu~Hg$v&8f]vBCR{vqt.vvr~H2wb(0XxC$m>xX,{`xaDs4z-U8.{>Ct?{CH,%{f{<t|5yPo|CA'G|J^*K|Z]AK}ujs]~M,8P~OEho~u,.G$C=jZ$ET,:$m/;*$yO,c%:3p|&5Ym!'DGIe'U'&e'|9]`,+][t,,a{1,7[J6,dz8&-TC(u.<z#I/b=Q|2h%e|3GSaB3pA:m5X=m,5o4!E6^&`I6vED>84v?o8c/.N9+y%39HWr$:yMCP;f=)_;~cjo<N;FL<`h5*<oS*!=md,.=z;51=|uL>>*J*E>,'>H?Dibq@[@ac@lp7C@~[AAA.p-IARgK{A](UmB!z$-C$d>yC=.]LD0iG4D5{[PD8,+NDKnpSD|!5`E?Y|sEI/5AEL2S(EM:RhJ3].[L,?-0M[S8HN:C)dNkoC`O3VH0OR,s-OXb3@O``i5PemCXQ6_8&QO<W;RG4IIRT;GUT![W0U@/6+U}+{lWmc/zX?BgEXU];l[t,Cr!4cZM!j}N@!n)y*!us+O]Q=wG^.P7Q^?1?%^a6e0^bD&U_d`JTafo#Qb<PVQc8flLf{=;egU:&Kj&PB_j,Z]>k#F+|kAq|Nl5~b`laV^2m;3iVmG[VymJalFmNcl$n0=f&n?;`Jo](#tpU3+7p!b4~po&A%r0zS&r?tA^s40|_siY1JslaS+ssSp#txIM^v./F7yR7(tz^E``{stKU|X#MA~0dk[~HfhD";

  const ESCALONES = [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 2, 2, 0, 0, 1, 2, 1, 1, 1, 1, 2, 1, 1, 2, 1, 1, 4, 5, 3, 9, 7, 9, 7, 8, 7, 6, 12, 12, 19, 22, 24, 16, 16, 21, 23, 29, 37, 38, 45, 60, 56, 61, 49, 86, 88, 99, 88, 123, 146, 149, 173, 192, 123];

  const FIGURAS = {
    'Cruz del Sur': [[11, 24], [18, 118]],
    Centauro: [[2, 10, 24]],
    'Orión': [[5, 60, 27, 34, 53, 5], [60, 22, 235, 9, 34], [22, 193], [1009, 729, 193, 327, 328], [9, 532, 823, 736]],
    'Can Mayor': [[45, 0, 160, 32, 82], [32, 21], [0, 744, 534]],
    Carina: [[1, 29, 216, 117, 67, 37, 1]],
    Escorpio: [[84, 72, 142], [72, 143, 15, 125, 73, 186, 311, 221, 40, 171, 78, 25, 108]],
    Aries: [[462, 87, 44, 286]],
    Tauro: [[157, 13, 233, 326, 360, 257, 26], [326, 256, 323]],
    'Géminis': [[23, 745, 159, 136, 212], [159, 587], [16, 535, 260, 366, 36], [260, 294, 236], [745, 367, 535]],
    'Cáncer': [[425, 1033, 423, 663], [423, 262]],
    Leo: [[161, 428, 239, 68, 265, 20, 218, 54, 91, 68], [91, 218]],
    Virgo: [[486, 303, 435, 139, 761, 14], [139, 241, 120], [139, 242, 682, 337], [242, 550, 442]],
    Libra: [[220, 122, 96, 443, 122], [443, 309, 340]],
    Sagitario: [[41, 172, 109, 41, 98, 227, 49, 204, 129, 109, 204, 98]],
    Capricornio: [[315, 190, 568, 569, 350, 1097, 149, 351, 570, 315]],
    Acuario: [[395, 148, 175, 398, 352, 511], [352, 1103, 175, 620, 353, 625, 796, 228, 513, 353]],
    Piscis: [[804, 1118, 991, 804], [991, 283, 631, 405, 720, 628, 718, 516, 576, 711, 355, 1402, 897, 576]]
  };

  /** Abre el paquete: dirección de cada estrella (vector unitario ecuatorial J2000), magnitud y color B-V. */
  function abrir() {
    const n = DATOS.length / 5, RAD = Math.PI / 180;
    const vectores = new Float32Array(n * 3), magnitud = new Float32Array(n), color = new Float32Array(n);
    let escalon = 0, quedan = ESCALONES[0];
    for (let i = 0; i < n; i++) {
      let v = 0;
      for (let j = i * 5; j < i * 5 + 5; j++) { const c = DATOS.charCodeAt(j); v = v * 92 + (c === 33 ? 92 : c) - 35; }   // el signo ! reemplaza a la barra invertida
      const bv = v % 10, resto = (v - bv) / 10, d = resto % 18300;
      const ar = (resto - d) / 18300 / 100 * RAD, dec = (d / 125 - 90) * RAD;
      while (!quedan) quedan = ESCALONES[++escalon];
      quedan--;
      vectores.set([Math.cos(dec) * Math.cos(ar), Math.cos(dec) * Math.sin(ar), Math.sin(dec)], i * 3);
      magnitud[i] = escalon / 10 - 1.5;
      color[i] = bv * 0.25 - 0.3;
    }
    return { n, vectores, magnitud, color };
  }

  global.ESTRELLAS = { FIGURAS, abrir };
});

/*
 * FIRMAMENTO · el cielo de esta noche sobre Buenos Aires, como fondo.
 *
 * Estrellas reales hasta magnitud 5,2 en proyección estereográfica, mirando al sur. El encuadre se
 * elige solo: la Cruz del Sur siempre a la vista, Orión o Escorpio cuando están sobre el horizonte,
 * y las figuras lejos del texto. Debajo de esa magnitud hay polvo sintético, más denso donde de
 * verdad pasa la Vía Láctea. Detrás de cada renglón de la primera pantalla el cielo se apaga, para
 * que ninguna estrella parezca un punto de la frase. Se dibuja una vez y queda quieto.
 *
 * Salen dos cielos, opacos y con su degradado: el de la llegada, con esos claros, y el de donde se lee, más hondo y con
 * todas las estrellas. Las que titilan van aparte, encima («pulso»). Se escriben punto por punto: con las órdenes de un
 * <canvas> el mismo dibujo lleva varias veces más, con placa de video o sin ella.
 */
parte(global => {
  'use strict';

  const RAD = Math.PI / 180, LAT = -34.6037, LON = -58.3816;
  const { FIGURAS, abrir } = global.ESTRELLAS;
  const DIBUJADAS = ['Cruz del Sur', 'Centauro', 'Orión', 'Escorpio', 'Can Mayor'];

  /* El fondo de cada cielo, de arriba abajo; el primero es el mismo degradado de .cielo en el CSS */
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const NOCHE = [[0, '#070b20'], [0.32, '#0c1333'], [0.66, '#171d49'], [1, '#262c61']].map(([t, c]) => [t, rgb(c)]), HONDO = [[0, '#06091a'], [0.32, '#090e26'], [0.55, '#0b112f'], [0.66, '#0d1334'], [1, '#141a42']].map(([t, c]) => [t, rgb(c)]);
  const POLVO = rgb('#c9cff5');

  /* Plano de la galaxia en ejes ecuatoriales J2000 */
  const GALAXIA = [[-0.0548756, 0.4941094, -0.8676661], [-0.8734371, -0.4448296, -0.1980764], [-0.4838350, 0.7469822, 0.4559838]];

  const rotar = (m, i, j, g) => {
    const c = Math.cos(g), s = Math.sin(g);
    for (let k = 0; k < 3; k++) { const a = m[i][k], b = m[j][k]; m[i][k] = a * c - b * s; m[j][k] = a * s + b * c; }
  };
  const aplicar = (m, v, i = 0) => m.map(f => f[0] * v[i] + f[1] * v[i + 1] + f[2] * v[i + 2]);
  const promedio = l => l.reduce((t, p) => t + p, 0) / l.length;
  const largo = (x, y) => Math.sqrt(x * x + y * y);
  const aSegmento = (x, y, [a, b, c, d]) => { const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1))); return largo(x - a - t * (c - a), y - b - t * (d - b)); };
  /** Puntos repartidos a lo largo de los trazos de una figura, estrellas incluidas, cada `paso` como mucho. */
  const alLargo = (nombre, lugar, paso) => FIGURAS[nombre].flatMap(l => l.slice(1).flatMap((s, i) => {
    const p = lugar(l[i]), q = lugar(s), n = Math.max(1, Math.ceil(Math.hypot(...p.map((v, e) => v - q[e])) / paso));
    return Array.from({ length: n + 1 }, (_, j) => p.map((v, e) => v + (q[e] - v) * j / n));
  }));

  /** Matriz que lleva un vector J2000 a [arriba, este, norte] en Buenos Aires, con precesión. */
  function marco(ms) {
    const d = ms / 864e5 - 10957.5, T = d / 36525, m = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    rotar(m, 0, 1, 0.640616 * T * RAD);
    rotar(m, 0, 2, 0.556753 * T * RAD);
    rotar(m, 0, 1, (0.640616 * T - 280.46062 - 360.98564737 * d - LON) * RAD);
    rotar(m, 0, 2, -LAT * RAD);
    return m;
  }

  /* Azar repetible: el polvo cae siempre en el mismo lugar del cielo */
  function azar(semilla) { return () => (semilla = (semilla * 16807) % 2147483647) / 2147483647; }

  /* Un grano apenas visible, para que el degradado no se vea en franjas: a cada punto le toca uno de dieciséis pasos, de nada a 2,4 partes de blanco */
  const GRANO = 128, grano = (() => { const r = azar(7); return Uint8Array.from({ length: GRANO * GRANO }, () => r() * 16); })();

  /** Cuánto queda a la izquierda de z en una campana de Gauss: así se difumina el borde de una sombra. */
  const campana = z => 1 / (1 + Math.exp(-1.5976 * z - 0.07056 * z ** 3));

  class Firmamento {
    /**
     * bloques y rueda: lo que hay encima, de lo que se alejan las figuras. renglones: otras
     * letras que también necesitan fondo limpio. zonas: bloques que cambian de contenido, medidos enteros.
     * suelo: lo que está debajo del horizonte. figuras: el <svg> donde se dibujan las constelaciones.
     * sobra: función que da el cielo de más por lado, en px, para que al girar no se vean los bordes. nubes: qué parte de
     * abajo de la pantalla tapan las nubes, de 0 a 1, para que ninguna figura quede a medias. hondo: el <canvas> del cielo de
     * donde se lee. alPintar: se llama con cada dibujo y recibe las estrellas que se ven a simple vista: [x, y, magnitud, tono].
     * mostrar: recibe cada cielo terminado (lienzo, puntos, ancho, alto) y lo pone en su lugar.
     */
    constructor(lienzo, { densidad = 1, bloques = [], zonas = [], renglones = [], rueda = null, suelo = null, figuras = null, hondo = null, sobra = () => 0, nubes = 0.23, alPintar = null, mostrar }) {
      Object.assign(this, { lienzo, hondo, densidad, bloques, zonas, renglones, rueda, suelo, figuras, margen: sobra, nubes, alPintar, mostrar, cat: abrir() });
      new ResizeObserver(() => { if (this.medir()) this.pintar(); }).observe(lienzo.parentNode);
      for (const c of [lienzo, hondo]) if (c) c.addEventListener('contextrestored', () => this.pintar());
      this.medir();
    }

    /** Las 22 de hoy en Buenos Aires; pasada la madrugada (4 h) ya es la noche que viene. */
    static estaNoche(ahora) {
      const HORA = 36e5, dia = Math.floor((ahora - 7 * HORA) / (24 * HORA));
      return dia * 24 * HORA + 25 * HORA;
    }

    medir() {
      /* la medida con sus decimales: redondeada, con Windows al 125 % sobra una fila de puntos, y al encogerla las estrellas chicas se ablandan */
      const caja = getComputedStyle(this.lienzo.parentNode), W = parseFloat(caja.width), H = parseFloat(caja.height), sobra = this.margen(), w = W - 2 * sobra, h = H - 2 * sobra;
      if (!W || !H || (w === this.w && h === this.h && sobra === this.sobra)) return false;
      this.sobra = sobra;
      this.dpr = Math.min(global.devicePixelRatio || 1, 2);
      this.w = w; this.h = h; this.W = Math.round(W * this.dpr); this.H = Math.round(H * this.dpr);
      return true;
    }

    /** Un cielo entero, opaco, sobre `puntos`: el degradado con su grano y, encima, las estrellas. Con `claros`, cada una con lo que le dejan las letras de adelante. */
    estampar(puntos, tonos, { estrellas, polvo, lado }, fuerza, claros) {
      const { W, H, h, dpr, sobra: s } = this, ancho = Math.min(GRANO, W), color = new Uint32Array(16);
      for (let y = 0, i = 1; y < H; y++) {
        const t = Math.min(1, Math.max(0, ((y + 0.5) / dpr - s) / h)), o = y * W, g = (y % GRANO) * GRANO;
        while (t > tonos[i][0]) i++;
        const [ta, a] = tonos[i - 1], [tb, b] = tonos[i], k = (t - ta) / (tb - ta), R = a[0] + (b[0] - a[0]) * k, G = a[1] + (b[1] - a[1]) * k, B = a[2] + (b[2] - a[2]) * k;
        for (let n = 0; n < 16; n++) { const suma = (n + 0.5) * 0.15, q = 1 - suma / 255; color[n] = 0xff000000 | Math.round(B * q + suma) << 16 | Math.round(G * q + suma) << 8 | Math.round(R * q + suma); }
        for (let x = 0; x < ancho; x++) puntos[o + x] = color[grano[g + x]];
        for (let n = ancho; n < W; n *= 2) puntos.copyWithin(o + n, o, o + Math.min(n, W - n));             // el resto de la fila se repite
      }

      const b = new Uint8ClampedArray(puntos.buffer), poner = (i, [R, G, B], a) => { b[i] += (R - b[i]) * a; b[i + 1] += (G - b[i + 1]) * a; b[i + 2] += (B - b[i + 2]) * a; };
      for (const { x, y, r, tono, alfa } of estrellas) {                                                 // en cada punto, qué parte tapa el disco: se mide en ocho renglones
        const a = alfa * fuerza * (claros ? claros(x / dpr - s, y / dpr - s) : 1), x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(W - 1, Math.floor(x + r)), y1 = Math.min(H - 1, Math.floor(y + r));
        if (a > 0.002) for (let j = Math.max(0, Math.floor(y - r)); j <= y1; j++) for (let i = x0; i <= x1; i++) {
          let tapa = 0;
          for (let n = 0.0625; n < 1; n += 0.125) { const c = r * r - (j + n - y) ** 2; if (c > 0) { const m = Math.sqrt(c); tapa += Math.max(0, Math.min(i + 1, x + m) - Math.max(i, x - m)) / 8; } }
          if (tapa) poner((j * W + i) * 4, tono, a * tapa);
        }
      }
      for (let q = 0; q < polvo.length; q += 3) {
        const x = polvo[q], y = polvo[q + 1], a = polvo[q + 2] * fuerza * (claros ? claros(x / dpr - s, y / dpr - s) : 1);
        for (let j = Math.max(0, y); j < Math.min(H, y + lado); j++) for (let i = Math.max(0, x); i < Math.min(W, x + lado); i++) poner((j * W + i) * 4, POLVO, a);
      }
      return b;
    }

    /** Lugar que ocupa cada elemento (su contenido, o la caja entera) en la primera pantalla: [izquierda, arriba, derecha, abajo]. */
    cajas(elementos, entera = false) {
      const rango = document.createRange(), y = global.scrollY, m = entera ? 12 : 0;
      return elementos.map(e => { rango.selectNodeContents(e); const c = (entera ? e : rango).getBoundingClientRect(); return [c.left - m, c.top + y - m, c.right + m, c.bottom + y + m]; })
        .filter(c => c[2] > c[0] && c[1] < this.h);
    }

    /** Líneas de aspecto de la rueda ya puesta en hora, como segmentos en pantalla. */
    hilos() {
      const { rueda } = this, trazo = rueda && rueda.querySelector('[data-aspectos]');
      if (!trazo || !trazo.getClientRects().length) return [];
      const c = rueda.getBoundingClientRect(), e = c.width / 1140, g = (parseFloat(rueda.style.getPropertyValue('--giro')) || 0) * RAD, s = Math.sin(g) * e, k = Math.cos(g) * e;
      const n = (trazo.getAttribute('d').match(/-?[\d.]+/g) || []).map(Number), cx = c.left + c.width / 2, cy = c.top + global.scrollY + c.width / 2, l = [];
      for (let i = 0; i + 3 < n.length; i += 4) l.push([cx + n[i] * k - n[i + 1] * s, cy + n[i] * s + n[i + 1] * k, cx + n[i + 2] * k - n[i + 3] * s, cy + n[i + 2] * s + n[i + 3] * k]);
      return l;
    }

    /** Cuánto molesta una figura en cada punto: 0 en cielo libre; 1 sobre un bloque, el aro de la rueda, sus líneas o el borde. */
    estorbo(bloques) {
      const { w, h, rueda } = this, r = rueda && rueda.getBoundingClientRect(), R = r ? r.width / 2 : 0, techo = r ? r.top + global.scrollY : 0;
      const [arriba, derecha, abajo, izquierda] = w > h ? [0.115 * h, 26, this.nubes * h, 26] : [78, 20, 30, 20];
      const hilos = this.hilos(), cx = r ? r.left + R : 0, cy = techo + R, fin = r ? techo + r.height : 0, tierra = r && r.height < r.width * 0.8 ? fin - 20 : Infinity;
      return (x, y) => {
        let n = Math.max(0, izquierda - x, x - w + derecha, arriba - y, y - h + abajo) / 60;
        if (n >= 1 || y > tierra) return 1;                                                         // media rueda: debajo del horizonte está el formulario
        for (const [a, b, c, d] of bloques) n = Math.max(n, 1 - largo(Math.max(0, a - x, x - c), Math.max(0, b - y, y - d)) / 34);
        if (R && y < fin) {
          const q = largo(x - cx, y - cy);                                                          // el aro va de 0,7 a 1 radio, y las líneas quedan adentro
          n = Math.max(n, 1 - Math.max(0, 0.705 * R - q, q - 0.99 * R) / 16);
          if (q < 0.73 * R + 20) for (let i = 0; n < 1 && i < hilos.length; i++) n = Math.max(n, 1 - aSegmento(x, y, hilos[i]) / 20);
        }
        return Math.min(1, n);
      };
    }

    /** Prueba miradas (rumbo, altura y aumento) y se queda con la que mejor ubica las figuras. */
    encuadrar(m, estorbo) {
      const { w, h, cat } = this, base = 208 + 0.213 * Math.sqrt(w * h);
      if (!this.figuras || !this.figuras.getClientRects().length) return { rumbo: 0, altura: 60, k: base };   // en el teléfono no hay figuras que ubicar
      const figura = n => alLargo(n, i => aplicar(m, cat.vectores, 3 * i), 0.04);
      const cruz = figura('Cruz del Sur'), punteros = figura('Centauro');
      const compania = ['Orión', 'Escorpio'].map(figura).filter(l => promedio(l.map(p => p[0])) > Math.sin(8 * RAD));
      const miradas = []; for (const aumento of [1, 0.87, 0.75]) for (let rumbo = -80; rumbo <= 80; rumbo += 4) for (let altura = 20; altura <= 90; altura += 5) miradas.push({ aumento, rumbo, altura, de: 1.2 * (1 - aumento) + 0.6 * (rumbo / 45) ** 2 + 1.5 * Math.max(0, 1 - altura / 55) ** 2 });
      miradas.sort((a, b) => a.de - b.de);
      let mejor = { costo: Infinity }; const extra = compania.length ? 2.5 : 1;                          // lo más que suman los punteros y la compañía
      for (const { aumento, rumbo, altura, de } of miradas) {
        if (de - 4 - extra >= mejor.costo) break;                                                   // de acá en más, ni acertando en todo alcanza
        const k = base * aumento, cA = Math.cos((180 + rumbo) * RAD), sA = Math.sin((180 + rumbo) * RAD), ca = Math.cos(altura * RAD), sa = Math.sin(altura * RAD);
        const molesta = p => { const f = p[1] * sA + p[2] * cA, q = 2 * k / (1 + p[0] * sa + f * ca); return estorbo(w / 2 + (p[1] * cA - p[2] * sA) * q, h / 2 - (p[0] * ca - f * sa) * q); };
        const libre = l => l.every(p => molesta(p) < 0.5);
        let suma = 0, premio = 4, costo = de; for (const p of cruz) { const n = molesta(p); suma += n; if (n >= 0.5) premio = 0; costo = 6 * (suma / cruz.length) - premio + de; if (costo - extra >= mejor.costo) break; }
        if (costo - extra >= mejor.costo) continue;                                                 // ni con lo demás a favor alcanza
        const enPunteros = punteros.map(molesta);
        costo += 2.5 * promedio(enPunteros) - (enPunteros.every(n => n < 0.5) ? 1 : 0);
        if (costo - 1.5 < mejor.costo && compania.some(libre)) costo -= 1.5;
        if (costo < mejor.costo) mejor = { costo, rumbo, altura, k };
      }
      return mejor;
    }

    pintar(ms = this.ms) {
      this.ms = ms;
      const { w, h, dpr, cat, sobra: s } = this;
      if (ms == null || !w) return;
      const m = marco(ms), bloques = [...this.cajas(this.bloques), ...this.cajas(this.zonas, true)], estorbo = this.estorbo(bloques), { rumbo, altura, k } = this.encuadrar(m, estorbo);
      rotar(m, 1, 2, (180 + rumbo) * RAD);
      rotar(m, 0, 2, altura * RAD);

      /* Casillas ocupadas: el polvo no se encima con las estrellas ni consigo mismo */
      const paso = 4, cols = Math.ceil((w + 2 * s) / paso) + 1, filas = Math.ceil((h + 2 * s) / paso) + 1, ocupado = new Uint8Array(cols * filas);
      const ocupar = (x0, y0, r) => {
        const X = x0 + s, Y = y0 + s;
        for (let j = Math.max(0, (Y - r) / paso | 0); j <= Math.min(filas - 1, (Y + r) / paso | 0); j++)
          for (let i = Math.max(0, (X - r) / paso | 0); i <= Math.min(cols - 1, (X + r) / paso | 0); i++) ocupado[j * cols + i] = 1;
      };
      const radio = i => Math.max(1.1, 4.7 - 0.86 * cat.magnitud[i]) / 2;

      const lugar = [], aSimpleVista = [], estrellas = [], polvo = [], [[a0, a1, a2], [b0, b1, b2], [c0, c1, c2]] = m, v = cat.vectores;
      for (let i = 0; i < cat.n; i++) {
        const e0 = v[3 * i], e1 = v[3 * i + 1], e2 = v[3 * i + 2], arr = a0 * e0 + a1 * e1 + a2 * e2, der = b0 * e0 + b1 * e1 + b2 * e2, ade = c0 * e0 + c1 * e1 + c2 * e2, q = 2 * k / (1 + ade), X = w / 2 + der * q, Y = h / 2 - arr * q;
        lugar.push([X, Y]);
        if (ade < -0.6 || X < -s - 5 || X > w + s + 5 || Y < -s - 5 || Y > h + s + 5) continue;
        const mag = cat.magnitud[i], t = Math.max(-1, Math.min(1, (cat.color[i] - 0.45) / (cat.color[i] > 0.45 ? 1.1 : 0.7)));
        const tono = t < 0 ? [255 + 48 * t, 255 + 40 * t, 255] : [255 - 12 * t, 255 - 34 * t, 255 - 78 * t];
        estrellas.push({ x: (X + s) * dpr, y: (Y + s) * dpr, r: radio(i) * dpr, tono, alfa: Math.max(0.45, Math.min(1, 1 - (mag - 2) * 0.17)) });
        if (mag < 4.6) aSimpleVista.push([X, Y, mag, tono.map(Math.round).join(' ')]);
        ocupar(X, Y, mag < 3 ? 9 : 5);
      }

      /* Polvo: tres de cada cuatro granos siguen la banda de la Vía Láctea */
      const r = azar(20271108), n = Math.round(this.densidad * 0.031 * k * k), lado = Math.max(1, Math.round(0.9 * dpr));
      const [[f0, f1, f2], [g0, g1, g2], [h0, h1, h2]] = m.map(f => [0, 1, 2].map(j => f[0] * GALAXIA[0][j] + f[1] * GALAXIA[1][j] + f[2] * GALAXIA[2][j]));
      for (let i = 0; i < n; i++) {
        const l = 2 * Math.PI * r(), enBanda = r() < 0.74, q = r(), g = Math.sqrt(-2 * Math.log(r())) * Math.cos(2 * Math.PI * r());
        if (enBanda && q > 0.56 + 0.44 * Math.cos(l)) continue;                                   // más denso hacia el centro galáctico
        const b = enBanda ? g * (6.5 + 4.5 * Math.max(0, Math.cos(l)) ** 3) * RAD : Math.asin(2 * q - 1);
        const e0 = Math.cos(b) * Math.cos(l), e1 = Math.cos(b) * Math.sin(l), e2 = Math.sin(b), arr = f0 * e0 + f1 * e1 + f2 * e2, der = g0 * e0 + g1 * e1 + g2 * e2, ade = h0 * e0 + h1 * e1 + h2 * e2, z = 2 * k / (1 + ade), X = w / 2 + der * z, Y = h / 2 - arr * z;
        if (ade < -0.6 || X < -s || X >= w + s || Y < -s || Y >= h + s || ocupado[((Y + s) / paso | 0) * cols + ((X + s) / paso | 0)]) continue;
        ocupar(X, Y, paso);
        polvo.push(Math.round(Math.round(X * dpr) + s * dpr), Math.round(Math.round(Y * dpr) + s * dpr), i % 10 < 6 ? 0.26 : i % 10 < 9 ? 0.4 : 0.55);
      }
      this.trazar(lugar, estorbo, radio);

      /* Claro detrás de las letras: cada renglón, con un borde difuso alrededor, apaga las estrellas que le caen encima */
      const letras = [...bloques, ...this.cajas(this.renglones)], piso = this.suelo ? this.suelo.getBoundingClientRect().top + global.scrollY : Infinity, DIFUSO = 13;
      const claros = (X, Y) => {
        let queda = Math.min(1, Math.max(0, (piso - Y) / 70));                                          // en el horizonte las estrellas se apagan
        for (const [a, b, c, d] of letras) if (X > a - 78 && X < c + 78 && Y > b - 72 && Y < d + 72) queda *= 1 - 0.92 * (campana((X - a + 26) / DIFUSO) - campana((X - c - 26) / DIFUSO)) * (campana((Y - b + 20) / DIFUSO) - campana((Y - d - 20) / DIFUSO));
        return queda;
      };
      const astros = { estrellas, polvo, lado }, { lienzo, hondo, W, H } = this, puntos = new Uint32Array(W * H);
      const noche = () => this.mostrar(lienzo, this.estampar(puntos, NOCHE, astros, 1, claros), W, H), lectura = () => { if (hondo) this.mostrar(hondo, this.estampar(puntos, HONDO, astros, 0.5), W, H); };
      const [ahora, despues] = global.scrollY < 0.45 * h ? [noche, lectura] : [lectura, noche];           // primero el que se está viendo; el otro, apenas la página respira
      ahora(); clearTimeout(this.turno); this.turno = setTimeout(despues, 120);
      if (this.alPintar) this.alPintar(aSimpleVista, s);
    }

    /**
     * Figuras con su nombre, en una capa aparte. Solo las que quedaron enteras y despejadas: el trazo es
     * fino y se detiene antes de cada estrella; el nombre va del lado donde haya lugar.
     */
    trazar(lugar, estorbo, radio) {
      if (!this.figuras) return;
      const libres = DIBUJADAS.filter(n => alLargo(n, i => lugar[i], 9).every(([x, y]) => estorbo(x, y) < 0.5));
      const ocupados = libres.flatMap(n => alLargo(n, i => lugar[i], 9));
      let d = '', nombres = '';
      for (const nombre of libres) {
        for (const l of FIGURAS[nombre]) for (let i = 1; i < l.length; i++) {
          const [a1, b1] = lugar[l[i - 1]], [a2, b2] = lugar[l[i]], D = Math.hypot(a2 - a1, b2 - b1), corte = s => Math.min(3.2 + radio(s), D * 0.24) / D, s1 = corte(l[i - 1]), s2 = corte(l[i]);
          d += `M${[a1 + (a2 - a1) * s1, b1 + (b2 - b1) * s1].map(v => v.toFixed(1))}L${[a2 - (a2 - a1) * s2, b2 - (b2 - b1) * s2].map(v => v.toFixed(1))}`;
        }
        if (nombre === 'Centauro') continue;                                                        // son los punteros de la Cruz
        const puntos = FIGURAS[nombre].flat().map(i => lugar[i]), xs = puntos.map(p => p[0]), ys = puntos.map(p => p[1]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), ancho = nombre.length * 6.7, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        const sitio = [[cx - ancho / 2, y1 + 12], [cx - ancho / 2, y0 - 26], [x0 - ancho - 14, cy - 7], [x1 + 14, cy - 7]].find(([X, Y]) =>
          [0, 0.2, 0.4, 0.6, 0.8, 1].every(t => estorbo(X + ancho * t, Y) < 0.3 && estorbo(X + ancho * t, Y + 14) < 0.3) &&
          ocupados.every(([x, y]) => x < X - 6 || x > X + ancho + 6 || y < Y - 5 || y > Y + 19));
        if (sitio) nombres += `<text x="${(sitio[0] + ancho / 2).toFixed(1)}" y="${(sitio[1] + 11).toFixed(1)}">${nombre}</text>`;
      }
      this.figuras.innerHTML = `<g transform="translate(${this.sobra} ${this.sobra})"><path d="${d}"/>${nombres}</g>`;
    }
  }

  global.Firmamento = Firmamento;
});

/*
 * LUNA · la Luna con su fase real, como se la ve desde la Argentina. Sin dependencias.
 *
 * La fase es la elongación en grados que da Cielo.cielo(...).fase: 0 nueva, 90 cuarto creciente,
 * 180 llena, 270 cuarto menguante. En el sur, la Luna que crece se ilumina por la izquierda.
 *
 * Foto: CGI Moon Kit, NASA's Scientific Visualization Studio, dominio público. Sur lunar arriba.
 */
parte(global => {
  'use strict';

  const RAD = Math.PI / 180;
  const guion = global.document && document.currentScript;
  const FOTO = guion && guion.src ? new URL('../img/luna.webp', guion.src).href : 'assets/img/luna.webp';
  const TIERRA = '#0a0d15';     // luz cenicienta: la que la Tierra le devuelve a la cara oscura

  const NOMBRES = ['Luna nueva', 'creciente', 'cuarto creciente', 'gibosa creciente',
    'Luna llena', 'gibosa menguante', 'cuarto menguante', 'menguante'];

  /** Las cuatro fases justas valen 6 grados a cada lado: un día de Luna. */
  function nombre(fase) {
    const f = ((fase % 360) + 360) % 360, c = Math.round(f / 90);
    return NOMBRES[Math.abs(f - c * 90) <= 6 ? c % 4 * 2 : Math.floor(f / 90) * 2 + 1];
  }

  /** Fracción iluminada del disco, de 0 a 1. */
  const iluminada = fase => (1 - Math.cos(fase * RAD)) / 2;

  /**
   * Lienzo de n por n cuya opacidad es la luz del Sol en cada punto. No sale de leer la foto:
   * con la página abierta desde el disco, el navegador no lo permite.
   */
  function luz(n, fase) {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = c.height = n;
    const d = x.createImageData(n, n), m = n / 2, R = m - 0.5, sx = -Math.sin(fase * RAD), sz = -Math.cos(fase * RAD);
    const w = 0.03;            // penumbra: seno de la altura del Sol a la que la luz ya es plena
    const q = n < 300 ? 3 : 1;  // de chica, un creciente fino mide menos de un píxel y saldría punteado
    for (let j = 0, i = 3; j < n; j++) for (let k = 0; k < n; k++, i += 4) {
      let suma = 0;
      for (let p = 0; p < q * q; p++) {
        const u = (k + (p % q + 0.5) / q - m) / R, v = (j + ((p / q | 0) + 0.5) / q - m) / R, r = u * u + v * v;
        if (r > 1 + 4 / R) continue;
        const z = Math.sqrt(Math.max(1 / R, 1 - r)), s = u * sx + z * sz;
        const sol = s > w ? s : s > -w ? (s + w) ** 2 / (4 * w) : 0;
        // Lommel-Seeliger, la ley del suelo lunar: llena se ve pareja hasta el borde, no como una pelota
        const b = 2 * sol / (sol + z) * (1 - 0.2 * (1 - z) ** 3);
        suma += Math.min(1, b);
      }
      d.data[i] = 255 * suma / (q * q); d.data[i - 1] = d.data[i - 2] = d.data[i - 3] = 255;
    }
    x.putImageData(d, 0, 0);
    return c;
  }

  /**
   * Tira de un punto de ancho, opaca hasta la altura «desde» y transparente en «hasta» (de 0 a 1): recorta la Luna con un borde suave.
   * Con una máscara del CSS o un degradado, la placa de video se detiene a aprender otro dibujo justo cuando la Luna aparece.
   */
  function tira(n, desde, hasta) {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = 1; c.height = n;
    const d = x.createImageData(1, n);
    for (let j = 0; j < n; j++) d.data[j * 4 + 3] = 255 * (hasta - (j + 0.5) / n) / (hasta - desde);   // lo que se pasa de 0 y 255 se recorta solo
    x.putImageData(d, 0, 0);
    return c;
  }

  const fotos = {}, lunas = new WeakMap();

  function cargar(ruta) {
    const foto = new Image();
    foto.src = ruta;
    return foto.decode().then(() => (global.createImageBitmap ? createImageBitmap(foto) : foto)).catch(() => (foto.naturalWidth ? foto : null));   // ya descomprimida: dibujarla no frena el scroll
  }

  function dibujar(lienzo, l) {
    const ppp = Math.min(devicePixelRatio || 1, 2), an = lienzo.clientWidth, al = lienzo.clientHeight;
    const w = Math.round(an * ppp), h = Math.round(al * ppp), n = Math.min(w, h), clave = [w, h, l.fase, l.noche, !!l.foto].join();
    if (!n || clave === l.clave) return;
    l.clave = clave;
    lienzo.width = w; lienzo.height = h;
    // sin medida en el CSS, el lienzo crecería con cada redibujo
    if (lienzo.clientWidth !== an) { lienzo.style.width = an + 'px'; lienzo.style.height = al + 'px'; }

    const m = n / 2, R = m - 0.5, a = (R + 1) * 380 / 378;     // la foto sobra apenas: el borde lo corta el arco
    const pasar = (x, modo, color) => {
      x.globalCompositeOperation = modo; x.imageSmoothingQuality = 'high'; x.fillStyle = color || '#f4ecd8';
      if (color || !l.foto) x.fillRect(-m, -m, n, n); else x.drawImage(l.foto, -a, -a, 2 * a, 2 * a);
    };
    const hoja = n => { const y = document.createElement('canvas').getContext('2d'); y.canvas.width = y.canvas.height = n; return y; };
    const mapa = luz(Math.min(n, 480), l.fase), sol = hoja(mapa.width), dia = hoja(n), x = lienzo.getContext('2d');   // la luz es suave: se calcula chica y se agranda
    dia.translate(m, m); x.translate((w - n >> 1) + m, (h - n >> 1) + m);
    // de noche: la foto apenas alumbrada por la Tierra, sobre el color del cielo
    pasar(dia, 'source-over'); x.drawImage(dia.canvas, -m, -m); pasar(x, 'multiply', TIERRA); pasar(x, 'lighter', l.noche);
    // de día: la luz «quema» la foto. Contra la sombra solo siguen encendidas las zonas claras del suelo; sin eso, el borde parece un corte
    sol.fillRect(0, 0, mapa.width, mapa.width); sol.drawImage(mapa, 0, 0); sol.drawImage(mapa, 0, 0);
    dia.imageSmoothingQuality = 'low';
    dia.globalCompositeOperation = 'color-burn'; dia.drawImage(sol.canvas, -m, -m, n, n);
    dia.globalCompositeOperation = 'destination-in'; dia.drawImage(mapa, -m, -m, n, n);
    x.globalCompositeOperation = 'lighten'; x.drawImage(dia.canvas, -m, -m);
    x.globalCompositeOperation = 'destination-in'; x.fillStyle = TIERRA; x.arc(0, 0, R, 0, 7); x.fill();
    if (l.abajo) { x.imageSmoothingQuality = 'low'; x.drawImage(tira(n, ...l.abajo), -m, -m, n, n); }
  }

  /**
   * Pinta la Luna tan grande como entre en el lienzo y la repinta si cambia de medida.
   * noche: el color del cielo justo detrás; la cara oscura lo tapa, con sus estrellas.
   * abajo: entre qué alturas se desvanece, de 0 (arriba) a 1. Sin eso, entera.
   * La promesa da true si usó la foto y false si quedó el disco liso.
   */
  async function pintar(lienzo, fase, { noche = '#0a0f2a', imagen = FOTO, abajo } = {}) {
    if (!Number.isFinite(fase)) throw new RangeError('fase: ' + fase);
    let l = lunas.get(lienzo);
    if (!l) {
      lunas.set(lienzo, l = {});
      new ResizeObserver(() => 'foto' in l && dibujar(lienzo, l)).observe(lienzo);
      lienzo.addEventListener('contextrestored', () => { l.clave = ''; if ('foto' in l) dibujar(lienzo, l); });
    }
    Object.assign(l, { fase, noche, abajo });
    l.foto = await (fotos[imagen] = fotos[imagen] || cargar(imagen));
    dibujar(lienzo, l);
    return !!l.foto;
  }

  global.Luna = { pintar, nombre, iluminada };
});

/*
 * PULSO · lo que se mueve solo: las estrellas que titilan y un único reloj, lento a propósito.
 *
 * Doce veces por segundo alcanza para que una estrella parpadee, y entre una vez y otra el navegador descansa. Se
 * detiene con la pestaña escondida y con «menos movimiento» en el sistema.
 *
 * Las estrellas son las que esta noche se ven a simple vista sobre Buenos Aires («firmamento» dice dónde están).
 * Cada una espera, destella y vuelve a su brillo, a su propio ritmo. En cada pulso solo cambian las que están
 * destellando. Cuando un texto le pasa por delante, la estrella se apaga: nunca parece un signo de la frase.
 */
luego(global => {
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

  /** alto negativo: las filas van de arriba abajo. «nubes» la usa también en su hilo: no puede depender de nada de afuera. */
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

  /** Saca la imagen que estaba en el lugar del lienzo. */
  const despegar = lienzo => { const previa = lienzo.nextElementSibling; if (previa && previa.localName === 'img') previa.remove(); };

  /** Pone una imagen hecha con esos puntos en el lugar del lienzo, que queda escondido por si hay que volver a pintarlo. Dice si pudo. */
  const imprimir = async (lienzo, puntos, w, h, opaca) => {
    const i = new Image(), vez = lienzo.vez = (lienzo.vez || 0) + 1;
    i.alt = ''; i.src = URL.createObjectURL(bmp(puntos, w, -h, opaca));
    try { await lista(i); } catch { return false; } finally { URL.revokeObjectURL(i.src); }
    if (lienzo.vez === vez) { despegar(lienzo); lienzo.after(i); lienzo.style.display = 'none'; }
    return true;
  };

  /** Lo mismo, con lo que el lienzo ya tiene pintado. */
  const cuajar = async (lienzo, opaca) => {
    const { width: w, height: h } = lienzo; if (!w || !h) return;
    let puntos; try { puntos = lienzo.getContext('2d').getImageData(0, 0, w, h).data; } catch { return; }                    // con una foto abierta desde el disco no se puede: queda el lienzo
    await imprimir(lienzo, puntos, w, h, opaca);
  };

  /** Escribe los puntos en el lienzo mismo. En la primera visita la placa de video está ocupada aprendiendo a dibujar la página, y quien le pide un lienzo
      común se queda esperándola: ahí se le pasa la imagen ya hecha, que no espera a nadie. En las demás visitas lo común es lo más rápido.
      A ese pase no hay que decirle que la imagen es opaca: Chrome deja de dibujar lo de atrás, y a medio aparecer el cielo se ve negro. */
  let primera = true; try { primera = !localStorage.getItem('placa'); } catch { /* sin permiso para guardar: siempre parece la primera */ }
  const volcar = (lienzo, puntos, w, h) => {
    const foto = new ImageData(puntos, w, h), vez = lienzo.vez = (lienzo.vez || 0) + 1, pase = primera && global.createImageBitmap && lienzo.getContext('bitmaprenderer');
    const escribir = como => { lienzo.width = w; lienzo.height = h; como(); lienzo.style.display = ''; despegar(lienzo); };
    if (pase) createImageBitmap(foto).then(m => { if (lienzo.vez === vez) escribir(() => pase.transferFromImageBitmap(m)); });
    else escribir(() => lienzo.getContext('2d', { alpha: false }).putImageData(foto, 0, 0));
  };

  /** sumar(f): f(segundos, desde el pulso anterior) corre en cada pulso. estrellas(caja, lista, sobra): las de esta noche. brillo: 0 las apaga. */
  global.Pulso = { brillo: 1, sumar: f => { oyentes.push(f); pedir(); }, estrellas: poner, pedir, bmp, lista, imprimir, cuajar, volcar };
});

/*
 * RUEDA · pone en hora la rueda zodiacal de la portada.
 *
 * El dibujo está en el HTML. Acá solo se calcula el cielo de este momento sobre Buenos Aires y se
 * pasa a CSS: --giro es el Ascendente (queda a la izquierda, como en cualquier carta) y --l la
 * longitud de cada astro. Las líneas del centro son los aspectos reales de este instante, y el rombo
 * de afuera marca el Medio Cielo.
 */
luego(global => {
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

  /** Lo que dice «ahora» se repasa cada minuto, y enseguida al volver a la pestaña después de un rato. */
  const alDia = []; let ultima = Date.now();
  const repasar = () => { if (document.hidden || Date.now() - ultima < 50000) return; ultima = Date.now(); for (const f of alDia) f(); };
  global.AlDia = f => { if (alDia.push(f) === 1) { setInterval(repasar, 60000); document.addEventListener('visibilitychange', repasar); } };

  function poner(rueda, ms) {
    const c = C.cielo(ms, ...BUENOS_AIRES);
    const astros = separar(C.CUERPOS.map(k => ({ k, l: c.cuerpos[k] })), 6.4);
    let marcas = '', lineas = '';
    for (const a of astros) {
      const el = rueda.querySelector(`[data-astro="${a.k}"]`);
      if (!el) continue;
      el.style.setProperty('--l', `${a.v.toFixed(2)}deg`);
      el.classList.toggle('rueda__astro--bajo', C.vuelta(a.l - c.asc) < 180);        // está debajo del horizonte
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
    let c = poner(rueda, Date.now()), giro = c.asc, luces = '';
    rueda.classList.add('rueda--lista');
    rueda.style.setProperty('--giro', `${giro}deg`);
    const despejada = () => despejar(rueda, giro);
    despejada(); addEventListener('resize', despejada, { passive: true });

    const texto = document.querySelector('[data-cielo-ahora]'), grabar = (k, t) => { const e = rueda.querySelector(`[data-leyenda="${k}"]`); if (e) e.textContent = t; };
    const nombrar = () => {
      const son = `Sol en ${C.enSigno(c.cuerpos.sol).nombre}, Luna en ${C.enSigno(c.cuerpos.luna).nombre}`; if (son === luces) return;
      luces = son; grabar('luces', luces); if (texto) texto.textContent = `La rueda muestra el cielo de ahora sobre Buenos Aires: ${luces}. Las estrellas del fondo son las de esta noche.`;
    };
    grabar('lugar', 'El cielo de ahora sobre Buenos Aires'); nombrar();
    acomodar(rueda, c); if (document.fonts) document.fonts.ready.then(() => acomodar(rueda, c));
    global.AlDia(() => {
      c = poner(rueda, Date.now());
      giro += C.vuelta(c.asc - C.vuelta(giro));      // siempre hacia adelante, sin saltar en 360
      rueda.style.setProperty('--giro', `${giro}deg`); despejada(); nombrar(); acomodar(rueda, c);
    });
  }

  /* El arco del día (inicio): al llegar arriba queda el signo que pasa ahora por el Medio Cielo de Buenos Aires */
  function cenit(caja) {
    const texto = document.querySelector('[data-cenit-ahora]'); let esta = null;
    const marcar = (i, si) => { caja.querySelector(`[data-signo="${i}"]`).classList.toggle('llega', si); caja.querySelector(`[data-placa="${i}"]`).toggleAttribute('hidden', !si); };
    const mirar = () => {                                                              // cambia de signo cada dos horas
      const c = C.cielo(Date.now(), ...BUENOS_AIRES), s = C.enSigno(c.mc); if (s.indice === esta) return;
      if (esta !== null) marcar(esta, false); marcar(s.indice, true); esta = s.indice;
      caja.style.setProperty('--mc', c.mc.toFixed(2));
      for (const k of ['sol', 'luna']) caja.querySelector(`[data-cenit="${k}"]`).setAttribute('transform', `rotate(${(-c.cuerpos[k]).toFixed(2)})`);
      if (texto) texto.textContent = `Ahora mismo pasa ${s.nombre}.`;
    };
    mirar(); global.AlDia(mirar);
  }

  if (C) document.querySelectorAll('[data-rueda]').forEach(iniciar);
  const arco = document.querySelector('.cenit__cielo');
  if (C && arco) cenit(arco);
});

/*
 * SITIO · comportamiento común a todas las páginas.
 * Nada de lo que hay acá es necesario para leer el sitio ni para escribir por WhatsApp.
 */
luego(global => {
  'use strict';

  const $ = (s, raiz = document) => raiz.querySelector(s);
  const $$ = (s, raiz = document) => [...raiz.querySelectorAll(s)];

  /** Cada función corre por su cuenta: si una falla, las demás siguen. */
  const aparte = f => { try { f(); } catch (e) { console.error(e); } };
  const sinPlaca = () => document.documentElement.classList.contains('llana');   // lo averigua «nubes»: el procesador dibuja todo, y una imagen le cuesta mucho menos que un <canvas>

  /* Menú en pantallas chicas */
  aparte(() => {
    const menu = $('#menu');
    if (!menu || !menu.showModal) return;
    $$('[data-abrir-menu]').forEach(b => b.addEventListener('click', () => menu.showModal()));
    $$('[data-cerrar-menu]').forEach(b => b.addEventListener('click', () => menu.close()));
    menu.addEventListener('click', e => { if (e.target.closest('a[href*="#"]')) menu.close(); });
    addEventListener('pagehide', () => menu.close());                // al volver con «atrás», la página está como se la dejó, sin el menú encima
    matchMedia('(min-width: 68.01rem)').addEventListener('change', e => { if (e.matches && menu.open) menu.close(); });
  });

  /* Cielo de fondo: las estrellas de esta noche sobre Buenos Aires */
  aparte(() => {
    const cielo = $('[data-cielo]'), llegada = $('.portada, .entrada, .natal'), cabecera = $('.cabecera'), F = global.Firmamento, lienzo = $('[data-firmamento]');
    if (F) {
      const caja = $('[data-estrellas]'), hondo = $('[data-hondo]'), P = global.Pulso;
      const f = new F(lienzo, {
        hondo, alPintar: (estrellas, sobra) => P.estrellas(caja, estrellas, sobra),                      // titilan las que se ven a simple vista
        mostrar: (c, ...cielo) => { if (sinPlaca()) P.imprimir(c, ...cielo, true).then(ok => ok || P.volcar(c, ...cielo)); else P.volcar(c, ...cielo); },
        sobra: () => Math.max(0, -caja.offsetLeft),
        figuras: $('[data-figuras]'),
        rueda: $('.rueda, .natal__rueda'),
        bloques: $$('.portada h1, .portada__guia, .portada .acciones, .mesa, .entrada__texto > *'),
        zonas: $$('.natal__centro'),
        suelo: $('.natal__horizonte'), nubes: { portada: 0.46, 'entrada--este': 0.6, 'entrada--naciente': 0.34, 'entrada--poniente': 0.42 }[llegada && [...llegada.classList].pop()],
        renglones: $$('.cabecera__nav a, .cabecera__lado a:not(.boton), .cabecera .marca, .portada__cielo, .entrada__cielo')
      });
      const salir = () => { f.pintar(F.estaNoche(Date.now())); cielo.classList.add('cielo--listo'); };
      const apuro = setTimeout(salir, 1500);               // las estrellas esperan a las letras para no quedar detrás, pero no para siempre
      Promise.all(['500 1em "Cormorant Garamond"', '1em Lato'].map(l => document.fonts.load(l))).catch(() => {}).then(() => { clearTimeout(apuro); salir(); });
    }
    if (cabecera) addEventListener('scroll', () => cielo.classList.toggle('cielo--figuras', scrollY < 90), { passive: true });   // las figuras se ubicaron para esta pantalla: al bajar se apagan
    cielo.classList.toggle('cielo--figuras', scrollY < 90);
  });
  /* Qué te trae: un momento abierto por vez y su emblema al costado */
  aparte(() => {
    const momentos = $$('.momento'), emblemas = $('[data-emblemas]');
    /* La frase que se toca se queda donde estaba, aunque arriba se esté cerrando otra */
    momentos.forEach(m => {
      const s = $('summary', m);
      s.addEventListener('click', () => {
        const y = s.getBoundingClientRect().top; let fin = performance.now() + 420;
        addEventListener('wheel', () => { fin = 0; }, { once: true, passive: true });   // salvo que la persona ya esté bajando
        const seguir = () => { const d = s.getBoundingClientRect().top - y; if (Math.abs(d) > 0.5) scrollBy({ top: d, behavior: 'instant' }); if (performance.now() < fin) requestAnimationFrame(seguir); };
        requestAnimationFrame(seguir);
      });
    });
    momentos.forEach(m => m.addEventListener('toggle', () => {
      if (!m.open) return;
      momentos.forEach(o => { if (o !== m) o.open = false; });   // navegadores sin <details name>
      if (emblemas) $$('[data-de]', emblemas).forEach(e => e.classList.toggle('activo', e.dataset.de === m.dataset.emblema));
    }));
  });

  /* La Luna de hoy */
  aparte(() => {
    const luna = $('[data-luna]'), C = global.Cielo, L = global.Luna, texto = $('[data-luna-texto]');
    if (!luna || !C || !L) return;
    let fase, frase, pintada = false; const pintar = () => L.pintar(luna, fase, { abajo: [0.6, 0.88] }).then(() => { if (sinPlaca()) global.Pulso.cuajar(luna); });
    const mirar = () => {
      const c = C.cielo(Date.now(), -34.6037, -58.3816), nombre = L.nombre(c.fase), hoy = `Hoy: ${/^luna/i.test(nombre) ? nombre : 'Luna ' + nombre} en ${C.enSigno(c.cuerpos.luna).nombre}, ${Math.round(L.iluminada(c.fase) * 100)}\u00a0% iluminada. Así se ve desde Argentina.`;
      if (hoy === frase) return;
      frase = hoy; fase = c.fase; if (texto) texto.textContent = frase; if (pintada && luna.clientWidth) pintar();
    };
    mirar(); if (global.AlDia) global.AlDia(mirar);
    const cerca = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { cerca.disconnect(); pintada = true; pintar(); } }, { rootMargin: '600px' });
    cerca.observe(luna);
  });

  /* Escribinos, siempre a mano: en la cabecera, o en el ícono fijo del teléfono. El mensaje acompaña lo que se está mirando */
  aparte(() => {
    const fijo = $('[data-fijo]'), botones = [fijo, $('.cabecera__lado .boton'), $('.cabecera__wa')].filter(Boolean), base = botones.map(b => b.href);
    const inicio = $('.portada, .entrada, .natal'), fuera = { inicio: false, pie: true };
    const mostrar = () => { if (fijo) fijo.hidden = !(fuera.inicio && fuera.pie); };
    if (inicio) new IntersectionObserver(([e]) => { fuera.inicio = !e.isIntersecting; mostrar(); }, { rootMargin: '-40% 0px 0px' }).observe(inicio); else fuera.inicio = true;

    const abajo = new Set(), mirarPie = new IntersectionObserver(entradas => {   // si ya hay a la vista otra forma de escribir, el ícono sobra
      entradas.forEach(e => abajo[e.isIntersecting ? 'add' : 'delete'](e.target));
      fuera.pie = !abajo.size;
      mostrar();
    });
    $$('main a[href*="wa.me"], .pie').forEach(e => mirarPie.observe(e));

    const temas = $$('[data-consulta]'), visibles = new Set();
    const mirar = new IntersectionObserver(entradas => {
      entradas.forEach(e => visibles[e.isIntersecting ? 'add' : 'delete'](e.target));
      const [tema, otro] = temas.filter(t => visibles.has(t)), uno = tema && !otro;   // con dos propuestas a la vista no se adivina cuál interesa
      botones.forEach((b, i) => { b.href = uno ? tema.dataset.consulta : base[i]; });
    }, { rootMargin: '-45% 0px -45%' });
    temas.forEach(t => mirar.observe(t));
  });
});

/*
 * NUBES · nubes de verdad que se mueven, sin frenar la página.
 *
 * Cada <canvas class="nube"> es un banco de nubes: una fotografía recortada (gris: cuánta luz tiene la nube;
 * transparencia: su forma) a la que se le da color según la hora. Los tamaños, la luz y los bordes se eligen en el CSS.
 *
 * Las pinta un hilo aparte (el pintor), doce veces por segundo: entre una vez y otra avanzan menos de medio punto, así
 * que a la vista es continuo, y la página queda libre para el scroll. Solo existen las que están cerca de la pantalla.
 *
 * Sin placa de video, todo lo dibuja el procesador. Entonces cada nube se pinta una sola vez, con toda su definición, se
 * guarda como imagen y avanza entera, como una lámina. Lo mismo si la placa es muy floja. Sin WebGL queda la foto,
 * quieta y teñida con CSS.
 */
luego(global => {
  'use strict';

  /* ---------- El pintor ----------
     Corre en un hilo aparte, así que no puede usar nada de afuera: recibe órdenes y avisa con postMessage. */

  const pintor = (yo, bmp) => {
    const VERTICE = `#version 300 es
in vec2 p; out vec2 v;
void main() { v = p; gl_Position = vec4(p.x * 2. - 1., 1. - p.y * 2., 0., 1.); }`;

    const COLOR = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D foto, ruido;
uniform vec4 recorte, bordes;
uniform vec3 c0, c1, c2, c3, piso;
uniform vec2 luz, tam;
uniform float t, fuerza, alfa, brillo, desdePiso, alcance, lisa;
/* La foto se repite sin costura: el último décimo se funde con el primero */
vec4 cielo(vec2 q) {
  vec2 dx = dFdx(q) * .8, dy = dFdy(q) * .8;
  q.x -= .9 * floor(q.x / .9);
  vec4 m = textureGrad(foto, q, dx, dy);
  return q.x < .1 ? mix(textureGrad(foto, q + vec2(.9, 0.), dx, dy), m, smoothstep(0., .1, q.x)) : m;
}
void main() {
  vec2 uv = recorte.xy + v * recorte.zw;
  vec4 n;
  if (fuerza > 0.) {
    /* Cada punto corre con el viento en dos copias desfasadas que se relevan: la nube se hincha y avanza sin saltos. En el
       relevo gana la copia que ahí tiene más nube; mezcladas por igual, las volutas se verían dobles y borrosas */
    vec4 campo = texture(ruido, uv * vec2(1.1, .8) + vec2(.004, -.002) * t);
    vec2 viento = (campo.xy - .5) * vec2(1.3, 1.7) + vec2(.6, -.28);
    float fase = fract(t * .04 + campo.z * 1.2), otra = fract(fase + .5);
    vec4 a = cielo(uv - viento * fuerza * (fase - .5)), b = cielo(uv - viento * fuerza * (otra - .5));
    float k = (abs(fase * 2. - 1.) - .5) * 2.3 + .5 + (b.r * b.a - a.r * a.a) * .62;
    n = mix(a, b, smoothstep(0., 1., k));
  } else n = cielo(uv);
  float claros = texture(ruido, uv * .5 + vec2(-.009, .003) * t).w - .5;
  vec2 d = (v - luz) * tam / alcance;
  float l = clamp(n.r * brillo * (1. + .3 * claros) * (.74 + .5 * exp(-dot(d, d))), 0., 1.1);
  vec3 c = l < .45 ? mix(c0, c1, l / .45) : l < .82 ? mix(c1, c2, (l - .45) / .37) : mix(c2, c3, min(1., (l - .82) / .24));
  if (desdePiso < 1.) c = mix(c, piso, smoothstep(desdePiso, 1., v.y));
  vec4 e = smoothstep(vec4(0.), bordes, vec4(v.y, 1. - v.x, 1. - v.y, v.x));
  float al = n.a * alfa * e.x * e.y * e.z * e.w;
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 190.;
  o = vec4(lisa > 0. ? c : c * al, al);
}`;

    /* Sombra, cuerpo, luz y filo de la nube según la hora */
    const LUCES = {
      luna: [[6, 9, 26], [28, 36, 74], [106, 120, 166], [228, 224, 210]],
      noche: [[7, 11, 32], [21, 27, 66], [54, 64, 116], [138, 146, 190]],
      alba: [[30, 21, 54], [92, 60, 104], [196, 130, 124], [255, 230, 194]]
    };
    const NOMBRES = ['foto', 'ruido', 'recorte', 'bordes', 'c0', 'c1', 'c2', 'c3', 'piso', 'luz', 'tam', 't', 'fuerza', 'alfa', 'brillo', 'desdePiso', 'alcance', 'lisa'];
    const mezclar = (a, b, k) => a.map((c, i) => c.map((v, j) => v + (b[i][j] - v) * k));
    const AJUSTES = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' };
    const enBlanco = () => (typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas'));
    /** Un respiro entre pasos. En una página que todavía no se ve, el navegador atiende los relojes una vez por segundo; los mensajes, enseguida. */
    const respiro = () => new Promise(si => { if (typeof document === 'undefined' || !document.prerendering) return setTimeout(si, 16); const { port1, port2 } = new MessageChannel(); port1.onmessage = () => { port1.close(); si(); }; port2.postMessage(0); });

    /** Ruido suave y sin costuras: hace de viento, de fase y de claros que pasan. */
    let ruido = null;
    const hacerRuido = () => {
      const N = 128, d = new Uint8Array(N * N * 4); let s = 7; const azar = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const octavas = [[4, 0.6], [8, 0.28], [16, 0.12]].map(([q, peso]) => ({ q, peso, en: Array.from({ length: N }, (_, x) => { const X = x / N * q, i = X | 0, f = X - i; return [i, (i + 1) % q, f * f * (3 - 2 * f)]; }) }));
      for (let c = 0; c < 4; c++) {
        const suma = new Float32Array(N * N); let lo = 9, hi = 0;
        for (const { q, peso, en } of octavas) {
          const g = Array.from({ length: q * q }, azar);
          for (let y = 0, n = 0; y < N; y++) { const [j, j1, b] = en[y]; for (let x = 0; x < N; x++) { const e = en[x], i = e[0], i1 = e[1], a = e[2]; suma[n++] += peso * ((g[j * q + i] * (1 - a) + g[j * q + i1] * a) * (1 - b) + (g[j1 * q + i] * (1 - a) + g[j1 * q + i1] * a) * b); } }
        }
        for (const v of suma) { if (v < lo) lo = v; if (v > hi) hi = v; }
        for (let i = 0; i < suma.length; i++) d[i * 4 + c] = (suma[i] - lo) / (hi - lo) * 255;
      }
      return d;
    };

    /** Cada foto se baja una vez; se descomprime acá, lejos de la página. */
    const pedidas = {};
    const abrir = ({ url, datos }) => (datos ? Promise.resolve(datos) : (pedidas[url] = pedidas[url] || fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); }))).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));

    /** Un lienzo de WebGL con lo necesario para pintar nubes: el programa, el ruido y una foto. */
    class Taller {
      constructor(lienzo) { this.lienzo = lienzo; this.gl = lienzo.getContext('webgl2', AJUSTES); if (!this.gl) throw new Error('sin webgl'); }

      async preparar() {
        const { gl } = this, P = gl.createProgram(), aparte = gl.getExtension('KHR_parallel_shader_compile');
        for (const [tipo, codigo] of [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, COLOR]]) { const s = gl.createShader(tipo); gl.shaderSource(s, codigo); gl.compileShader(s); gl.attachShader(P, s); }
        gl.linkProgram(P);
        while (aparte && !gl.isContextLost() && !gl.getProgramParameter(P, aparte.COMPLETION_STATUS_KHR)) await respiro();
        if (gl.isContextLost()) return;
        if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw new Error('programa');
        gl.useProgram(P); this.u = Object.fromEntries(NOMBRES.map(n => [n, gl.getUniformLocation(P, n)]));
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
        const p = gl.getAttribLocation(P, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
        gl.uniform1i(this.u.foto, 0); gl.uniform1i(this.u.ruido, 1); this.texturas = [];
        this.subir(1, ruido = ruido || hacerRuido(), 128);
      }

      subir(unidad, datos, lado) {
        const { gl } = this;
        if (this.texturas[unidad]) gl.deleteTexture(this.texturas[unidad]);
        gl.activeTexture(gl.TEXTURE0 + unidad); gl.bindTexture(gl.TEXTURE_2D, this.texturas[unidad] = gl.createTexture());
        if (lado) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, lado, lado, 0, gl.RGBA, gl.UNSIGNED_BYTE, datos);
        else gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE_ALPHA, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, datos);              // luz y forma: con dos canales alcanza, y ocupa la mitad
        gl.generateMipmap(gl.TEXTURE_2D);
        for (const eje of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, eje, lado ? gl.REPEAT : gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      }

      colgar(im) { this.razon = im.width / im.height; this.puntos = im.width; this.subir(0, im); im.close(); }

      /** El lienzo tiene los puntos justos de la pantalla, salvo que la foto no dé para tanto: más fino que la foto no se ve mejor. Las láminas
          (exacta), siempre: apoyada punto sobre punto queda más nítida, y estirarla al procesador le cuesta cinco veces más. */
      medir(m) {
        const { gl, u, lienzo } = this, base = m.w - m.deriva, zoom = Math.min(1, base / (m.h * this.razon)) / m.zoom; this.m = m;
        this.zw = zoom * m.w / base; this.zh = zoom * this.razon * m.h / base;
        const e = m.exacta ? m.dpr : Math.min(m.dpr, this.puntos * this.zw * 1.25 / m.w, Math.sqrt(m.tope / (m.w * m.h))), [W, H] = m.justo && e === m.dpr ? m.justo : [Math.max(1, Math.round(m.w * e)), Math.max(1, Math.round(m.h * e))];
        if (lienzo.width !== W || lienzo.height !== H) { lienzo.width = W; lienzo.height = H; }
        gl.viewport(0, 0, W, H);
        gl.uniform4f(u.bordes, m.bordes[0], m.bordes[1] * base / m.w, m.bordes[2], m.bordes[3] * base / m.w); gl.uniform2f(u.tam, m.w, m.h); gl.uniform1f(u.alcance, Math.max(base, 700) * m.alcance);
        gl.uniform3f(u.piso, ...m.piso); gl.uniform1f(u.desdePiso, m.desdePiso); gl.uniform1f(u.alfa, m.alfa); gl.uniform1f(u.brillo, m.brillo);
      }

      /** claro: cuánto amaneció, para las nubes del alba. lisa: para guardarla como imagen. */
      pintar({ t = 60, viento = 0, mouse = [0, 0], luz, espejo, claro = 1, lisa = 0 }) {
        const { gl, u, m, zw, zh } = this, base = m.w - m.deriva, mide = zw * base / m.w;
        const ox = (1 - mide) * m.foco + Math.sin(t * 0.011 * m.corre + m.foco * 9) * 0.045 * (1 - mide * 0.4) - (zw - mide) * m.lado, oy = m.alto * Math.max(0, 1 - zh);
        const luces = luz === 'alba' ? mezclar(LUCES.noche, LUCES.alba, claro) : LUCES[luz] || LUCES.luna;
        gl.uniform1f(u.t, t); gl.uniform4f(u.recorte, espejo ? ox + zw : ox, oy, espejo ? -zw : zw, zh);
        gl.uniform2f(u.luz, (m.luzX + mouse[0] * 0.5) * base / m.w + (1 - base / m.w) * m.lado, m.luzY + mouse[1] * 0.35);
        [u.c0, u.c1, u.c2, u.c3].forEach((q, i) => gl.uniform3f(q, luces[i][0] / 255, luces[i][1] / 255, luces[i][2] / 255));
        gl.uniform1f(u.fuerza, viento); gl.uniform1f(u.lisa, lisa);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      soltar() { this.fin = true; const x = this.gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    }

    /* ---------- Vivas: cada una en su lienzo, y un solo reloj para todas ----------
       Doce veces por segundo; treinta mientras la luz sigue al mouse, amanece o el cielo gira */

    const bancos = new Map();
    let reloj = 60, antes = 0, turno = 0, mouse = [0, 0], meta = [0, 0], alba = 0, prisa = 1, anda = true, pausa = false, tiempos = [];
    const pintar = b => { b.claro = b.cierre ? alba : 1; b.taller.pintar({ t: reloj, viento: b.taller.m.viento, mouse, luz: b.luz, espejo: b.espejo, claro: b.claro }); };
    const armar = async b => {
      const foto = abrir(b.foto), taller = b.taller = new Taller(b.lienzo);
      b.lienzo.addEventListener('webglcontextlost', e => { e.preventDefault(); b.lista = false; if (!taller.fin) yo.postMessage({ que: 'perdida', id: b.id }); });
      await taller.preparar(); const im = await foto;
      if (taller.fin || taller.gl.isContextLost()) return im.close();
      taller.colgar(im); taller.medir(b.m); pintar(b); b.lista = true; yo.postMessage({ que: 'lista', id: b.id }); pedir();
    };
    const pedir = (espera = 0) => { if (!turno && !pausa) turno = setTimeout(paso, espera); };
    const paso = () => {
      turno = 0;
      const ahora = performance.now(), dt = Math.min(0.25, (ahora - (antes || ahora)) / 1000), vivas = [...bancos.values()].filter(b => b.lista && b.visible), k = 1 - Math.exp(-dt * 5); antes = ahora;
      if (anda) { reloj += dt * prisa; mouse = mouse.map((v, i) => v + (meta[i] - v) * k); }
      const apuro = Math.abs(prisa) > 1.5 || Math.hypot(meta[0] - mouse[0], meta[1] - mouse[1]) > 0.006 || vivas.some(b => b.cierre && b.luz === 'alba' && Math.abs(alba - b.claro) > 0.002);
      vivas.forEach(pintar);
      if (vivas.length && tiempos) pesar(vivas[0].taller.gl, ahora);
      if (vivas.length && anda) pedir(Math.max(4, (apuro ? 33 : 83) - (performance.now() - ahora))); else antes = 0;
    };
    /** Las primeras veces espera a que la placa termine y toma el tiempo: si es muy floja, mejor láminas. */
    const pesar = (gl, desde) => {
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); tiempos.push(performance.now() - desde);
      if (tiempos.length < 10) return;
      const mejor = tiempos.sort((a, b) => a - b)[2]; tiempos = null; if (mejor > 9) yo.postMessage({ que: 'floja', mejor });
    };

    /* ---------- Láminas: todas en el mismo taller, de a una ---------- */

    let taller = null, cola = Promise.resolve(), pendientes = 0, cierre = 0;
    /** Los pedazos donde hay nube, en casilleros como los que arma el navegador sin placa. Lo vacío no se manda: transparente y todo, cada cuadro gastaría en copiarlo. */
    const recortar = (puntos, W, H, L = 256) => {
      const p = new Uint32Array(puntos.buffer), trozos = [], fila = (x, y, w) => p.subarray((H - 1 - y) * W + x, (H - 1 - y) * W + x + w);   // las filas vienen de abajo hacia arriba
      const hay = (x, y) => { for (let j = y; j < Math.min(H, y + L); j++) for (const v of fila(x, j, Math.min(L, W - x))) if (v >>> 25) return true; return false; };
      for (let y = 0; y < H; y += L) for (let x = 0, desde = -1; x < W + L; x += L) {
        if (x < W && hay(x, y)) { if (desde < 0) desde = x; continue; }
        if (desde < 0) continue;
        const w = Math.min(W, x) - desde, h = Math.min(L, H - y), arriba = trozos.find(t => t.x === desde && t.w === w && t.y + t.h === y);
        if (arriba) arriba.h += h; else trozos.push({ x: desde, y, w, h }); desde = -1;
      }
      for (const t of trozos) { const suyos = new Uint32Array(t.w * t.h); for (let j = 0; j < t.h; j++) suyos.set(fila(t.x, t.y + j, t.w), (t.h - 1 - j) * t.w); t.imagen = bmp(suyos, t.w, t.h); }
      return trozos;
    };
    const lamina = async o => {
      const foto = abrir(o.foto); foto.catch(() => {});
      if (!taller || taller.gl.isContextLost()) { const nuevo = new Taller(enBlanco()); await nuevo.preparar(); taller = nuevo; }
      const im = await foto; if (o.sirve && !o.sirve()) throw new Error('tarde');
      taller.colgar(im); taller.medir(o.m); taller.pintar({ viento: o.viento, luz: o.luz, espejo: o.espejo, claro: o.claro, lisa: 1 });
      const { gl, lienzo: { width: W, height: H } } = taller, puntos = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, puntos);
      yo.postMessage({ que: 'lamina', id: o.id, vez: o.vez, W, H, trozos: recortar(puntos, W, H) });
    };

    const ORDENES = {
      armar(b) { bancos.set(b.id, b); armar(b).catch(() => { if (bancos.get(b.id) === b) yo.postMessage({ que: 'falla', id: b.id }); }); },
      medir({ id, m }) { const b = bancos.get(id); if (!b) return; b.m = m; if (b.lista) { b.taller.medir(m); pintar(b); } },
      ver({ id, visible }) { const b = bancos.get(id); if (b) { b.visible = visible; pedir(); } },
      soltar({ id }) { const b = bancos.get(id); if (b) { bancos.delete(id); b.lista = false; if (b.taller) b.taller.soltar(); } },
      cambio(m) { if (m.meta) meta = m.meta; if ('alba' in m) alba = m.alba; if ('prisa' in m) prisa = m.prisa; if ('anda' in m) anda = m.anda; if ('pausa' in m) { pausa = m.pausa; antes = 0; } pedir(); },
      lamina(o) {
        pendientes++; clearTimeout(cierre);
        cola = cola.then(() => lamina(o)).catch(() => yo.postMessage({ que: 'falla', id: o.id, vez: o.vez })).then(() => { if (!--pendientes) cierre = setTimeout(() => { if (taller) taller.soltar(); taller = null; }, 6000); });
      },
      /** ¿Hay WebGL de este lado, y lo hace la placa o el procesador? */
      probar() {
        const probar = ajustes => { const gl = enBlanco().getContext('webgl2', ajustes); if (!gl) return false; const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); return true; };
        let r = 'no'; try { r = probar({ ...AJUSTES, failIfMajorPerformanceCaveat: true }) ? 'placa' : probar(AJUSTES) ? 'procesador' : 'no'; } catch { /* sin WebGL en este hilo */ }
        yo.postMessage({ que: 'prueba', r });
      }
    };
    yo.onmessage = ({ data }) => ORDENES[data.que](data);
  };

  /* ---------- La página: qué nubes hacen falta, dónde están y con qué luz ---------- */

  const raiz = document.documentElement, viva = raiz.classList.contains('viva'), chica = Math.min(screen.width, screen.height) < 600, { bmp } = global.Pulso;
  const guardar = v => { try { localStorage.setItem('placa', v); } catch { /* sin permiso para guardar: se averigua cada vez */ } };
  const leer = () => { try { return localStorage.getItem('placa'); } catch { return null; } };
  const ahorra = !!(navigator.connection && navigator.connection.saveData);

  /* Forma de cada foto y anchos en que está guardada: cada pantalla baja la más chica que la llena */
  const FOTOS = { torre: [1.8, ['-chica', 1200], ['', 2000], ['-grande', 3200]], orilla: [1.8, ['-chica', 1200], ['', 2000], ['-grande', 3200]], cerca: [5.7, ['-chica', 1400], ['', 2560]], suelta: [2.42, ['-chica', 1200], ['', 2000]] };
  const LLENAS = /^(cerca|suelta)$/;                                     // tienen nube hasta el borde de arriba: ahí siempre se difuminan
  const locales = {};
  /** La foto que hace falta. Con la página abierta desde el disco, el navegador no deja leerlas y vienen en un script. */
  const foto = (nombre, m) => {
    const [razon, ...anchos] = FOTOS[nombre] || [1.8, ['', 2000]];
    if (location.protocol === 'file:') return (locales[nombre] = locales[nombre] || new Promise((si, no) => { const s = document.createElement('script'); s.src = `assets/js/nubes/${nombre}.js`; s.onload = si; s.onerror = no; document.head.append(s); }).then(() => ({ datos: new Blob([Uint8Array.from(atob(global.NUBES_LOCALES[nombre]), c => c.charCodeAt(0))], { type: 'image/webp' }) })));
    const falta = m.w * m.dpr / (Math.min(1, m.w / (m.h * razon)) / m.zoom), [sufijo] = ahorra ? anchos[0] : anchos.find(a => a[1] >= falta * 0.8) || anchos[anchos.length - 1];
    return Promise.resolve({ url: new URL(`assets/img/nubes/${nombre}${sufijo}.webp`, document.baseURI).href });
  };

  const bancos = [...document.querySelectorAll('canvas.nube')].map((lienzo, id) => ({ id, lienzo, limpio: lienzo.cloneNode(), foto: lienzo.dataset.nube, luz: lienzo.dataset.luz, espejo: 'espejo' in lienzo.dataset, cierre: !!lienzo.closest('[data-cierre]'), claro: 1, visible: false, armado: 0, lista: false, x: 0 }));
  if (!bancos.length) return;
  const de = e => bancos.find(b => b.lienzo === e.target), distancia = ({ boundingClientRect: r }) => Math.max(0, r.top - innerHeight, -r.bottom);
  let decir = null, cerrar = () => {}, aparte = true, laminas = false, luzAlba = 0, prisa = 1, veces = 0;

  const medir = b => {
    const { lienzo } = b, s = getComputedStyle(lienzo), w = lienzo.clientWidth, h = lienzo.clientHeight;
    if (!w || !h) return null;
    const n = (k, d) => { const v = parseFloat(s.getPropertyValue(k)); return Number.isNaN(v) ? d : v; }, piso = s.getPropertyValue('--piso').trim().match(/[\da-f]{2}/gi);
    b.deriva = n('--deriva', 0); b.lado = s.right === '0px' && s.left !== '0px' ? 1 : 0; b.corre = n('--corre', 1);
    return { w, h, justo: b.justo, exacta: laminas && !chica, dpr: Math.min(global.devicePixelRatio || 1, 2), tope: chica ? 1.5e6 : 5e6, deriva: b.deriva, lado: b.lado, alfa: n('--alfa', 1), brillo: n('--brillo', 1), corre: b.corre, viento: n('--viento', 0.018),
      bordes: ['--b-arriba', '--b-derecha', '--b-abajo', '--b-izquierda'].map((k, i) => !i && LLENAS.test(b.foto) && n(k, 0) < 0.1 ? 0.45 : Math.max(1e-6, n(k, 0))),
      foco: n('--foco', 0.5), alto: n('--desde', 0), zoom: n('--zoom', 1), luzX: n('--luz-x', 0.5), luzY: n('--luz-y', 0.3), alcance: n('--alcance', 0.6), piso: piso ? piso.map(v => parseInt(v, 16) / 255) : [0, 0, 0], desdePiso: n('--desde-piso', 2) };
  };

  const armar = b => {
    if (b.armado || !decir) return;
    b.armado = ++veces; b.m = null; b.lienzo.classList.toggle('nube--lamina', laminas);
    observar(b.lienzo);                                                  // enseguida avisa la medida justa, y ahí se encarga
  };
  const encargar = (b, antes) => {
    const vez = b.armado = ++veces;
    foto(b.foto, b.m).then(f => {
      if (b.armado !== vez || !(antes || decir)) return;
      const orden = { id: b.id, vez, foto: f, luz: b.luz, espejo: b.espejo, cierre: b.cierre, claro: b.claro, m: b.m };
      if (antes) return antes({ que: 'lamina', viento: laminas ? 0 : b.m.viento, sirve: () => document.prerendering, ...orden });
      if (laminas) return decir({ que: 'lamina', ...orden });
      const lienzo = aparte ? b.lienzo.transferControlToOffscreen() : b.lienzo;
      decir({ que: 'armar', lienzo, visible: b.visible, ...orden }, aparte ? [lienzo] : []);
    }).catch(() => rendirse(b));
  };
  /** Cambia el elemento de un banco por otro que ocupa el mismo lugar. */
  const cambiar = (b, nuevo) => {
    for (const o of [cerca, lejos, ver, tamano]) o.unobserve(b.lienzo);
    if (b.quieta) nuevo.style.cssText = 'transition: none; translate: none';
    b.lienzo.replaceWith(nuevo); b.lienzo = nuevo; for (const o of [cerca, lejos, ver]) o.observe(nuevo);
  };
  /** Un lienzo soltado no se vuelve a usar: en su lugar queda uno limpio, listo para cuando haga falta. */
  const desarmar = b => {
    if (!b.armado) return;
    if (decir) decir({ que: 'soltar', id: b.id });
    clearTimeout(b.espera); Object.assign(b, { armado: 0, lista: false, x: 0 }); cambiar(b, b.limpio.cloneNode());
  };
  /** Sin WebGL: la foto, teñida con CSS. */
  const rendirse = b => {
    if (!bancos.includes(b)) return;
    if (b.quieta) { b.lienzo.remove(); bancos.splice(bancos.indexOf(b), 1); return; }
    const i = document.createElement('i'); i.className = `${b.limpio.className} nube--foto`; i.dataset.luz = b.luz; i.setAttribute('aria-hidden', 'true');
    i.style.setProperty('--foto', `url("${new URL(`assets/img/nubes/${b.foto}.webp`, document.baseURI).href}")`);
    b.lienzo.replaceWith(i); bancos.splice(bancos.indexOf(b), 1);
  };
  /** El alba del cierre, en láminas: la nube ya está pintada de día y se enciende a medida que asoma. */
  const amanecer = () => {
    const k = Math.min(1, Math.max(0, (luzAlba - 0.16) / 0.28)), v = k * k * (3 - 2 * k);
    for (const b of bancos) if (b.cierre && b.luz === 'alba') for (const { style } of [b.lienzo, b.limpio]) { style.opacity = laminas ? v.toFixed(3) : ''; style.transition = laminas ? 'none' : ''; }
  };

  const cerca = new IntersectionObserver(es => es.filter(e => e.isIntersecting).sort((a, b) => distancia(a) - distancia(b)).map(de).filter(Boolean).forEach(armar), { rootMargin: '110% 0px' });
  const lejos = new IntersectionObserver(es => es.forEach(e => { const b = de(e); if (b && !e.isIntersecting) desarmar(b); }), { rootMargin: '270% 0px' });
  const ver = new IntersectionObserver(es => es.forEach(e => { const b = de(e); if (!b) return; b.visible = e.isIntersecting; if (b.armado && decir) decir({ que: 'ver', id: b.id, visible: b.visible }); }));
  const tamano = new ResizeObserver(es => es.forEach(e => {
    const b = de(e), px = e.devicePixelContentBoxSize, antes = b && b.m; if (!b || !b.armado || !decir) return;
    b.justo = px && px[0] && global.devicePixelRatio <= 2 ? [px[0].inlineSize, px[0].blockSize] : null;
    const m = medir(b); if (!m || (antes && m.w === antes.w && m.h === antes.h && m.dpr === antes.dpr && (!laminas || String(m.justo) === String(antes.justo)))) return;
    b.m = m; clearTimeout(b.espera);
    if (!antes) encargar(b); else if (laminas) b.espera = setTimeout(() => encargar(b), 220); else decir({ que: 'medir', id: b.id, m });
  }));
  const observar = e => { try { tamano.observe(e, { box: 'device-pixel-content-box' }); } catch { tamano.observe(e); } };

  /** Los pedazos que mandó el pintor, listos para mostrarse, en un elemento que ocupa el lugar del lienzo. */
  const juntar = async (b, { W, H, trozos }) => {
    const n = document.createElement('div'), partes = trozos.map(({ x, y, w, h, imagen }) => { const i = new Image(); i.alt = ''; i.style.cssText = `left:${x / W * 100}%;top:${y / H * 100}%;width:${w / W * 100}%;height:${h / H * 100}%`; i.src = URL.createObjectURL(imagen); return i; });
    try { await Promise.all(partes.map(global.Pulso.lista)); } finally { partes.forEach(i => URL.revokeObjectURL(i.src)); }
    for (const a of b.lienzo.attributes) n.setAttribute(a.name, a.value);
    n.append(...partes); return n;
  };
  const relevar = b => { if (b.quieta) b.quieta.remove(); b.quieta = null; };

  const AVISOS = {
    lista(b) {
      b.lista = true; if (!b.quieta) return b.lienzo.classList.add('nube--lista');
      requestAnimationFrame(() => requestAnimationFrame(() => { if (b.lista) { b.lienzo.classList.add('nube--lista'); relevar(b); } }));   // dos cuadros después ya llegó su dibujo: una reemplaza a la otra sin que se note
    },
    /** Llegó pintada: ocupa el lugar del lienzo. Al procesador, una imagen le cuesta la tercera parte que un <canvas>. */
    async lamina(b, m) {
      let n; try { n = await juntar(b, m); } catch { if (b.armado === m.vez) rendirse(b); return; }
      if (b.armado !== m.vez) return;
      cambiar(b, n); observar(n); if (!document.prerendering) void n.offsetWidth; b.lista = true; n.classList.add('nube--lista'); relevar(b);
    },
    falla(b, { vez }) { if (!vez || vez === b.armado) rendirse(b); },
    perdida(b) { desarmar(b); if (b.visible) armar(b); },                 // el sistema reinició la placa: se empieza de nuevo
    floja() { guardar('floja'); laminas = true; bancos.forEach(desarmar); amanecer(); mirar(); }
  };
  const oir = m => { const b = 'id' in m && bancos.find(x => x.id === m.id); if (AVISOS[m.que] && (b || !('id' in m))) AVISOS[m.que](b, m); };
  const mirar = () => bancos.forEach(b => { for (const o of [cerca, lejos, ver]) { o.unobserve(b.lienzo); o.observe(b.lienzo); } });

  /** Abre un pintor: en un hilo aparte o, si el navegador no puede, en este. */
  const abrirPintor = (enHilo, escuchar) => {
    if (enHilo) {
      const url = URL.createObjectURL(new Blob([`(${pintor})(self, ${bmp})`], { type: 'text/javascript' })), w = new Worker(url);
      w.addEventListener('message', () => URL.revokeObjectURL(url), { once: true }); w.onmessage = e => escuchar(e.data); w.onerror = () => escuchar({ que: 'prueba', r: 'no' });
      cerrar = () => w.terminate(); return (m, t) => w.postMessage(m, t);
    }
    const yo = { postMessage: m => setTimeout(() => escuchar(m)) }; pintor(yo, bmp); cerrar = () => {}; return m => yo.onmessage({ data: m });
  };

  /* Primero, la página. La placa de video tarda en despertar y frena todo lo que se esté dibujando: la despierta el pintor, desde su hilo */
  const empezar = () => {
    const enHilo = typeof HTMLCanvasElement.prototype.transferControlToOffscreen === 'function'; let resuelto = false, probando = null;
    const seguir = r => {
      if (resuelto) return; resuelto = true; clearTimeout(apuro);
      aparte = enHilo && r !== 'no'; if (r === 'no') { cerrar(); const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true }); r = gl ? 'placa' : 'procesador'; const x = gl && gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); probando = abrirPintor(false, oir); }
      const floja = leer() === 'floja' && r === 'placa'; laminas = r !== 'placa' || floja; guardar(r !== 'placa' ? 'no' : floja ? 'floja' : 'si');
      if (!laminas) bancos.forEach(desarmar);                              // lo que se adelantó creyendo que no había placa
      raiz.classList.toggle('llana', r !== 'placa'); raiz.classList.add('placa-lista'); dispatchEvent(new Event('placa'));
      decir = probando; decir({ que: 'cambio', alba: luzAlba, anda: viva, pausa: document.hidden, prisa });
      amanecer(); mirar();
    };
    const apuro = setTimeout(() => seguir('no'), 4000);
    try { probando = abrirPintor(enHilo, m => (m.que === 'prueba' ? seguir(m.r) : oir(m))); probando({ que: 'probar' }); } catch { seguir('no'); }
  };
  const terminar = () => {
    bancos.forEach(desarmar); for (const o of [cerca, lejos, ver, tamano]) o.disconnect(); cerrar(); decir = null;
  };
  /* Si las nubes ya estaban pintadas al llegar, el pintor espera a que termine el paso de una página a otra: despertar a la placa en el medio lo cortaría */
  let paso = null; addEventListener('pagereveal', e => { paso = e.viewTransition; });
  requestAnimationFrame(() => requestAnimationFrame(() => { if (paso && bancos.some(b => b.quieta || b.lista)) paso.finished.then(empezar, empezar); else empezar(); }));

  /* ---------- La página que se prepara antes del clic ----------
     El navegador la arma sin mostrarla y, hasta que se la ve, sin otros hilos (lo pide la cabeza de cada página). Las nubes que van a estar a la vista al llegar las pinta
     igual este, que todavía no frena a nadie: sin placa, la lámina definitiva; con placa, una imagen quieta del instante en que arranca la que se
     mueve, que después ocupa su lugar. */
  const adelantar = () => {
    const sabe = leer(), p = global.devicePixelRatio || 1; if (!sabe || !document.prerendering || location.protocol === 'file:') return;
    laminas = sabe !== 'si';
    const pintar = abrirPintor(false, async m => {
      const b = bancos.find(x => x.id === m.id); if (!b || b.armado !== m.vez) return;
      if (m.que !== 'lamina') return desarmar(b);
      if (laminas) return AVISOS.lamina(b, m);
      let n = null; try { n = await juntar(b, m); } catch { /* queda para cuando se la vea */ }
      if (b.armado !== m.vez) return;
      if (n) { n.classList.add('nube--lista'); b.quieta = n; } desarmar(b); if (n) b.lienzo.before(n);
    });
    for (const b of bancos) {
      const lugar = () => b.lienzo.getBoundingClientRect(), { top, bottom } = lugar(); if (bottom <= 0 || top >= innerHeight) continue;
      b.lienzo.classList.toggle('nube--lamina', laminas); const r = lugar();
      b.justo = p <= 2 ? [Math.round(r.right * p) - Math.round(r.left * p), Math.round(r.bottom * p) - Math.round(r.top * p)] : null;
      b.m = medir(b); if (b.m) encargar(b, pintar);
    }
  };
  if (document.prerendering) document.fonts.ready.then(adelantar);

  /* La luz sigue al mouse, y las láminas avanzan de a un punto entero de la pantalla: nítidas y casi gratis (en una fracción, sin placa, cuestan el triple) */
  let mouse = null, ultimo = 0;
  if (viva && matchMedia('(hover: hover) and (pointer: fine)').matches) addEventListener('pointermove', e => {
    if (laminas || !decir) return;
    if (!mouse) requestAnimationFrame(() => { if (decir) decir({ que: 'cambio', meta: mouse }); mouse = null; });
    mouse = [e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5];
  }, { passive: true });
  const deslizar = () => {
    const ahora = performance.now() / 1000, dt = Math.min(0.3, ahora - ultimo), p = global.devicePixelRatio || 1; ultimo = ahora;
    if (!laminas) return;
    for (const b of bancos) {
      if (!b.lista || !b.visible) continue;
      b.t = (b.t === undefined ? b.id * 17 : b.t) + dt * Math.min(1.8, Math.abs(b.corre)) * Math.min(12, Math.abs(prisa));
      const x = Math.round((0.5 - 0.5 * Math.cos(b.t / 20)) * b.deriva * p) / p * (b.lado ? 1 : -1);
      if (x !== b.x) { b.x = x; b.lienzo.style.transform = `translateX(${x}px)`; }
    }
  };
  if (viva) global.Pulso.sumar(deslizar);

  /* Guardada para «atrás», la página suelta el pintor y la placa (el navegador presta pocas a la vez) y los pide de nuevo al volver */
  addEventListener('pagehide', e => { if (e.persisted) terminar(); });
  addEventListener('pageshow', e => { if (e.persisted) empezar(); });
  document.addEventListener('visibilitychange', () => { if (decir) decir({ que: 'cambio', pausa: document.hidden }); });

  global.Nubes = {
    bancos,
    /** El alba del cierre, de 0 a 1 («vida»). */
    alba(v) {
      if (Math.abs(v - luzAlba) <= 0.002 && (v === luzAlba || (v > 0 && v < 1))) return;
      luzAlba = v; if (laminas) amanecer(); else if (decir) decir({ que: 'cambio', alba: v });
    },
    get prisa() { return prisa; }, set prisa(v) { prisa = v; if (laminas) deslizar(); else if (decir) decir({ que: 'cambio', prisa: v }); },
    get laminas() { return laminas; }
  };
});

/*
 * VIDA · lo que se mueve con la persona.
 *
 * Una noche que pasa: bajar la página es avanzar en el tiempo, de la noche cerrada al alba. El cielo va lento y
 * nunca llega; los instrumentos (rueda, arco, láminas, logo) van hasta su lugar exacto y se quedan. El texto no
 * se mueve. Cada escena recibe un número, --p, de 0 a 1, y el dibujo de cada una está en el CSS.
 * Sin html.viva (con «menos movimiento» en el sistema) todo aparece ya en su lugar.
 * El navegador puede preparar la página antes del clic, sin mostrarla: lo que se ve una sola vez espera a que se la vea.
 */
luego(global => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const raiz = document.documentElement;
  const entre = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mezcla = (a, b, k) => a + (b - a) * k;
  const aparte = f => { try { return f(); } catch (e) { console.error(e); } };
  const viva = raiz.classList.contains('viva'), llana = () => raiz.classList.contains('llana');   // llana: sin placa de video («nubes»)
  const al_verla = f => { if (document.prerendering) document.addEventListener('prerenderingchange', f, { once: true }); else f(); };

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
    conciliar();
    const s = envion; if (!s) return false;
    if (s.en) s.meta = entre(s.en.getBoundingClientRect().top + scrollY - s.aire, 0, tope());                 // el destino puede acomodarse mientras se llega
    const x = s.y - s.meta, k = Math.max(s.prisa, Math.min(16, 640 / Math.abs(x))), c = s.v + k * x, e = Math.exp(-k * dt), punto = devicePixelRatio || 1;   // un resorte sin rebote, que en los últimos puntos no se demora
    s.y = s.meta + (x + c * dt) * e; s.v = (s.v - c * k * dt) * e;
    const fin = Math.abs(s.y - s.meta) < 0.5 && Math.abs(s.v) < 40;
    posar(fin ? s.meta : Math.round(s.y * punto) / punto); s.puesta = scrollY; if (fin) soltar();
    return !fin;
  }
  if (viva && !/^(Mac|iP)/.test(navigator.platform)) addEventListener('wheel', e => {               // en una Mac la ruedita ya viene suave
    if (e.deltaMode || !e.deltaY) return;                                                  // y Firefox trae la suya
    const d = e.deltaY, largo = Math.abs(d), w = Math.abs(e.wheelDeltaY || 0);
    if (e.timeStamp - rodo > 250) saltos = w > 45 && largo > 12 && Math.abs(w - largo) > 2 && Math.abs(w - largo * 3) > 4;   // un mouse manda saltos enteros; el panel táctil, de a poquito. Con zoom, los dos números se achican juntos
    rodo = e.timeStamp;
    if (!saltos || !e.cancelable || e.defaultPrevented || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey || (global.visualViewport && visualViewport.scale > 1.01) || (e.target.closest && e.target.closest('dialog, .lugares'))) return;
    e.preventDefault(); conciliar();
    const y = envion ? envion.y : scrollY, suma = envion && !envion.en && (envion.meta - y) * d > 0;          // girar para el otro lado manda enseguida
    envion = { y, v: envion ? envion.v : 0, meta: entre((suma ? envion.meta : y) + d, 0, tope()), prisa: RUEDITA, puesta: scrollY };
    pedir();
  }, { passive: false });
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, soltar, { capture: true, passive: true });
  addEventListener('wheel', () => { if (envion && 'en' in envion) soltar(); }, { capture: true, passive: true });   // en pleno viaje a una sección, manda la mano: con el mouse y con el panel táctil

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
    const y = scrollY; if (a.hash && a.hash === location.hash) location.replace(a.hash); else if (a.hash) location.hash = a.hash; else if (location.hash) history.pushState(null, '', location.pathname + location.search);
    posar(y); llevar(en, !e.detail || e.pointerType === '');                               // con el teclado, sin viaje
  });

  /* ---------- Escenas ----------
     El número se anota en las piezas que lo usan (data-mueve) y no en la sección entera, para no recalcular también sus textos. */

  const escenas = $$('[data-escena]').map(e => { const m = $$('[data-mueve]', e); return { e, d: e.dataset, en: m.length ? m : [e], p: null, meta: 0, cerca: false }; });
  const anotar = (s, p) => { if (p !== s.p) { s.p = p; for (const x of s.en) { x.style.setProperty('--p', p.toFixed(4)); x.classList.toggle('entero', p === 1); } } };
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
      const meta = viva ? s.meta : 1, p = s.p === null || !viva ? meta : acercar(s.p, meta, dt, s === final ? 14 : envion ? 18 : 9);
      anotar(s, p);
      if (p !== meta) sigue = true;
    }
    if (!cielo) return sigue;
    /* La noche se ahonda donde se lee, y al final aclara. Lo que está tapado del todo no se dibuja */
    const luz = final ? (viva ? final.p : final.meta) : 0; dia = entre((luz - 0.1) / 0.88) ** 1.4;
    if (llana()) {                                                                       // de a un cielo por vez, y un velo liso para pasar de uno a otro («Sin placa de video», en mediocielo.css)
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
     los signos con sus divisiones pasan a un dibujo aparte, donde gira cada uno por su cuenta («Sin placa de video», en mediocielo.css) */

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
    if (!viva || !brillo || !brillo.animate) return;
    let visible = false, luz = null; new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(logo);
    addEventListener('scroll', () => { if (luz && luz.playState === 'running') luz.updatePlaybackRate(5); }, { passive: true });     // al bajar, termina enseguida: el logo ya está en viaje
    const pasar = () => {
      if (visible && !document.hidden && Y < 24) luz = brillo.animate([{ visibility: 'visible', transform: 'translateX(-90px) skewX(-18deg)' }, { visibility: 'visible', transform: 'translateX(560px) skewX(-18deg)' }], { duration: 1650, easing: 'cubic-bezier(.45, 0, .2, 1)' });
      setTimeout(pasar, 7500);
    };
    setTimeout(pasar, 1500);
  });

  /* ---------- La rueda: se pone en hora al llegar y se inclina hacia el puntero ---------- */

  aparte(() => {
    const rueda = $('[data-rueda]');
    if (!viva || !rueda) return;
    const conMouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
    al_verla(() => {
      if (llana() || !rueda.animate) return;
      const curva = 'cubic-bezier(.23, 1, .32, 1)', capas = conMouse ? $$('.rueda__capa', rueda) : [rueda];
      const giros = capas.map((c, i) => { const t = getComputedStyle(c).transform, base = t === 'none' ? '' : t; return c.animate([{ transform: `${base} rotate(-15deg)` }, { transform: `${base} rotate(0deg)` }], { duration: 1500 + i * 180, easing: curva }); });
      addEventListener('placa', () => { if (llana()) giros.forEach(g => g.cancel()); }, { once: true });
    });
    if (!conMouse) return;
    let meta = [0, 0], v = [0, 0], x = [0, 0], visible = true;                          // resorte: rigidez 60, amortiguación 14
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(rueda);
    addEventListener('pointermove', e => { if (!visible || llana()) return; meta = [(e.clientX / innerWidth - 0.5) * 7, (0.5 - e.clientY / innerHeight) * 5]; pedir(); }, { passive: true });
    tareas.push(dt => {
      if (llana()) { if (x[0] || x[1]) { x = [0, 0]; rueda.style.transform = ''; } return false; }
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
        const meta = viva ? m : 1, p = v[i] === null || !viva ? meta : acercar(v[i], meta, dt, envion ? 12 : 6, llana() ? 0.015 : 0.0006);
        if (p !== v[i]) { v[i] = p; dibujo.style.setProperty(`--a${i}`, p.toFixed(4)); const c = llana() && capas[i] && $(capas[i], dibujo); if (c) c.classList.toggle('lista', p === 1); }
        if (p !== meta) sigue = true;
      });
      return sigue;
    });
  });

  /* ---------- Cada tanto, una estrella fugaz ---------- */

  aparte(() => {
    if (!viva || !cielo || !cielo.animate) return;
    const e = document.createElement('i'), azar = (a, b) => a + Math.random() * (b - a);
    e.className = 'cielo__fugaz'; cielo.append(e);
    const pasar = () => {
      if (!document.hidden && dia < 0.2) {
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

  let freno = 0;                                                                         // .corre: mientras dura el scroll, nada reacciona al mouse que le pasa por encima
  const correr = () => { if (!freno) raiz.classList.add('corre'); clearTimeout(freno); freno = setTimeout(() => { freno = 0; raiz.classList.remove('corre'); }, 140); };
  addEventListener('scroll', () => { pedir(); correr(); }, { passive: true });
  addEventListener('resize', pedir, { passive: true });
  document.addEventListener('visibilitychange', pedir);
  pedir();
});
