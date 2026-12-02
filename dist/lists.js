// Paginação (20 por página) e busca para todas as tabelas da aplicação.
// Funciona sobre o HTML já renderizado: não muda como cada página monta suas linhas.
// O estado (busca + página) de cada lista fica guardado por página/tabela e sobrevive
// aos re-renders (ex.: editar um saldo não volta para a página 1).

export const PAGE_SIZE = 20;
const state = new Map(); // chave "rota#índice" → {q, p, n}

const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const rowText = tr => norm(tr.textContent + ' ' + Array.from(tr.querySelectorAll('input,select,textarea'), i => i.value).join(' '));

let hooks = {reveal: () => {}, scrollTo: el => el.scrollIntoView({block: 'start'})};
export function setListHooks(h) { hooks = {...hooks, ...h}; }

// root: o <main>; route: rota atual; ownSearch: a página já tem sua própria busca (Estoque, setores)
export function enhanceLists(root, route) {
  const ownSearch = !!root.querySelector('#search, #item-search');
  root.querySelectorAll('.table-wrap > table').forEach((table, idx) => {
    const tbody = table.tBodies[0];
    if (!tbody) return;
    const rows = Array.from(tbody.rows).filter(tr => !tr.querySelector('td.empty'));
    const key = `${route}#${idx}`;
    const st = state.get(key) || {q: '', p: 0, n: rows.length};
    if (st.n !== rows.length && !st.q) st.p = 0; // a lista mudou (filtro/busca da página): volta ao início
    st.n = rows.length;
    state.set(key, st);
    if (!rows.length) return;

    const texts = rows.map(rowText);
    const wrap = table.closest('.table-wrap');
    const card = wrap.closest('section.card') || wrap;
    const label = table.querySelector('thead th')?.textContent.trim().toLowerCase() || 'itens';

    // ----- busca (quando a página não tem a sua) -----
    let input = null, count = null;
    if (!ownSearch && (rows.length > 5 || st.q)) {
      const tools = document.createElement('div');
      tools.className = 'list-tools';
      tools.innerHTML = `<label class="list-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span class="sr-only">Buscar na lista</span><input type="search" placeholder="Buscar por ${label}, ou qualquer informação da lista" autocomplete="off"></label><span class="hint list-count" aria-live="polite"></span>`;
      card.before(tools);
      input = tools.querySelector('input');
      count = tools.querySelector('.list-count');
      input.value = st.q;
    }

    // ----- paginação -----
    const pager = document.createElement('nav');
    pager.className = 'pager';
    pager.setAttribute('aria-label', 'Paginação da lista');
    wrap.after(pager);
    const none = document.createElement('tr');
    none.className = 'list-none';
    none.innerHTML = `<td colspan="${table.tHead?.rows[0]?.cells.length || 1}" class="empty">Nada encontrado para essa busca.</td>`;

    const apply = (scroll = false) => {
      const q = norm(st.q);
      const match = rows.filter((tr, i) => !q || q.split(' ').every(w => texts[i].includes(w)));
      const pages = Math.max(1, Math.ceil(match.length / PAGE_SIZE));
      st.p = Math.min(st.p, pages - 1);
      const start = st.p * PAGE_SIZE, shown = new Set(match.slice(start, start + PAGE_SIZE));
      const revealed = [];
      rows.forEach(tr => { const on = shown.has(tr); if (on && tr.hidden) revealed.push(tr); tr.hidden = !on; });
      if (!match.length) tbody.append(none); else none.remove();
      if (count) count.textContent = q ? `${match.length} de ${rows.length} encontrados` : `${rows.length} ${rows.length === 1 ? 'registro' : 'registros'}`;
      pager.hidden = pages < 2;
      pager.innerHTML = pages < 2 ? '' : pagerHtml(st.p, pages, start, Math.min(start + PAGE_SIZE, match.length), match.length);
      if (revealed.length) hooks.reveal(revealed);
      if (scroll) hooks.scrollTo(card);
    };

    pager.addEventListener('click', e => {
      const b = e.target.closest('button[data-p]');
      if (!b || b.disabled) return;
      st.p = +b.dataset.p;
      apply(true);
      pager.querySelector('[aria-current="page"]')?.focus({preventScroll: true});
    });
    input?.addEventListener('input', () => { st.q = input.value; st.p = 0; apply(); });
    apply();
  });
}

function pagerHtml(p, pages, from, to, total) {
  const nums = [];
  for (let i = 0; i < pages; i++) {
    if (i === 0 || i === pages - 1 || Math.abs(i - p) <= 1) nums.push(i);
    else if (nums[nums.length - 1] !== '…') nums.push('…');
  }
  const btn = (i, txt, aria, extra = '') => `<button type="button" data-p="${i}" ${extra} aria-label="${aria}">${txt}</button>`;
  return `<span class="pager-info">${from + 1}–${to} de ${total}</span><div class="pager-btns">`
    + btn(p - 1, '‹', 'Página anterior', `class="pager-step" ${p === 0 ? 'disabled' : ''}`)
    + nums.map(i => i === '…' ? '<span class="pager-gap" aria-hidden="true">…</span>'
      : btn(i, i + 1, `Página ${i + 1}`, i === p ? 'class="on" aria-current="page"' : '')).join('')
    + btn(p + 1, '›', 'Próxima página', `class="pager-step" ${p === pages - 1 ? 'disabled' : ''}`)
    + '</div>';
}
