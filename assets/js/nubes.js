/*
 * nubes.js · nubes de verdad que se mueven, sin frenar la página.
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
(global => {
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
      const w = new Worker(URL.createObjectURL(new Blob([`(${pintor})(self, ${bmp})`], { type: 'text/javascript' })));
      w.onmessage = e => escuchar(e.data); w.onerror = () => escuchar({ que: 'prueba', r: 'no' });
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
     El navegador la arma sin mostrarla y, hasta que se la ve, sin otros hilos (partes.js). Las nubes que van a estar a la vista al llegar las pinta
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
    /** El alba del cierre, de 0 a 1 (vida.js). */
    alba(v) {
      if (Math.abs(v - luzAlba) <= 0.002 && (v === luzAlba || (v > 0 && v < 1))) return;
      luzAlba = v; if (laminas) amanecer(); else if (decir) decir({ que: 'cambio', alba: v });
    },
    get prisa() { return prisa; }, set prisa(v) { prisa = v; if (laminas) deslizar(); else if (decir) decir({ que: 'cambio', prisa: v }); },
    get laminas() { return laminas; }
  };
})(globalThis);
