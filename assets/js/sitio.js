/*
 * sitio.js · comportamiento común a todas las páginas.
 * Nada de lo que hay acá es necesario para leer el sitio ni para escribir por WhatsApp.
 */
(global => {
  'use strict';

  const $ = (s, raiz = document) => raiz.querySelector(s);
  const $$ = (s, raiz = document) => [...raiz.querySelectorAll(s)];

  /** Cada función corre por su cuenta: si una falla, las demás siguen. */
  const aparte = f => { try { f(); } catch (e) { console.error(e); } };
  const sinPlaca = () => document.documentElement.classList.contains('llana');   // lo averigua nubes.js: el procesador dibuja todo, y una imagen le cuesta mucho menos que un <canvas>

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
      const caja = $('[data-estrellas]'), hondo = $('[data-hondo]'), cuajar = () => { if (sinPlaca()) [lienzo, hondo].forEach(c => global.Pulso.cuajar(c, true)); };
      addEventListener('placa', cuajar);
      const f = new F(lienzo, {
        hondo, alPintar: (estrellas, sobra) => { global.Pulso.estrellas(caja, estrellas, sobra); cuajar(); },   // titilan las que se ven a simple vista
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
    const luna = $('[data-luna]'), C = global.Cielo, L = global.Luna;
    if (!luna || !C || !L) return;
    const { cuerpos, fase } = C.cielo(Date.now(), -34.6037, -58.3816), nombre = L.nombre(fase);
    const cerca = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { cerca.disconnect(); L.pintar(luna, fase).then(() => { if (sinPlaca()) global.Pulso.cuajar(luna); }); } }, { rootMargin: '600px' });
    cerca.observe(luna);
    const texto = $('[data-luna-texto]');
    if (texto) texto.textContent = `Hoy: ${/^luna/i.test(nombre) ? nombre : 'Luna ' + nombre} en ${C.enSigno(cuerpos.luna).nombre}, ${Math.round(L.iluminada(fase) * 100)}\u00a0% iluminada. Así se ve desde Argentina.`;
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
})(globalThis);
