/*
 * luna.js · la Luna con su fase real, como se la ve desde la Argentina. Sin dependencias.
 *
 * La fase es la elongación en grados que da Cielo.cielo(...).fase: 0 nueva, 90 cuarto creciente,
 * 180 llena, 270 cuarto menguante. En el sur, la Luna que crece se ilumina por la izquierda.
 *
 * Foto: CGI Moon Kit, NASA's Scientific Visualization Studio, dominio público. Sur lunar arriba.
 */
(global => {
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
  }

  /**
   * Pinta la Luna tan grande como entre en el lienzo y la repinta si cambia de medida.
   * noche: el color del cielo justo detrás; la cara oscura lo tapa, con sus estrellas.
   * La promesa da true si usó la foto y false si quedó el disco liso.
   */
  async function pintar(lienzo, fase, { noche = '#0a0f2a', imagen = FOTO } = {}) {
    if (!Number.isFinite(fase)) throw new RangeError('fase: ' + fase);
    let l = lunas.get(lienzo);
    if (!l) {
      lunas.set(lienzo, l = {});
      new ResizeObserver(() => 'foto' in l && dibujar(lienzo, l)).observe(lienzo);
      lienzo.addEventListener('contextrestored', () => { l.clave = ''; if ('foto' in l) dibujar(lienzo, l); });
    }
    Object.assign(l, { fase, noche });
    l.foto = await (fotos[imagen] = fotos[imagen] || cargar(imagen));
    dibujar(lienzo, l);
    return !!l.foto;
  }

  global.Luna = { pintar, nombre, iluminada };
})(globalThis);
