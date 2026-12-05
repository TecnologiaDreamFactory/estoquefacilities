// Área de administração: usuários e acessos, setores, importação de planilha e histórico.
// A segurança real está no banco (RLS + funções admin_*). Esta tela só organiza as ações.
import {listPerfis, listAcessos, updatePerfil, criarUsuario, definirSenha, definirSetores, excluirUsuario,
  listSetores, createSetor, updateSetor, deleteSetor, countItemsBySetor, listItems, upsertItems, deleteItems, listAuditoria} from './db.mjs';
import {readSpreadsheet, rowsToItems} from './xlsx.mjs';

export const ADMIN_PAGES = {
  'admin-usuarios': 'Usuários',
  'admin-setores': 'Setores',
  'admin-importar': 'Importar planilha',
  'admin-historico': 'Histórico',
};
const PAPEIS = {admin: 'Admin', editor: 'Editor', leitor: 'Leitor'};
const ICONES = ['▦', '⌂', '♧', '☀', '◈', '⚙', '☕', '✦', '◐', '▣', '♨', '⛁'];
const TABELAS = {estoque_itens: 'Itens', estoque_setores: 'Setores', perfis: 'Usuários', perfil_setores: 'Acessos'};
const CAMPOS = {saldo_atual: 'saldo', quantidade_mensal: 'qtd. mensal', unidade_mensal: 'unidade', sob_demanda: 'sob demanda', referencia: 'referência', material: 'material', observacao: 'observação', ordem: 'ordem', nome: 'nome', papel: 'perfil', ativo: 'ativo', descricao: 'descrição', icone: 'ícone', setor_id: 'setor'};

let ctx;
const data = {perfis: null, acessos: null, setores: null, counts: null, audit: null, auditEnd: false, auditFilter: {setor: '', tabela: ''}, error: '', loading: false, imp: null};

export function initAdmin(context) { ctx = context; }
export function resetAdmin() { Object.assign(data, {perfis: null, acessos: null, setores: null, counts: null, audit: null, auditEnd: false, error: '', imp: null}); }

const needs = page => ({
  'admin-usuarios': ['perfis', 'acessos', 'setores'],
  'admin-setores': ['setores', 'counts'],
  'admin-importar': ['setores'],
  'admin-historico': ['audit', 'setores', 'perfis'],
}[page] || []);
const loaders = {
  perfis: listPerfis, acessos: listAcessos, setores: listSetores, counts: countItemsBySetor,
  audit: () => listAuditoria({limit: 60, ...data.auditFilter}).then(rows => { data.auditEnd = rows.length < 60; return rows; }),
};

export function adminReady(page) { return data.error ? 'e' : needs(page).every(k => data[k]) ? 1 : 0; }

function ensure(page) {
  const missing = needs(page).filter(k => !data[k]);
  if (!missing.length || data.loading || data.error) return;
  data.loading = true;
  Promise.all(missing.map(k => loaders[k]().then(v => { data[k] = v; })))
    .catch(err => { data.error = err.message; })
    .finally(() => { data.loading = false; ctx.render(); });
}
const invalidate = (...keys) => keys.forEach(k => { data[k] = null; });

// ---------- página ----------
export function renderAdmin(page) {
  const {esc, head} = ctx;
  ensure(page);
  const tabs = `<div class="chips" role="navigation" aria-label="Administração">${Object.entries(ADMIN_PAGES).map(([k, l]) =>
    `<a href="#${k}" class="${ctx.page() === k ? 'active' : ''}" ${ctx.page() === k ? 'aria-current="page"' : ''}>${esc(l)}</a>`).join('')}</div>`;
  const titles = {
    'admin-usuarios': ['Cada pessoa com seu acesso.', 'Cadastre usuários, defina o perfil e quais setores cada um enxerga.', ctx.action('adm-user-new', '＋ Novo usuário', 'primary')],
    'admin-setores': ['Setores sob medida.', 'Crie, renomeie, ordene e desative os estoques que aparecem no menu.', ctx.action('adm-setor-new', '＋ Novo setor', 'primary')],
    'admin-importar': ['Da planilha para o sistema.', 'Envie um .xlsx ou .csv no modelo Material · Referência · Quantidade mensal.', ''],
    'admin-historico': ['Tudo fica registrado.', 'Quem alterou o quê e quando: itens, setores, usuários e acessos.', ''],
  }[page];
  let body;
  if (data.error) body = `<div class="notice warn-box"><b>Não foi possível carregar.</b> ${esc(data.error)}<div style="margin-top:12px">${ctx.action('adm-retry', 'Tentar novamente')}</div></div>`;
  else if (adminReady(page) !== 1) body = '<section class="card"><p class="empty">Carregando…</p></section>';
  else body = {'admin-usuarios': usuarios, 'admin-setores': setores, 'admin-importar': importar, 'admin-historico': historico}[page]();
  return head(titles[0], titles[1], titles[2]) + tabs + body;
}

// ---------- usuários ----------
function usuarios() {
  const {esc, stat} = ctx;
  const nomeSetor = id => data.setores.find(s => s.id === id)?.nome || id;
  const acessos = id => data.acessos.filter(a => a.perfil_id === id).map(a => a.setor_id);
  const me = ctx.me();
  const rows = data.perfis.map(p => {
    const ss = acessos(p.id);
    const setoresHtml = p.papel === 'admin' ? '<span class="muted">Todos os setores</span>'
      : ss.length ? `<div class="mini-chips">${ss.map(s => `<span>${esc(nomeSetor(s))}</span>`).join('')}</div>` : '<span class="tag low">Nenhum setor</span>';
    return `<tr><td><span class="avatar sm">${esc(initials(p.nome || p.email))}</span><b>${esc(p.nome || '—')}${p.id === me.id ? ' <small class="you">você</small>' : ''}</b><small>${esc(p.email)}</small></td>
      <td><span class="tag role-${p.papel}">${PAPEIS[p.papel]}</span></td><td>${setoresHtml}</td>
      <td>${p.ativo ? '<span class="tag">Ativo</span>' : '<span class="tag zero">Aguardando liberação</span>'}</td>
      <td class="row-actions"><button class="text-link" data-adm-user="${p.id}">Editar</button><button class="text-link" data-adm-pass="${p.id}">Senha</button>${p.id === me.id ? '' : `<button class="text-link danger" data-adm-del="${p.id}">Excluir</button>`}</td></tr>`;
  }).join('');
  const ativos = data.perfis.filter(p => p.ativo);
  return `<div class="stats">${stat('Usuários', data.perfis.length, 'Contas cadastradas', '♙')}${stat('Ativos', ativos.length, 'Podem entrar no sistema', '✓')}${stat('Administradores', ativos.filter(p => p.papel === 'admin').length, 'Acesso total', '⚙')}${stat('Aguardando liberação', data.perfis.length - ativos.length, 'Contas inativas', '!', data.perfis.length > ativos.length)}</div>
    <div class="notice"><b>Admin</b> gerencia tudo. <b>Editor</b> altera saldo e observação nos setores liberados. <b>Leitor</b> só consulta os setores liberados. Contas criadas fora daqui (por exemplo, no painel do Supabase) entram como inativas até você liberar.</div>
    <section class="card"><div class="table-wrap"><table><thead><tr><th>Usuário</th><th>Perfil</th><th>Setores</th><th>Status</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="empty">Nenhum usuário.</td></tr>'}</tbody></table></div></section>`;
}

function setorChecks(selected, disabled) {
  return `<fieldset class="field checks" ${disabled ? 'disabled' : ''}><legend>Setores que pode acessar</legend>${data.setores.map(s =>
    `<label><input type="checkbox" name="setores" value="${ctx.esc(s.id)}" ${selected.includes(s.id) ? 'checked' : ''}> ${ctx.esc(s.icone)} ${ctx.esc(s.nome)}${s.ativo ? '' : ' <small>(inativo)</small>'}</label>`).join('') || '<p class="hint">Nenhum setor cadastrado.</p>'}</fieldset>`;
}
const papelSelect = v => `<label class="field">Perfil<select name="papel">${Object.entries(PAPEIS).map(([k, l]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
function wirePapel(f) {
  const sync = () => { const fs = f.querySelector('.checks'); if (fs) fs.disabled = f.elements.papel.value === 'admin'; };
  f.elements.papel.addEventListener('change', sync); sync();
}

function openUserForm(id) {
  const {esc, openModal} = ctx;
  const p = id ? data.perfis.find(x => x.id === id) : null;
  const atuais = p ? data.acessos.filter(a => a.perfil_id === p.id).map(a => a.setor_id) : [];
  const input = (name, label, type, value = '', extra = '') => `<label class="field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
  const fields = input('nome', 'Nome', 'text', p?.nome, 'required maxlength="120" autocomplete="off"')
    + (p ? `<p class="field-note">E-mail: <b>${esc(p.email)}</b></p>` : input('email', 'E-mail', 'email', '', 'required autocomplete="off"') + input('senha', 'Senha inicial (mín. 8 caracteres)', 'password', '', 'required minlength="8" autocomplete="new-password"'))
    + papelSelect(p?.papel || 'editor')
    + (p ? `<label class="field check"><input type="checkbox" name="ativo" ${p.ativo ? 'checked' : ''}> Conta ativa (pode entrar no sistema)</label>` : '')
    + setorChecks(atuais, (p?.papel || 'editor') === 'admin');
  openModal(p ? 'Editar usuário' : 'Novo usuário', fields, async f => {
    const d = new FormData(f), setores = d.getAll('setores'), papel = d.get('papel'), nome = String(d.get('nome') || '').trim();
    if (!nome) throw Error('Informe o nome.');
    if (p) {
      await updatePerfil(p.id, {nome, papel, ativo: f.elements.ativo.checked});
      await definirSetores(p.id, papel === 'admin' ? [] : setores);
    } else {
      await criarUsuario({nome, email: String(d.get('email')).trim(), senha: String(d.get('senha')), papel, setores: papel === 'admin' ? [] : setores});
    }
    invalidate('perfis', 'acessos', 'audit');
    return p ? 'Usuário atualizado.' : 'Usuário criado. Ele já pode entrar com o e-mail e a senha informados.';
  }, p ? 'Salvar alterações ↗' : 'Criar usuário ↗', wirePapel);
}

function openPassForm(id) {
  const p = data.perfis.find(x => x.id === id);
  ctx.openModal('Nova senha', `<p class="field-note">Defina uma nova senha para <b>${ctx.esc(p.nome || p.email)}</b>. As sessões abertas dessa pessoa serão encerradas.</p><label class="field">Nova senha (mín. 8 caracteres)<input name="senha" type="password" required minlength="8" autocomplete="new-password"></label>`,
    async f => { await definirSenha(id, String(new FormData(f).get('senha'))); return 'Senha alterada.'; }, 'Salvar senha ↗');
}

async function removeUser(id) {
  const p = data.perfis.find(x => x.id === id);
  if (!p || !confirm(`Excluir a conta de ${p.nome || p.email}? A pessoa perde o acesso imediatamente. O histórico continua registrado.`)) return;
  try { await excluirUsuario(id); invalidate('perfis', 'acessos', 'audit'); ctx.render(); ctx.toast('Usuário excluído.'); } catch (err) { ctx.toast(err.message); }
}

// ---------- setores ----------
function setores() {
  const {esc} = ctx;
  const list = data.setores;
  const rows = list.map((s, i) => `<tr><td><span class="product-icon">${esc(s.icone)}</span><b>${esc(s.nome)}</b><small>${esc(s.descricao || 'Sem descrição')}</small></td>
    <td class="muted"><code>${esc(s.id)}</code></td><td>${data.counts[s.id] || 0}</td>
    <td>${s.ativo ? '<span class="tag">Ativo</span>' : '<span class="tag zero">Inativo</span>'}</td>
    <td class="order-cell"><button class="icon-btn" data-adm-move="${esc(s.id)}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="Subir ${esc(s.nome)}">↑</button><button class="icon-btn" data-adm-move="${esc(s.id)}" data-dir="1" ${i === list.length - 1 ? 'disabled' : ''} aria-label="Descer ${esc(s.nome)}">↓</button></td>
    <td class="row-actions"><button class="text-link" data-adm-setor="${esc(s.id)}">Editar</button><button class="text-link" data-adm-toggle="${esc(s.id)}">${s.ativo ? 'Desativar' : 'Ativar'}</button>${data.counts[s.id] ? '' : `<button class="text-link danger" data-adm-setor-del="${esc(s.id)}">Excluir</button>`}</td></tr>`).join('');
  return `<div class="notice">Setores inativos somem do menu de todos, mas os itens e o histórico continuam guardados. Só é possível excluir um setor sem itens.</div>
    <section class="card"><div class="table-wrap"><table><thead><tr><th>Setor</th><th>Identificador</th><th>Itens</th><th>Status</th><th>Ordem</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="empty">Nenhum setor cadastrado.</td></tr>'}</tbody></table></div></section>`;
}

const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

function openSetorForm(id) {
  const {esc} = ctx;
  const s = id ? data.setores.find(x => x.id === id) : null;
  const fields = `<label class="field">Nome<input name="nome" required maxlength="60" value="${esc(s?.nome || '')}" placeholder="Ex.: Almoxarifado"></label>`
    + (s ? `<p class="field-note">Identificador: <code>${esc(s.id)}</code> (não muda, é usado no endereço da página)</p>`
      : `<label class="field">Identificador (endereço da página)<input name="id" required maxlength="40" pattern="[a-z0-9][a-z0-9-]*" placeholder="almoxarifado"></label>`)
    + `<label class="field">Descrição<input name="descricao" maxlength="240" value="${esc(s?.descricao || '')}" placeholder="De onde vêm os itens deste setor"></label>`
    + `<fieldset class="field icon-pick"><legend>Ícone</legend>${ICONES.map(ic => `<label><input type="radio" name="icone" value="${ic}" ${(s?.icone || '▦') === ic ? 'checked' : ''}><span>${ic}</span></label>`).join('')}</fieldset>`
    + `<label class="field check"><input type="checkbox" name="ativo" ${s ? (s.ativo ? 'checked' : '') : 'checked'}> Ativo (aparece no menu)</label>`;
  ctx.openModal(s ? 'Editar setor' : 'Novo setor', fields, async f => {
    const d = new FormData(f);
    const body = {nome: String(d.get('nome')).trim(), descricao: String(d.get('descricao') || '').trim() || null, icone: d.get('icone') || '▦', ativo: f.elements.ativo.checked};
    if (s) await updateSetor(s.id, body);
    else {
      const novoId = slug(String(d.get('id') || body.nome));
      if (!novoId) throw Error('Informe um identificador com letras ou números.');
      await createSetor({...body, id: novoId, ordem: Math.max(0, ...data.setores.map(x => x.ordem)) + 1});
    }
    invalidate('setores', 'counts', 'audit');
    await ctx.reloadSetores();
    return s ? 'Setor atualizado.' : 'Setor criado. Ele já aparece no menu de Estoque.';
  }, s ? 'Salvar setor ↗' : 'Criar setor ↗', f => {
    if (s) return;
    let touched = false;
    f.elements.id.addEventListener('input', () => { touched = true; });
    f.elements.nome.addEventListener('input', () => { if (!touched) f.elements.id.value = slug(f.elements.nome.value); });
  });
}

async function setorAction(fn, msg) {
  try { await fn(); invalidate('setores', 'counts', 'audit'); await ctx.reloadSetores(); ctx.render(); if (msg) ctx.toast(msg); } catch (err) { ctx.toast(err.message); }
}
function moveSetor(id, dir) {
  const list = [...data.setores], i = list.findIndex(s => s.id === id), j = i + Number(dir);
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  setorAction(() => Promise.all(list.map((s, k) => s.ordem === k + 1 ? null : updateSetor(s.id, {ordem: k + 1}))));
}

// ---------- importação ----------
function importar() {
  const {esc} = ctx;
  const imp = data.imp;
  const setorOpts = sel => data.setores.map(s => `<option value="${esc(s.id)}" ${sel === s.id ? 'selected' : ''}>${esc(s.icone)} ${esc(s.nome)}${s.ativo ? '' : ' (inativo)'}</option>`).join('');
  let html = `<section class="card import-drop"><label class="dropzone" id="adm-drop"><input type="file" id="adm-file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
    <span class="drop-icon" aria-hidden="true">⇪</span><b>${imp?.file ? esc(imp.file) : 'Escolha ou arraste a planilha'}</b><small>.xlsx ou .csv · colunas Material, Referência e Quantidade mensal · “sob demanda” é reconhecido</small></label></section>`;
  if (imp?.error) html += `<div class="notice warn-box">${esc(imp.error)}</div>`;
  if (imp?.sheets) {
    const sheet = imp.sheets[imp.sheet];
    const {items, skipped, header} = rowsToItems(sheet.rows);
    const existing = imp.existing || [];
    const byName = new Map(existing.map(it => [it.material, it]));
    const novos = items.filter(it => !byName.has(it.material));
    const atualizados = items.filter(it => { const o = byName.get(it.material); return o && (o.referencia !== it.referencia || Number(o.quantidade_mensal ?? -1) !== Number(it.quantidade_mensal ?? -1) || (o.unidade_mensal || null) !== it.unidade_mensal || o.sob_demanda !== it.sob_demanda); });
    const names = new Set(items.map(it => it.material));
    const ausentes = existing.filter(it => !names.has(it.material));
    imp.plan = {items, ausentes};
    html += `<section class="card"><div class="import-grid">
      ${imp.sheets.length > 1 ? `<label class="field">Aba da planilha<select id="adm-sheet">${imp.sheets.map((s, i) => `<option value="${i}" ${i === imp.sheet ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>` : `<p class="field-note">Aba: <b>${esc(sheet.name)}</b></p>`}
      <label class="field">Importar para o setor<select id="adm-target">${setorOpts(imp.target)}</select></label></div>
      <div class="stats compact">${ctx.stat('Linhas válidas', items.length, header ? 'Cabeçalho reconhecido' : 'Sem cabeçalho: colunas A, B e C', '▦')}${ctx.stat('Novos', novos.length, 'Serão criados com saldo 0', '＋')}${ctx.stat('Atualizados', atualizados.length, 'Saldo atual é mantido', '↻')}${ctx.stat('Fora da planilha', ausentes.length, 'Já existem no setor', '!', ausentes.length > 0)}</div>
      ${skipped.length ? `<div class="notice warn-box">${skipped.length} linha(s) ignorada(s): ${skipped.slice(0, 5).map(s => `linha ${s.linha} (${esc(s.motivo)})`).join('; ')}${skipped.length > 5 ? '…' : ''}</div>` : ''}
      ${ausentes.length ? `<label class="field check"><input type="checkbox" id="adm-prune" ${imp.prune ? 'checked' : ''}> Excluir os ${ausentes.length} item(ns) do setor que não estão na planilha</label>` : ''}
      <div class="table-wrap preview"><table><thead><tr><th>Material</th><th>Referência</th><th>Quantidade mensal</th><th>Situação</th></tr></thead><tbody>${items.slice(0, 200).map(it => `<tr><td><b>${esc(it.material)}</b></td><td class="muted">${esc(it.referencia || '—')}</td><td>${it.sob_demanda ? '<span class="tag">Sob demanda</span>' : `${ctx.num(it.quantidade_mensal)} ${esc(it.unidade_mensal || '')}`}</td><td>${!byName.has(it.material) ? '<span class="tag">Novo</span>' : atualizados.includes(it) ? '<span class="tag low">Atualizado</span>' : '<span class="muted">Sem mudança</span>'}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Nenhum item reconhecido nesta aba.</td></tr>'}</tbody></table></div>
      ${items.length > 200 ? `<p class="hint">Mostrando 200 de ${items.length} linhas.</p>` : ''}
      <div class="import-actions">${ctx.action('adm-import-cancel', 'Cancelar')}${ctx.action('adm-import-run', `Importar ${items.length} itens ↗`, 'primary')}</div></section>`;
  }
  return html;
}

async function loadFile(file) {
  data.imp = {file: file.name, loading: true};
  ctx.render();
  try {
    const {sheets} = await readSpreadsheet(file);
    const first = data.setores.find(s => s.ativo) || data.setores[0];
    data.imp = {file: file.name, sheets, sheet: 0, target: guessTarget(sheets[0].name) || first?.id, prune: false};
    await loadExisting();
  } catch (err) { data.imp = {file: file.name, error: err.message}; }
  ctx.render();
}
function guessTarget(sheetName) {
  const n = slug(sheetName);
  return data.setores.find(s => n.includes(s.id) || n.includes(slug(s.nome)))?.id;
}
async function loadExisting() {
  data.imp.existing = data.imp.target ? await listItems(data.imp.target) : [];
}
async function runImport() {
  const imp = data.imp, plan = imp?.plan;
  if (!plan?.items.length) { ctx.toast('Nenhum item para importar.'); return; }
  const setor = data.setores.find(s => s.id === imp.target);
  const extra = imp.prune && plan.ausentes.length ? ` e excluir ${plan.ausentes.length} item(ns) que não estão na planilha` : '';
  if (!confirm(`Importar ${plan.items.length} itens para ${setor?.nome}${extra}?`)) return;
  try {
    const base = Math.max(0, ...(imp.existing || []).map(i => i.ordem));
    const order = new Map((imp.existing || []).map(i => [i.material, i.ordem]));
    const rows = plan.items.map((it, i) => ({setor_id: imp.target, ...it, ordem: order.get(it.material) ?? base + (i + 1) * 10}));
    for (let i = 0; i < rows.length; i += 500) await upsertItems(rows.slice(i, i + 500));
    if (imp.prune) await deleteItems(plan.ausentes.map(i => i.id));
    ctx.invalidateSector(imp.target);
    invalidate('counts', 'audit');
    data.imp = null;
    ctx.render();
    ctx.toast(`Importação concluída: ${rows.length} itens em ${setor?.nome}.`);
  } catch (err) { ctx.toast(err.message); }
}

// ---------- histórico ----------
function historico() {
  const {esc} = ctx;
  const nomeSetor = id => data.setores.find(s => s.id === id)?.nome || id || '';
  const nomePerfil = id => { const p = data.perfis.find(x => x.id === id); return p ? (p.nome || p.email) : ''; };
  const fmt = new Intl.DateTimeFormat('pt-BR', {dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo'});
  const val = v => v === null || v === undefined || v === '' ? '—' : typeof v === 'boolean' ? (v ? 'sim' : 'não') : String(v);
  const rows = data.audit.map(a => {
    const r = a.depois || a.antes || {};
    const alvo = a.tabela === 'estoque_itens' ? r.material
      : a.tabela === 'estoque_setores' ? r.nome
      : a.tabela === 'perfis' ? (r.nome || r.email)
      : `${nomePerfil(r.perfil_id)} → ${nomeSetor(r.setor_id)}`;
    let detalhe = '';
    if (a.acao === 'update') {
      detalhe = Object.keys(CAMPOS).filter(k => a.antes && a.depois && k in a.depois && JSON.stringify(a.antes[k]) !== JSON.stringify(a.depois[k]))
        .map(k => `<span class="diff"><i>${CAMPOS[k]}</i> ${esc(val(a.antes[k]))} → <b>${esc(val(a.depois[k]))}</b></span>`).join('');
    } else detalhe = `<span class="muted">${a.acao === 'insert' ? 'criado' : 'excluído'}</span>`;
    const acao = {insert: '<span class="tag">Criou</span>', update: '<span class="tag low">Alterou</span>', delete: '<span class="tag zero">Excluiu</span>'}[a.acao];
    return `<tr><td class="muted">${fmt.format(new Date(a.ocorrido_em))}</td><td>${esc(a.usuario_email || 'sistema')}</td><td>${acao}</td><td><b>${esc(alvo || '—')}</b><small>${TABELAS[a.tabela] || a.tabela}${a.setor_id && a.tabela !== 'estoque_setores' ? ' · ' + esc(nomeSetor(a.setor_id)) : ''}</small></td><td class="diffs">${detalhe}</td></tr>`;
  }).join('');
  const f = data.auditFilter;
  return `<div class="toolbar"><select id="adm-audit-tabela" aria-label="Tipo de registro"><option value="">Todos os registros</option>${Object.entries(TABELAS).map(([k, l]) => `<option value="${k}" ${f.tabela === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <select id="adm-audit-setor" aria-label="Setor"><option value="">Todos os setores</option>${data.setores.map(s => `<option value="${esc(s.id)}" ${f.setor === s.id ? 'selected' : ''}>${esc(s.nome)}</option>`).join('')}</select><span class="hint">${data.audit.length} registros</span></div>
    <section class="card"><div class="table-wrap"><table class="audit"><thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Registro</th><th>Mudanças</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="empty">Nenhuma alteração registrada.</td></tr>'}</tbody></table></div>
    ${data.auditEnd ? '' : `<div class="load-more">${ctx.action('adm-audit-more', 'Carregar mais')}</div>`}</section>`;
}
async function moreAudit() {
  try {
    const rows = await listAuditoria({offset: data.audit.length, limit: 60, ...data.auditFilter});
    data.audit.push(...rows); data.auditEnd = rows.length < 60; ctx.render();
  } catch (err) { ctx.toast(err.message); }
}

// ---------- eventos ----------
export function adminClick(e) {
  const t = e.target.closest('[data-adm-user],[data-adm-pass],[data-adm-del],[data-adm-setor],[data-adm-toggle],[data-adm-setor-del],[data-adm-move],[data-action^="adm-"]');
  if (!t) return false;
  const d = t.dataset;
  if (d.admUser) openUserForm(d.admUser);
  else if (d.admPass) openPassForm(d.admPass);
  else if (d.admDel) removeUser(d.admDel);
  else if (d.admSetor) openSetorForm(d.admSetor);
  else if (d.admToggle) { const s = data.setores.find(x => x.id === d.admToggle); setorAction(() => updateSetor(s.id, {ativo: !s.ativo}), s.ativo ? `Setor ${s.nome} desativado.` : `Setor ${s.nome} ativado.`); }
  else if (d.admSetorDel) { const s = data.setores.find(x => x.id === d.admSetorDel); if (confirm(`Excluir o setor ${s.nome}?`)) setorAction(() => deleteSetor(s.id), 'Setor excluído.'); }
  else if (d.admMove) moveSetor(d.admMove, d.dir);
  else if (d.action === 'adm-user-new') openUserForm();
  else if (d.action === 'adm-setor-new') openSetorForm();
  else if (d.action === 'adm-retry') { data.error = ''; ctx.render(); }
  else if (d.action === 'adm-import-run') runImport();
  else if (d.action === 'adm-import-cancel') { data.imp = null; ctx.render(); }
  else if (d.action === 'adm-audit-more') moreAudit();
  else return false;
  return true;
}

export function adminChange(e) {
  const id = e.target.id;
  if (id === 'adm-file' && e.target.files[0]) loadFile(e.target.files[0]);
  else if (id === 'adm-sheet') { data.imp.sheet = Number(e.target.value); data.imp.target = guessTarget(data.imp.sheets[data.imp.sheet].name) || data.imp.target; loadExisting().then(ctx.render, err => ctx.toast(err.message)); }
  else if (id === 'adm-target') { data.imp.target = e.target.value; loadExisting().then(ctx.render, err => ctx.toast(err.message)); }
  else if (id === 'adm-prune') data.imp.prune = e.target.checked;
  else if (id === 'adm-audit-tabela' || id === 'adm-audit-setor') { data.auditFilter[id === 'adm-audit-tabela' ? 'tabela' : 'setor'] = e.target.value; invalidate('audit'); ctx.render(); }
  else return false;
  return true;
}

// Arrastar e soltar na área de importação
document.addEventListener('dragover', e => { const z = e.target.closest?.('#adm-drop'); if (z) { e.preventDefault(); z.classList.add('over'); } });
document.addEventListener('dragleave', e => e.target.closest?.('#adm-drop')?.classList.remove('over'));
document.addEventListener('drop', e => { const z = e.target.closest?.('#adm-drop'); if (z && e.dataTransfer.files[0]) { e.preventDefault(); loadFile(e.dataTransfer.files[0]); } });

const initials = s => String(s).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
export {initials};
