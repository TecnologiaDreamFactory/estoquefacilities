// Leitor mínimo de planilhas para a importação da área de admin.
// .xlsx: descompacta o ZIP com DecompressionStream (nativo do navegador) e lê o XML das abas.
// .csv:  separador ; ou , detectado automaticamente, com suporte a aspas.
// Retorna {sheets: [{name, rows: [[célula, ...], ...]}]} com todos os valores como texto.

export async function readSpreadsheet(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv') || file.type === 'text/csv') return {sheets: [{name: file.name.replace(/\.csv$/i, ''), rows: parseCsv(await file.text())}]};
  if (!name.endsWith('.xlsx')) throw Error('Envie um arquivo .xlsx ou .csv.');
  if (file.size > 15 * 1024 * 1024) throw Error('Arquivo muito grande (máximo 15 MB).');
  return readXlsx(new Uint8Array(await file.arrayBuffer()));
}

// ---------- CSV ----------
export function parseCsv(text) {
  text = text.replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/, 1)[0];
  const sep = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(v => v.replace(/^'(?=[=+@-])/, '')));
}

// ---------- XLSX ----------
async function readXlsx(bytes) {
  const zip = unzipIndex(bytes);
  const xml = async path => {
    const entry = zip.get(path);
    if (!entry) return null;
    return new DOMParser().parseFromString(new TextDecoder().decode(await inflate(bytes, entry)), 'application/xml');
  };
  const wb = await xml('xl/workbook.xml');
  if (!wb) throw Error('Arquivo .xlsx inválido.');
  const rels = await xml('xl/_rels/workbook.xml.rels');
  const targets = new Map(Array.from(rels?.getElementsByTagName('Relationship') || [], r => [r.getAttribute('Id'), r.getAttribute('Target')]));
  const ssDoc = await xml('xl/sharedStrings.xml');
  const shared = ssDoc ? Array.from(ssDoc.getElementsByTagName('si'), si =>
    Array.from(si.getElementsByTagName('t')).filter(t => t.parentNode.nodeName !== 'rPh').map(t => t.textContent).join('')) : [];

  const sheets = [];
  for (const s of Array.from(wb.getElementsByTagName('sheet'))) {
    let target = targets.get(s.getAttribute('r:id')) || '';
    target = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
    const doc = await xml(target);
    if (!doc) continue;
    const rows = [];
    for (const r of Array.from(doc.getElementsByTagName('row'))) {
      const rowIndex = Number(r.getAttribute('r')) - 1;
      const out = [];
      for (const c of Array.from(r.getElementsByTagName('c'))) {
        const col = colIndex(c.getAttribute('r') || '') ?? out.length;
        const type = c.getAttribute('t');
        const v = c.getElementsByTagName('v')[0]?.textContent ?? '';
        out[col] = type === 's' ? shared[Number(v)] ?? ''
          : type === 'inlineStr' ? Array.from(c.getElementsByTagName('t'), t => t.textContent).join('')
          : type === 'b' ? (v === '1' ? 'VERDADEIRO' : 'FALSO')
          : v;
      }
      rows[Number.isFinite(rowIndex) && rowIndex >= 0 ? rowIndex : rows.length] = Array.from(out, x => x ?? '');
    }
    sheets.push({name: s.getAttribute('name') || `Aba ${sheets.length + 1}`, rows: Array.from(rows, x => x ?? [])});
  }
  if (!sheets.length) throw Error('Nenhuma aba encontrada no arquivo.');
  return {sheets};
}

function colIndex(ref) {
  const m = ref.match(/^([A-Z]+)/);
  if (!m) return null;
  return [...m[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
}

function unzipIndex(b) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw Error('Arquivo .xlsx inválido ou corrompido.');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const entries = new Map();
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw Error('Arquivo .xlsx inválido.');
    const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nameLen));
    entries.set(name, {method, size, local});
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function inflate(b, {method, size, local}) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
  const data = b.subarray(start, start + size);
  if (method === 0) return data;
  if (method !== 8) throw Error('Compressão do .xlsx não suportada.');
  if (typeof DecompressionStream === 'undefined') throw Error('Este navegador não lê .xlsx. Salve a planilha como .csv e envie de novo.');
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// ---------- Interpretação no modelo da planilha de materiais ----------
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
const clean = v => { const s = String(v ?? '').replace(/\s+/g, ' ').trim(); return ['', '_', '-'].includes(s) ? null : s; };

// "8 unidades" → {qtd: 8, unidade: 'unidades', sob: false}; "sob demanda" → {sob: true}
export function parseQty(text) {
  const t = clean(text);
  if (!t || norm(t) === 'sob demanda') return {qtd: null, unidade: null, sob: true};
  const m = t.match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
  if (!m) return {qtd: null, unidade: null, sob: true};
  return {qtd: Number(m[1].replace(',', '.')), unidade: m[2] || null, sob: false};
}

// Linhas → itens. Detecta as colunas pelo cabeçalho (Material, Referência, Quantidade mensal);
// sem cabeçalho reconhecível, usa as três primeiras colunas.
export function rowsToItems(rows) {
  const headerAt = rows.findIndex(r => r.some(c => norm(c) === 'material'));
  let cols = {material: 0, referencia: 1, quantidade: 2}, start = 0;
  if (headerAt >= 0) {
    const h = rows[headerAt].map(norm);
    const find = (...keys) => h.findIndex(c => keys.some(k => c.startsWith(k)));
    cols = {material: find('material'), referencia: find('referencia', 'embalagem'), quantidade: find('quantidade', 'qtd')};
    start = headerAt + 1;
  }
  const seen = new Set(), items = [], skipped = [];
  rows.slice(start).forEach((r, i) => {
    const material = clean(r[cols.material]);
    if (!material) return;
    if (material.length > 120) { skipped.push({linha: start + i + 1, motivo: 'nome com mais de 120 caracteres'}); return; }
    const key = norm(material);
    if (seen.has(key)) { skipped.push({linha: start + i + 1, motivo: `“${material}” repetido`}); return; }
    seen.add(key);
    const q = parseQty(cols.quantidade >= 0 ? r[cols.quantidade] : null);
    items.push({material, referencia: cols.referencia >= 0 ? clean(r[cols.referencia])?.slice(0, 80) ?? null : null, quantidade_mensal: q.qtd, unidade_mensal: q.unidade?.slice(0, 30) ?? null, sob_demanda: q.sob});
  });
  return {items, skipped, header: headerAt >= 0};
}
