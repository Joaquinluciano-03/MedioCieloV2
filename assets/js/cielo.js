/*
 * cielo.js · el cielo de un momento y un lugar. Sin dependencias.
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
(global => {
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
})(globalThis);
