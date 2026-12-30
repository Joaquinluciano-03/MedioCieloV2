/*
 * firmamento.js · el cielo de esta noche sobre Buenos Aires, como fondo.
 *
 * Estrellas reales hasta magnitud 5,2 en proyección estereográfica, mirando al sur. El encuadre se
 * elige solo: la Cruz del Sur siempre a la vista, Orión o Escorpio cuando están sobre el horizonte,
 * y las figuras lejos del texto. Debajo de esa magnitud hay polvo sintético, más denso donde de
 * verdad pasa la Vía Láctea. Detrás de cada renglón de la primera pantalla el cielo se apaga, para
 * que ninguna estrella parezca un punto de la frase. Se dibuja una vez y queda quieto.
 *
 * Salen dos cielos, opacos y con su degradado: el de la llegada, con esos claros, y el de donde se lee, más hondo y con
 * todas las estrellas. Las que titilan van aparte, encima (pulso.js).
 */
(global => {
  'use strict';

  const RAD = Math.PI / 180, LAT = -34.6037, LON = -58.3816;
  const { FIGURAS, abrir } = global.ESTRELLAS;
  const DIBUJADAS = ['Cruz del Sur', 'Centauro', 'Orión', 'Escorpio', 'Can Mayor'];

  /* El fondo de cada cielo, de arriba abajo; el primero es el mismo degradado de .cielo en el CSS */
  const NOCHE = [[0, '#070b20'], [0.32, '#0c1333'], [0.66, '#171d49'], [1, '#262c61']], HONDO = [[0, '#06091a'], [0.32, '#090e26'], [0.55, '#0b112f'], [0.66, '#0d1334'], [1, '#141a42']];

  /* Plano de la galaxia en ejes ecuatoriales J2000 */
  const GALAXIA = [[-0.0548756, 0.4941094, -0.8676661], [-0.8734371, -0.4448296, -0.1980764], [-0.4838350, 0.7469822, 0.4559838]];

  const rotar = (m, i, j, g) => {
    const c = Math.cos(g), s = Math.sin(g);
    for (let k = 0; k < 3; k++) { const a = m[i][k], b = m[j][k]; m[i][k] = a * c - b * s; m[j][k] = a * s + b * c; }
  };
  const aplicar = (m, v, i = 0) => m.map(f => f[0] * v[i] + f[1] * v[i + 1] + f[2] * v[i + 2]);
  const promedio = l => l.reduce((t, p) => t + p, 0) / l.length;
  const aSegmento = (x, y, [a, b, c, d]) => { const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1))); return Math.hypot(x - a - t * (c - a), y - b - t * (d - b)); };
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

  function grano() {
    const c = document.createElement('canvas'), n = c.width = c.height = 128, x = c.getContext('2d'), d = x.createImageData(n, n), r = azar(7);
    for (let i = 0; i < d.data.length; i += 4) { d.data.fill(255, i, i + 3); d.data[i + 3] = r() * 2.4; }
    x.putImageData(d, 0, 0); return c;
  }

  class Firmamento {
    /**
     * bloques y rueda: lo que hay encima, de lo que se alejan las figuras. renglones: otras
     * letras que también necesitan fondo limpio. zonas: bloques que cambian de contenido, medidos enteros.
     * suelo: lo que está debajo del horizonte. figuras: el <svg> donde se dibujan las constelaciones.
     * sobra: función que da el cielo de más por lado, en px, para que al girar no se vean los bordes. nubes: qué parte de
     * abajo de la pantalla tapan las nubes, de 0 a 1, para que ninguna figura quede a medias. hondo: el <canvas> del cielo de
     * donde se lee. alPintar: se llama con cada dibujo y recibe las estrellas que se ven a simple vista: [x, y, magnitud, tono].
     */
    constructor(lienzo, { densidad = 1, bloques = [], zonas = [], renglones = [], rueda = null, suelo = null, figuras = null, hondo = null, sobra = () => 0, nubes = 0.23, alPintar = null } = {}) {
      Object.assign(this, { lienzo, hondo, densidad, bloques, zonas, renglones, rueda, suelo, figuras, margen: sobra, nubes, alPintar, cat: abrir() });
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
      const { clientWidth: W, clientHeight: H } = this.lienzo.parentNode, sobra = this.margen(), w = W - 2 * sobra, h = H - 2 * sobra;
      if (!W || !H || (w === this.w && h === this.h && sobra === this.sobra)) return false;
      this.sobra = sobra;
      this.dpr = Math.min(global.devicePixelRatio || 1, 2);
      this.w = w; this.h = h; this.W = Math.round(W * this.dpr); this.H = Math.round(H * this.dpr);
      return true;
    }

    /** Pasa las estrellas a un lienzo opaco, sobre su degradado. Un grano apenas visible evita que el degradado se vea en franjas. */
    estampar(lienzo, tonos, astros, fuerza) {
      const { W, H, h, dpr, sobra: s } = this;
      if (lienzo.width !== W || lienzo.height !== H) { lienzo.width = W; lienzo.height = H; }
      const x = lienzo.getContext('2d', { alpha: false }), g = x.createLinearGradient(0, s * dpr, 0, (s + h) * dpr);
      tonos.forEach(t => g.addColorStop(...t));
      x.globalAlpha = 1; x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.fillStyle = x.createPattern(this.grano = this.grano || grano(), 'repeat'); x.fillRect(0, 0, W, H);
      x.globalAlpha = fuerza; x.drawImage(astros, 0, 0);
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
      const cerca = (distancia, alcance) => Math.max(0, 1 - distancia / alcance), hilos = this.hilos();
      return ([x, y]) => {
        let n = Math.max(0, izquierda - x, x - w + derecha, arriba - y, y - h + abajo) / 60;
        for (const [a, b, c, d] of bloques) n = Math.max(n, cerca(Math.hypot(Math.max(0, a - x, x - c), Math.max(0, b - y, y - d)), 34));
        if (R && y < techo + r.height) {
          const lejania = Math.hypot(x - r.left - R, y - techo - R) / R;            // el aro va de 0,7 a 1 radio
          n = Math.max(n, cerca(Math.max(0, 0.705 - lejania, lejania - 0.99) * R, 16));
        }
        if (R && r.height < r.width * 0.8 && y > techo + r.height - 20) n = 1;                        // media rueda: debajo del horizonte está el formulario
        for (let i = 0; n < 1 && i < hilos.length; i++) n = Math.max(n, cerca(aSegmento(x, y, hilos[i]), 20));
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
      let mejor = { costo: Infinity };
      for (const aumento of [1, 0.87, 0.75]) for (let rumbo = -80; rumbo <= 80; rumbo += 4) for (let altura = 20; altura <= 90; altura += 5) {
        const k = base * aumento, cA = Math.cos((180 + rumbo) * RAD), sA = Math.sin((180 + rumbo) * RAD), ca = Math.cos(altura * RAD), sa = Math.sin(altura * RAD);
        const molesta = p => { const f = p[1] * sA + p[2] * cA, q = 2 * k / (1 + p[0] * sa + f * ca); return estorbo([w / 2 + (p[1] * cA - p[2] * sA) * q, h / 2 - (p[0] * ca - f * sa) * q]); };
        const libre = l => l.every(p => molesta(p) < 0.5);
        const enCruz = cruz.map(molesta);
        let costo = 6 * promedio(enCruz) - (enCruz.every(n => n < 0.5) ? 4 : 0) + 1.2 * (1 - aumento) + 0.6 * (rumbo / 45) ** 2 + 1.5 * Math.max(0, 1 - altura / 55) ** 2;
        if (costo - 2.5 >= mejor.costo) continue;                                                   // ni con lo demás a favor alcanza
        const enPunteros = punteros.map(molesta);
        costo += 2.5 * promedio(enPunteros) - (enPunteros.every(n => n < 0.5) ? 1 : 0);
        if (costo - 1.5 < mejor.costo && compania.some(libre)) costo -= 1.5;        if (costo < mejor.costo) mejor = { costo, rumbo, altura, k };
      }
      return mejor;
    }

    pintar(ms = this.ms) {
      this.ms = ms;
      const { w, h, dpr, cat, sobra: s } = this;
      if (ms == null || !w) return;
      const borrador = document.createElement('canvas'), x = borrador.getContext('2d'); borrador.width = this.W; borrador.height = this.H;
      const m = marco(ms), bloques = [...this.cajas(this.bloques), ...this.cajas(this.zonas, true)], estorbo = this.estorbo(bloques), { rumbo, altura, k } = this.encuadrar(m, estorbo);
      rotar(m, 1, 2, (180 + rumbo) * RAD);
      rotar(m, 0, 2, altura * RAD);
      x.setTransform(dpr, 0, 0, dpr, s * dpr, s * dpr);

      /* Casillas ocupadas: el polvo no se encima con las estrellas ni consigo mismo */
      const paso = 4, cols = Math.ceil((w + 2 * s) / paso) + 1, filas = Math.ceil((h + 2 * s) / paso) + 1, ocupado = new Uint8Array(cols * filas);
      const ocupar = (x0, y0, r) => {
        const X = x0 + s, Y = y0 + s;
        for (let j = Math.max(0, (Y - r) / paso | 0); j <= Math.min(filas - 1, (Y + r) / paso | 0); j++)
          for (let i = Math.max(0, (X - r) / paso | 0); i <= Math.min(cols - 1, (X + r) / paso | 0); i++) ocupado[j * cols + i] = 1;
      };
      const radio = i => Math.max(1.1, 4.7 - 0.86 * cat.magnitud[i]) / 2;

      const lugar = [], aSimpleVista = [];
      for (let i = 0; i < cat.n; i++) {
        const [arr, der, ade] = aplicar(m, cat.vectores, 3 * i), q = 2 * k / (1 + ade), X = w / 2 + der * q, Y = h / 2 - arr * q;
        lugar.push([X, Y]);
        if (ade < -0.6 || X < -s - 5 || X > w + s + 5 || Y < -s - 5 || Y > h + s + 5) continue;
        const mag = cat.magnitud[i], t = Math.max(-1, Math.min(1, (cat.color[i] - 0.45) / (cat.color[i] > 0.45 ? 1.1 : 0.7)));
        const tono = t < 0 ? [255 + 48 * t, 255 + 40 * t, 255] : [255 - 12 * t, 255 - 34 * t, 255 - 78 * t];
        x.globalAlpha = Math.max(0.45, Math.min(1, 1 - (mag - 2) * 0.17));
        const rgb = tono.map(Math.round).join(' '); x.fillStyle = `rgb(${rgb})`;
        x.beginPath(); x.arc(X, Y, radio(i), 0, 7); x.fill();
        if (mag < 4.6) aSimpleVista.push([X, Y, mag, rgb]);
        ocupar(X, Y, mag < 3 ? 9 : 5);
      }

      /* Polvo: tres de cada cuatro granos siguen la banda de la Vía Láctea */
      const r = azar(20271108), n = Math.round(this.densidad * 0.031 * k * k), lado = Math.max(1, Math.round(0.9 * dpr)) / dpr, capas = [[], [], []];
      const G = m.map(f => [0, 1, 2].map(j => f[0] * GALAXIA[0][j] + f[1] * GALAXIA[1][j] + f[2] * GALAXIA[2][j]));
      for (let i = 0; i < n; i++) {
        const l = 2 * Math.PI * r(), enBanda = r() < 0.74, q = r(), g = Math.sqrt(-2 * Math.log(r())) * Math.cos(2 * Math.PI * r());
        if (enBanda && q > 0.56 + 0.44 * Math.cos(l)) continue;                                   // más denso hacia el centro galáctico
        const b = enBanda ? g * (6.5 + 4.5 * Math.max(0, Math.cos(l)) ** 3) * RAD : Math.asin(2 * q - 1);
        const [arr, der, ade] = aplicar(G, [Math.cos(b) * Math.cos(l), Math.cos(b) * Math.sin(l), Math.sin(b)]), z = 2 * k / (1 + ade), X = w / 2 + der * z, Y = h / 2 - arr * z;
        if (ade < -0.6 || X < -s || X >= w + s || Y < -s || Y >= h + s || ocupado[((Y + s) / paso | 0) * cols + ((X + s) / paso | 0)]) continue;
        ocupar(X, Y, paso);
        capas[i % 10 < 6 ? 0 : i % 10 < 9 ? 1 : 2].push(Math.round(X * dpr) / dpr, Math.round(Y * dpr) / dpr);
      }
      x.fillStyle = '#c9cff5';
      capas.forEach((c, i) => { x.globalAlpha = [0.26, 0.4, 0.55][i]; x.beginPath(); for (let j = 0; j < c.length; j += 2) x.rect(c[j], c[j + 1], lado, lado); x.fill(); });

      this.trazar(lugar, estorbo, radio);
      if (this.hondo) this.estampar(this.hondo, HONDO, borrador, 0.5);

      /* Claro detrás de las letras: la sombra difusa de un rectángulo que está fuera del lienzo */
      const lejos = 3 * (w + 2 * s);
      x.save();
      Object.assign(x, { globalAlpha: 1, globalCompositeOperation: 'destination-out', fillStyle: '#000', shadowColor: 'rgb(0 0 0 / .92)', shadowBlur: 26 * dpr, shadowOffsetX: lejos * dpr });
      const claros = [...bloques, ...this.cajas(this.renglones)], piso = this.suelo ? this.suelo.getBoundingClientRect().top + global.scrollY : h;
      for (const [a, b, c, d] of claros) x.fillRect(a - 26 - lejos, b - 20, c - a + 52, d - b + 40);
      if (this.suelo) {                                      // en el horizonte las estrellas se apagan
        const y = piso, g = x.createLinearGradient(0, y - 70, 0, y);
        g.addColorStop(0, 'transparent'); g.addColorStop(1, '#000');
        Object.assign(x, { shadowColor: 'transparent', fillStyle: g });
        x.fillRect(-s, y - 70, w + 2 * s, h + s);
      }
      x.restore();
      this.estampar(this.lienzo, NOCHE, borrador, 1);
      borrador.width = borrador.height = 0;
      if (this.alPintar) this.alPintar(aSimpleVista, s);
    }

    /**
     * Figuras con su nombre, en una capa aparte. Solo las que quedaron enteras y despejadas: el trazo es
     * fino y se detiene antes de cada estrella; el nombre va del lado donde haya lugar.
     */
    trazar(lugar, estorbo, radio) {
      if (!this.figuras) return;
      const libres = DIBUJADAS.filter(n => alLargo(n, i => lugar[i], 9).every(p => estorbo(p) < 0.5));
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
          [0, 0.2, 0.4, 0.6, 0.8, 1].every(t => estorbo([X + ancho * t, Y]) < 0.3 && estorbo([X + ancho * t, Y + 14]) < 0.3) &&
          ocupados.every(([x, y]) => x < X - 6 || x > X + ancho + 6 || y < Y - 5 || y > Y + 19));
        if (sitio) nombres += `<text x="${(sitio[0] + ancho / 2).toFixed(1)}" y="${(sitio[1] + 11).toFixed(1)}">${nombre}</text>`;
      }
      this.figuras.innerHTML = `<g transform="translate(${this.sobra} ${this.sobra})"><path d="${d}"/>${nombres}</g>`;
    }
  }

  global.Firmamento = Firmamento;
})(globalThis);
