// Cliente mínimo de Auth (GoTrue) + REST (PostgREST), compatível com o Supabase.
// Sem dependências: usa fetch e guarda a sessão no localStorage.
import {SUPABASE} from './config.js';

const BASE = SUPABASE.url.replace(/\/$/, '');
const SESSION_KEY = 'df-facilities-session';
const listeners = new Set();
let session = readSession();
let refreshing = null;

function readSession() {
  try { const s = JSON.parse(localStorage.getItem(SESSION_KEY)); return s?.access_token && s?.refresh_token ? s : null; } catch { return null; }
}
function storeSession(s) {
  session = s;
  try { s ? localStorage.setItem(SESSION_KEY, JSON.stringify(s)) : localStorage.removeItem(SESSION_KEY); } catch { /* modo privado */ }
  listeners.forEach(fn => fn(session));
}
function fromToken(t) {
  return {access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at || Math.floor(Date.now() / 1000) + (t.expires_in || 3600), user: {id: t.user?.id, email: t.user?.email}};
}
const baseHeaders = () => SUPABASE.anonKey ? {apikey: SUPABASE.anonKey} : {};

async function authPost(path, body, token) {
  let res;
  try {
    res = await fetch(`${BASE}/auth/v1${path}`, {method: 'POST', headers: {...baseHeaders(), 'Content-Type': 'application/json', ...(token ? {Authorization: 'Bearer ' + token} : {})}, body: JSON.stringify(body ?? {})});
  } catch { throw Error('Não foi possível conectar ao servidor. Verifique se o Docker está rodando: docker compose up -d'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = data.error_code || data.error || data.code;
    if (code === 'invalid_credentials' || code === 'invalid_grant' || res.status === 400) throw Error('E-mail ou senha incorretos.');
    if (res.status === 429) throw Error('Muitas tentativas. Aguarde um pouco e tente de novo.');
    throw Error(data.msg || data.message || data.error_description || `Erro ${res.status} no login.`);
  }
  return data;
}

export const auth = {
  get session() { return session; },
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  async signIn(email, password) {
    storeSession(fromToken(await authPost('/token?grant_type=password', {email: email.trim().toLowerCase(), password})));
    return session;
  },
  async signOut() {
    const token = session?.access_token;
    storeSession(null);
    if (token) authPost('/logout', {}, token).catch(() => {});
  },
  // Sessão válida (renovando o token se preciso) ou null.
  async restore() {
    if (!session) return null;
    try { await ensureFresh(); return session; } catch { return null; }
  },
};

async function ensureFresh(force = false) {
  if (!session) throw Error('Sessão encerrada. Entre novamente.');
  if (!force && session.expires_at - 60 > Date.now() / 1000) return;
  refreshing ||= authPost('/token?grant_type=refresh_token', {refresh_token: session.refresh_token})
    .then(t => storeSession(fromToken(t)))
    .catch(err => { storeSession(null); throw Error('Sua sessão expirou. Entre novamente.', {cause: err}); })
    .finally(() => { refreshing = null; });
  return refreshing;
}

// ---------- REST ----------
const ERRORS = {
  '23505': 'Já existe um registro com este nome neste lugar.',
  '23503': 'Este registro ainda está em uso. Desative-o em vez de excluir.',
  '23514': 'Algum valor está fora do permitido. Revise os campos.',
  '42501': 'Seu perfil não tem permissão para esta ação.',
  'PGRST301': 'Sua sessão expirou. Entre novamente.',
};

async function req(path, {method = 'GET', body, prefer, retry = true} = {}) {
  await ensureFresh();
  const headers = {...baseHeaders(), Accept: 'application/json', Authorization: 'Bearer ' + session.access_token};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (prefer) headers.Prefer = prefer;
  let res;
  try {
    res = await fetch(`${BASE}/rest/v1${path}`, {method, headers, body: body === undefined ? undefined : JSON.stringify(body)});
  } catch { throw Error('Não foi possível conectar ao banco. Verifique se o Docker está rodando: docker compose up -d'); }
  if (res.status === 401 && retry) { await ensureFresh(true); return req(path, {method, body, prefer, retry: false}); }
  if (!res.ok) {
    let msg;
    try {
      const j = await res.json();
      const own = ['P0001', 'P0002', '22023'].includes(j.code) || (j.code === '42501' && !/permission denied/i.test(j.message || ''));
      msg = own ? j.message : ERRORS[j.code] || j.message;
    } catch { /* corpo vazio */ }
    throw Error(msg || `Erro ${res.status} ao acessar o banco.`);
  }
  return res.status === 204 ? null : res.json();
}
const one = rows => { if (!rows?.length) throw Error(ERRORS['42501']); return rows[0]; };
const enc = encodeURIComponent;
const rpc = (fn, args) => req(`/rpc/${fn}`, {method: 'POST', body: args});

// Perfil do usuário logado
export async function getMe() {
  const id = session?.user?.id;
  const [perfil] = await req(`/perfis?select=id,email,nome,papel,ativo&id=eq.${enc(id)}`);
  return perfil || null;
}

// Setores
const SETOR_COLS = 'id,nome,descricao,icone,ordem,ativo';
export const listSetores = () => req(`/estoque_setores?select=${SETOR_COLS}&order=ordem.asc,nome.asc`);
export const createSetor = s => req(`/estoque_setores?select=${SETOR_COLS}`, {method: 'POST', body: s, prefer: 'return=representation'}).then(one);
export const updateSetor = (id, patch) => req(`/estoque_setores?select=${SETOR_COLS}&id=eq.${enc(id)}`, {method: 'PATCH', body: patch, prefer: 'return=representation'}).then(one);
export const deleteSetor = id => req(`/estoque_setores?select=id&id=eq.${enc(id)}`, {method: 'DELETE', prefer: 'return=representation'}).then(one);
export const countItemsBySetor = () => req('/estoque_itens?select=setor_id').then(rows => rows.reduce((m, r) => (m[r.setor_id] = (m[r.setor_id] || 0) + 1, m), {}));

// Itens
const ITEM_COLS = 'id,setor_id,material,referencia,quantidade_mensal,unidade_mensal,sob_demanda,saldo_atual,observacao,ordem,a_comprar,updated_at';
export const listItems = setor => req(`/estoque_itens?select=${ITEM_COLS}&setor_id=eq.${enc(setor)}&order=ordem.asc,material.asc`);
export const createItem = item => req(`/estoque_itens?select=${ITEM_COLS}`, {method: 'POST', body: item, prefer: 'return=representation'}).then(one);
export const updateItem = (id, patch) => req(`/estoque_itens?select=${ITEM_COLS}&id=eq.${enc(id)}`, {method: 'PATCH', body: patch, prefer: 'return=representation'}).then(one);
export const deleteItem = id => req(`/estoque_itens?select=id&id=eq.${enc(id)}`, {method: 'DELETE', prefer: 'return=representation'}).then(one);
// Importação: insere ou atualiza por (setor, material) sem tocar no saldo atual.
export const upsertItems = rows => req('/estoque_itens?on_conflict=setor_id,material&select=id', {method: 'POST', body: rows, prefer: 'resolution=merge-duplicates,return=representation'});
export const deleteItems = ids => ids.length ? req(`/estoque_itens?id=in.(${ids.map(enc).join(',')})`, {method: 'DELETE'}) : Promise.resolve();

// Usuários e acessos (área de admin)
export const listPerfis = () => req('/perfis?select=id,email,nome,papel,ativo,created_at&order=nome.asc');
export const listAcessos = () => req('/perfil_setores?select=perfil_id,setor_id');
export const updatePerfil = (id, patch) => req(`/perfis?select=id,email,nome,papel,ativo&id=eq.${enc(id)}`, {method: 'PATCH', body: patch, prefer: 'return=representation'}).then(one);
export const criarUsuario = (u) => rpc('admin_criar_usuario', {p_email: u.email, p_senha: u.senha, p_nome: u.nome, p_papel: u.papel, p_setores: u.setores});
export const definirSenha = (id, senha) => rpc('admin_definir_senha', {p_id: id, p_senha: senha});
export const definirSetores = (id, setores) => rpc('admin_definir_setores', {p_id: id, p_setores: setores});
export const excluirUsuario = id => rpc('admin_excluir_usuario', {p_id: id});

// Histórico
export function listAuditoria({offset = 0, limit = 60, setor = '', tabela = ''} = {}) {
  let q = `/auditoria?select=id,ocorrido_em,usuario_id,usuario_email,tabela,acao,registro_id,setor_id,antes,depois&order=id.desc&offset=${offset}&limit=${limit}`;
  if (setor) q += `&setor_id=eq.${enc(setor)}`;
  if (tabela) q += `&tabela=eq.${enc(tabela)}`;
  return req(q);
}
