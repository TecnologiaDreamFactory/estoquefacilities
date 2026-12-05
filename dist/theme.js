// Tema claro/escuro. Como no site da dream factory: a primeira visita abre clara e o escuro
// entra por escolha explícita, que fica salva neste navegador. O <head> aplica o tema salvo
// antes da pintura (sem piscar). A troca revela o novo tema em círculo a partir do botão,
// via View Transitions; sem suporte, ou com "reduzir movimento", a troca é imediata.
const KEY = 'df-theme';
const COLORS = {light: '#ffffff', dark: '#0b0c10'};

export const currentTheme = () => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

function apply(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLORS[theme]);
  document.querySelectorAll('[data-theme-toggle]').forEach(b => {
    b.setAttribute('aria-pressed', String(theme === 'dark'));
    b.setAttribute('aria-label', theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro');
    b.title = b.getAttribute('aria-label');
  });
  try { localStorage.setItem(KEY, theme); } catch { /* modo privado */ }
}

export function toggleTheme(origin) {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || reduced) { apply(next); return; }
  const r = origin?.getBoundingClientRect?.();
  const x = r ? r.left + r.width / 2 : innerWidth - 40, y = r ? r.top + r.height / 2 : 40;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const t = document.startViewTransition(() => apply(next));
  t.ready.then(() => document.documentElement.animate(
    {clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`]},
    {duration: 650, easing: 'cubic-bezier(.22,1,.36,1)', pseudoElement: '::view-transition-new(root)'})).catch(() => {});
}

export function initTheme() {
  apply(currentTheme());
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-theme-toggle]');
    if (b) toggleTheme(b);
  });
}
