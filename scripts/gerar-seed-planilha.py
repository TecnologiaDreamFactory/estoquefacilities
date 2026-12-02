"""Gera supabase/seed.sql a partir da planilha de materiais.

Uso: python scripts/gerar-seed-planilha.py [caminho.xlsx]
Requer: pip install openpyxl

Abas mapeadas:
  "recepção"        -> setor recepcao
  "copa e limpeza"  -> setor copa
O setor rooftop não tem aba na planilha e começa vazio.
"""
import re
import sys
import unicodedata
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
XLSX = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "planilhas" / "Lista Materiais copa, limpeza e escritório.xlsx"
OUT = ROOT / "supabase" / "seed.sql"


def norm(s):
    return unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().strip().lower()


SHEETS = {"recepcao": "recepcao", "copa e limpeza": "copa"}


def clean(v):
    if v is None:
        return None
    s = re.sub(r"\s+", " ", str(v)).strip()
    return None if s in ("", "_", "-") else s


def sql(v):
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return str(v)
    return "'" + v.replace("'", "''") + "'"


def parse_qty(text):
    """'8 unidades' -> (8, 'unidades', False); 'sob demanda' -> (None, None, True)."""
    if text is None or norm(text) == "sob demanda":
        return None, None, True
    m = re.match(r"^(\d+(?:[.,]\d+)?)\s*(.*)$", text)
    if not m:
        return None, text, True
    return float(m.group(1).replace(",", ".")), (m.group(2) or None), False


def main():
    wb = openpyxl.load_workbook(XLSX, read_only=True, data_only=True)
    lines = [
        "-- Gerado por scripts/gerar-seed-planilha.py a partir de:",
        f"-- {XLSX.name}",
        "-- Reexecutável: atualiza referência/quantidade sem apagar o saldo atual.",
        "",
    ]
    for ws in wb.worksheets:
        setor = SHEETS.get(norm(ws.title))
        if not setor:
            print(f"Aba ignorada: {ws.title}", file=sys.stderr)
            continue
        rows = []
        for i, row in enumerate(ws.iter_rows(min_row=2, values_only=True), start=1):
            material = clean(row[0] if len(row) > 0 else None)
            if not material:
                continue
            ref = clean(row[1] if len(row) > 1 else None)
            qtd, unid, sob = parse_qty(clean(row[2] if len(row) > 2 else None))
            qtd_sql = "null" if qtd is None else (str(int(qtd)) if qtd == int(qtd) else str(qtd))
            rows.append(f"  ({sql(setor)}, {sql(material)}, {sql(ref)}, {qtd_sql}, {sql(unid)}, {sql(sob)}, {i * 10})")
        lines.append(f"-- Aba \"{ws.title}\" -> setor {setor} ({len(rows)} itens)")
        lines.append("insert into public.estoque_itens (setor_id, material, referencia, quantidade_mensal, unidade_mensal, sob_demanda, ordem) values")
        lines.append(",\n".join(rows))
        lines.append("on conflict (setor_id, material) do update set")
        lines.append("  referencia = excluded.referencia, quantidade_mensal = excluded.quantidade_mensal,")
        lines.append("  unidade_mensal = excluded.unidade_mensal, sob_demanda = excluded.sob_demanda, ordem = excluded.ordem;")
        lines.append("")
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"Gerado {OUT}")


if __name__ == "__main__":
    main()
