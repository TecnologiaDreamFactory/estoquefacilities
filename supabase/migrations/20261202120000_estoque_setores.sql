-- Estoque por setor (Recepção, Copa, Rooftop)
-- Espelha a planilha "Lista Materiais copa, limpeza e escritório.xlsx":
--   Material | Referência | Quantidade Mensal
-- Compatível com Supabase (Postgres 15+): aplique com `supabase db push`
-- ou cole no SQL Editor do projeto.

create table if not exists public.estoque_setores (
  id         text primary key,
  nome       text not null,
  ordem      smallint not null default 0,
  created_at timestamptz not null default now()
);

comment on table public.estoque_setores is 'Setores com estoque próprio (recepcao, copa, rooftop).';

insert into public.estoque_setores (id, nome, ordem) values
  ('recepcao', 'Estoque Recepção', 1),
  ('copa',     'Estoque Copa',     2),
  ('rooftop',  'Estoque Rooftop',  3)
on conflict (id) do update set nome = excluded.nome, ordem = excluded.ordem;

create table if not exists public.estoque_itens (
  id                uuid primary key default gen_random_uuid(),
  setor_id          text not null references public.estoque_setores (id) on update cascade on delete restrict,
  material          text not null check (length(btrim(material)) between 1 and 120),
  referencia        text check (referencia is null or length(referencia) <= 80),
  quantidade_mensal numeric(12, 2) check (quantidade_mensal is null or quantidade_mensal >= 0),
  unidade_mensal    text check (unidade_mensal is null or length(unidade_mensal) <= 30),
  sob_demanda       boolean not null default false,
  saldo_atual       numeric(12, 2) not null default 0 check (saldo_atual >= 0),
  observacao        text check (observacao is null or length(observacao) <= 300),
  ordem             integer not null default 0,
  -- Quanto falta para cobrir a necessidade mensal. Nulo para itens sob demanda.
  a_comprar         numeric(12, 2) generated always as (
                      case
                        when sob_demanda or quantidade_mensal is null then null
                        else greatest(quantidade_mensal - saldo_atual, 0)
                      end
                    ) stored,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint estoque_itens_setor_material_key unique (setor_id, material),
  constraint estoque_itens_demanda_check check (sob_demanda or quantidade_mensal is not null)
);

comment on table public.estoque_itens is 'Materiais de cada setor: referência, necessidade mensal e saldo atual.';
comment on column public.estoque_itens.referencia is 'Embalagem / apresentação (ex.: caixa 400 unid, 5 litros).';
comment on column public.estoque_itens.quantidade_mensal is 'Necessidade mensal. Nulo quando o item é sob demanda.';
comment on column public.estoque_itens.a_comprar is 'max(quantidade_mensal - saldo_atual, 0); nulo para sob demanda.';

create index if not exists estoque_itens_setor_idx on public.estoque_itens (setor_id, ordem);

create or replace function public.estoque_itens_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists estoque_itens_updated_at on public.estoque_itens;
create trigger estoque_itens_updated_at
  before update on public.estoque_itens
  for each row execute function public.estoque_itens_touch_updated_at();

-- Row Level Security (padrão Supabase)
-- Leitura: qualquer cliente com a chave anon. Escrita: somente usuários autenticados.
-- O ambiente Docker local adiciona políticas extras para anon (docker/db/99-30-local-dev.sql).
alter table public.estoque_setores enable row level security;
alter table public.estoque_itens   enable row level security;

drop policy if exists "setores: leitura" on public.estoque_setores;
create policy "setores: leitura" on public.estoque_setores
  for select to anon, authenticated using (true);

drop policy if exists "itens: leitura" on public.estoque_itens;
create policy "itens: leitura" on public.estoque_itens
  for select to anon, authenticated using (true);

drop policy if exists "itens: inserir (autenticado)" on public.estoque_itens;
create policy "itens: inserir (autenticado)" on public.estoque_itens
  for insert to authenticated with check (true);

drop policy if exists "itens: alterar (autenticado)" on public.estoque_itens;
create policy "itens: alterar (autenticado)" on public.estoque_itens
  for update to authenticated using (true) with check (true);

drop policy if exists "itens: excluir (autenticado)" on public.estoque_itens;
create policy "itens: excluir (autenticado)" on public.estoque_itens
  for delete to authenticated using (true);

grant select on public.estoque_setores to anon, authenticated;
grant select on public.estoque_itens to anon, authenticated;
grant insert, update, delete on public.estoque_itens to authenticated;
