// Camada de movimento · GSAP + ScrollTrigger + Lenis (mesmos padrões do site df.trestech.com.br).
// Tudo é opcional: sem as bibliotecas ou com "reduzir movimento" ativo, a interface funciona sem animação.
// Nada fica escondido por CSS: os estados iniciais são aplicados pelo JS só quando a animação vai rodar.
const g = window.gsap, ST = window.ScrollTrigger, L = window.Lenis;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const sheet = matchMedia('(max-width: 720px)');
const motion = () => !!(g && ST) && !reduced.matches;
let lenis = null, loops = [], toastTimer = 0, lastFocus = null;

export function initFx() {
  if (motion()) {
    g.registerPlugin(ST);
    g.defaults({ease: 'power3.out', duration: .8});
    // Lenis só suaviza mouse/trackpad; no toque o scroll nativo é mantido (melhor no celular).
    if (L) {
      lenis = new L({lerp: .085, wheelMultiplier: .95, smoothWheel: true});
      lenis.on('scroll', ST.update);
      g.ticker.add(t => lenis.raf(t * 1000));
      g.ticker.lagSmoothing(0);
    }
  }
  headerOnScroll();
  patchDialog();
  drawerControls();
}

// ---------- troca de página ----------
export function reset() {
  loops.forEach(t => t.kill()); loops = [];
  if (motion()) ST.getAll().forEach(t => t.kill());
}

// Paginação: linhas que passam a aparecer entram suavemente; a lista volta ao topo.
export function revealRows(rows) {
  if (!motion()) return;
  g.fromTo(rows, {opacity: 0, y: 12}, {opacity: 1, y: 0, stagger: .02, duration: .45, overwrite: true, clearProps: 'transform,translate,rotate,scale,opacity'});
  ST.refresh();
}
export function scrollToEl(el) {
  const y = el.getBoundingClientRect().top + scrollY - 96;
  if (y >= scrollY - 4) return; // já está visível acima: não mexe
  if (lenis) lenis.scrollTo(y, {duration: .8}); else window.scrollTo({top: y, behavior: motion() ? 'smooth' : 'auto'});
}

export function toTop() {
  if (lenis) lenis.scrollTo(0, {immediate: true, force: true}); else window.scrollTo(0, 0);
  document.getElementById('topbar')?.classList.remove('is-hidden');
}

// Elementos decorativos contínuos: rodam a cada render (o DOM é recriado).
export function decorate(root) {
  if (!motion()) return;
  root.querySelectorAll('.orbit b').forEach((b, i) => loops.push(
    g.to(b, {x: () => g.utils.random(-36, 36), y: () => g.utils.random(-26, 26), scale: () => g.utils.random(.9, 1.12), duration: 4.5 + i * 1.4, ease: 'sine.inOut', repeat: -1, yoyo: true, repeatRefresh: true})));
  const hero = root.querySelector('.hero');
  if (hero) loops.push(g.to(hero.querySelector('.orbit'), {yPercent: -22, ease: 'none', scrollTrigger: {trigger: hero, start: 'top top+=72', end: 'bottom top', scrub: true}}));
  root.querySelectorAll('.marquee-track').forEach(track => {
    const t = g.to(track, {xPercent: -50, duration: 32, ease: 'none', repeat: -1});
    loops.push(t);
    // acelera com a velocidade do scroll, como no site
    if (lenis) {
      const onScroll = ({velocity}) => g.to(t, {timeScale: 1 + Math.min(Math.abs(velocity) / 6, 4), duration: .3, overwrite: true, onComplete: () => g.to(t, {timeScale: 1, duration: .8})});
      lenis.on('scroll', onScroll);
      loops.push({kill: () => lenis.off('scroll', onScroll)});
    }
  });
}

// Entrada da página: só quando a página (ou seu conteúdo carregado) muda, nunca ao digitar.
export function enter(root) {
  if (!motion()) return;
  const q = s => Array.from(root.querySelectorAll(s));
  q('h1').forEach(splitWords);
  g.set(q('h1 .w > i'), {yPercent: 110});
  const tl = g.timeline();
  tl.from(q('.eyebrow'), {y: 10, opacity: 0, duration: .6}, 0)
    .to(q('h1 .w > i'), {yPercent: 0, duration: 1.05, stagger: .045}, .05)
    .from(q('.heading p, .heading .actions > *'), {y: 16, opacity: 0, stagger: .05, duration: .7, clearProps: 'transform,translate,rotate,scale,opacity'}, .2)
    .from(q('.chips a'), {y: 14, opacity: 0, stagger: .04, duration: .6, clearProps: 'transform,translate,rotate,scale,opacity'}, .25)
    .from(q('.notice, .hero, .toolbar, .marquee'), {y: 24, opacity: 0, stagger: .08, duration: .9, clearProps: 'transform,translate,rotate,scale,opacity'}, .3)
    .from(q('.stats .card, .kpi-grid .card'), {y: 34, opacity: 0, stagger: .07, duration: .9, clearProps: 'transform,translate,rotate,scale,opacity'}, .35);
  q('.value').forEach((el, i) => countUp(el, .4 + i * .07));

  // Seções abaixo da dobra entram com o scroll.
  q('main > section, .grid > section, .guide > section').forEach(el => {
    if (el.getBoundingClientRect().top < innerHeight * .92) g.from(el, {y: 30, opacity: 0, duration: .9, delay: .4, clearProps: 'transform,translate,rotate,scale,opacity'});
    else g.from(el, {y: 40, opacity: 0, duration: 1, clearProps: 'transform,translate,rotate,scale,opacity', scrollTrigger: {trigger: el, start: 'top 92%', once: true}});
  });
  const rows = q('tbody tr:not([hidden])');
  if (rows.length) {
    g.set(rows, {opacity: 0, y: 18});
    ST.batch(rows, {start: 'top 96%', once: true, onEnter: batch => g.to(batch, {opacity: 1, y: 0, stagger: .035, duration: .6, delay: .35, clearProps: 'transform,translate,rotate,scale,opacity'})});
  }
  q('.chart').forEach(chart => g.from(chart.querySelectorAll('.bar'), {scaleY: 0, duration: 1.1, stagger: .07, ease: 'expo.out', scrollTrigger: {trigger: chart, start: 'top 90%', once: true}}));
  q('.progress span').forEach(bar => g.from(bar, {width: 0, duration: 1.2, ease: 'expo.out', delay: .5}));
  ST.refresh();
}

function splitWords(el) {
  if (el.dataset.split) return;
  const words = el.textContent.trim().split(/\s+/);
  el.setAttribute('aria-label', el.textContent.trim());
  el.textContent = '';
  words.forEach((word, i) => {
    const w = document.createElement('span'), inner = document.createElement('i');
    w.className = 'w'; w.setAttribute('aria-hidden', 'true'); inner.textContent = word;
    w.append(inner); el.append(w);
    if (i < words.length - 1) el.append(' ');
  });
  el.dataset.split = '1';
}

// Conta de 0 até o valor exibido, preservando o formato (R$, milhar, casas decimais, sufixo).
function countUp(el, delay) {
  const text = el.textContent, m = text.match(/^(\D*?)(\d[\d.]*(?:,\d+)?)(.*)$/s);
  if (!m) return;
  const decimals = (m[2].split(',')[1] || '').length, target = Number(m[2].replace(/\./g, '').replace(',', '.'));
  if (!Number.isFinite(target) || target === 0) return;
  const fmt = new Intl.NumberFormat('pt-BR', {minimumFractionDigits: decimals, maximumFractionDigits: decimals});
  const o = {v: 0};
  el.textContent = m[1] + fmt.format(0) + m[3];
  g.to(o, {v: target, duration: 1.5, delay, ease: 'power2.out', onUpdate: () => { el.textContent = m[1] + fmt.format(o.v) + m[3]; }, onComplete: () => { el.textContent = text; }});
}

// ---------- cabeçalho que some ao rolar para baixo ----------
function headerOnScroll() {
  let last = 0;
  addEventListener('scroll', () => {
    const h = document.getElementById('topbar'), y = scrollY;
    if (!h) return;
    h.classList.toggle('is-stuck', y > 8);
    if (Math.abs(y - last) < 6) return;
    h.classList.toggle('is-hidden', y > last && y > 120 && !document.documentElement.classList.contains('drawer-open'));
    last = y;
  }, {passive: true});
}

// ---------- modal: abre como cartão no desktop e como folha inferior no celular ----------
function patchDialog() {
  const d = document.getElementById('modal');
  if (!d) return;
  const show = d.showModal.bind(d), close = d.close.bind(d);
  d.addEventListener('close', () => { lenis?.start(); if (g) g.set(d, {clearProps: 'all'}); });
  d.showModal = () => {
    if (g) g.killTweensOf(d);
    if (d.open) close();
    show(); lenis?.stop();
    if (!motion()) return;
    g.fromTo(d, sheet.matches ? {yPercent: 100} : {y: 28, scale: .97, opacity: 0}, {yPercent: 0, y: 0, scale: 1, opacity: 1, duration: .65, ease: 'expo.out', clearProps: 'transform,opacity'});
    g.from(d.querySelectorAll('.modal-head, .field'), {y: 14, opacity: 0, stagger: .03, duration: .5, delay: .1, clearProps: 'all'});
  };
  d.close = value => {
    if (!d.open || !motion()) return close(value);
    g.to(d, {...(sheet.matches ? {yPercent: 100} : {y: 18, scale: .98, opacity: 0}), duration: .3, ease: 'power2.in', onComplete: () => close(value)});
  };
}

// ---------- gaveta de navegação (celular e tablet) ----------
function drawerControls() {
  const html = document.documentElement;
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-drawer]');
    if (b) { drawer(b.dataset.drawer === 'close' ? false : !html.classList.contains('drawer-open')); return; }
    if (e.target.closest('#drawer a') && html.classList.contains('drawer-open')) drawer(false);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && html.classList.contains('drawer-open')) drawer(false); });
  matchMedia('(min-width: 961px)').addEventListener('change', e => { if (e.matches) drawer(false); });
}

export function drawer(open) {
  const html = document.documentElement, was = html.classList.contains('drawer-open');
  if (open === was) return;
  html.classList.toggle('drawer-open', open);
  document.querySelectorAll('[data-drawer="toggle"]').forEach(b => b.setAttribute('aria-expanded', String(open)));
  if (open) {
    lenis?.stop();
    lastFocus = document.activeElement;
    setTimeout(() => document.querySelector('#drawer .drawer-close')?.focus({preventScroll: true}), 60);
    if (motion()) g.from('#drawer #nav a, #drawer .nav-label, #drawer .sidebar-foot', {x: -26, opacity: 0, stagger: .025, duration: .55, delay: .12, clearProps: 'all'});
  } else {
    lenis?.start();
    if (lastFocus?.isConnected) lastFocus.focus({preventScroll: true});
  }
}

// ---------- tela de login ----------
let loginLoops = [];
export function enterLogin() {
  loginLoops.forEach(t => t.kill()); loginLoops = [];
  if (!motion()) return;
  const root = document.getElementById('login');
  const q = s => Array.from(root.querySelectorAll(s));
  q('h1, .login-art h2').forEach(splitWords);
  g.set(q('h1 .w > i, .login-art h2 .w > i'), {yPercent: 110});
  g.timeline()
    .fromTo(root.querySelector('.login-art'), {clipPath: 'inset(0% 100% 0% 0% round 28px)'}, {clipPath: 'inset(0% 0% 0% 0% round 28px)', duration: 1.1, ease: 'expo.inOut', clearProps: 'clipPath'}, 0)
    .to(q('.login-art h2 .w > i'), {yPercent: 0, duration: 1.05, stagger: .06}, .55)
    .from(q('.login-art .eyebrow, .login-art p, .login-art .brand'), {y: 16, opacity: 0, stagger: .08, duration: .7, clearProps: 'transform,translate,rotate,scale,opacity'}, .6)
    .to(q('.login-panel h1 .w > i'), {yPercent: 0, duration: 1, stagger: .05}, .3)
    .from(q('.login-panel .eyebrow, .login-panel p, .login-panel .field, .login-submit, #login-blocked button'), {y: 18, opacity: 0, stagger: .06, duration: .7, clearProps: 'transform,translate,rotate,scale,opacity'}, .4);
  q('.orbit b').forEach((b, i) => loginLoops.push(
    g.to(b, {x: () => g.utils.random(-40, 40), y: () => g.utils.random(-30, 30), scale: () => g.utils.random(.9, 1.15), duration: 5 + i * 1.3, ease: 'sine.inOut', repeat: -1, yoyo: true, repeatRefresh: true})));
}

// ---------- toast ----------
export function showToast(text) {
  const el = document.getElementById('toast');
  el.textContent = text; el.style.display = 'block';
  clearTimeout(toastTimer);
  if (motion()) { g.killTweensOf(el); g.fromTo(el, {y: 26, opacity: 0, scale: .96}, {y: 0, opacity: 1, scale: 1, duration: .55, ease: 'expo.out'}); }
  toastTimer = setTimeout(() => {
    if (motion()) g.to(el, {y: 18, opacity: 0, duration: .3, ease: 'power2.in', onComplete: () => { el.style.display = 'none'; }});
    else el.style.display = 'none';
  }, 4000);
}
