-- Login real (Supabase Auth), perfis de acesso, setores gerenciáveis e histórico de alterações.
-- Depende de: 20261202120000_estoque_setores.sql
-- Primeiro administrador (rode uma vez no SQL Editor ou via psql, com a sua senha):
--   select public.criar_usuario_interno('voce@empresa.com', 'uma-senha-forte', 'Seu nome', 'admin');

-- ---------------------------------------------------------------------------
-- 1. Setores gerenciáveis pela área de admin
-- ---------------------------------------------------------------------------
alter table public.estoque_setores
  add column if not exists descricao  text,
  add column if not exists icone      text not null default '▦',
  add column if not exists ativo      boolean not null default true,
  add column if not exists updated_at timestamptz not null default now();

do $$ begin
  alter table public.estoque_setores add constraint estoque_setores_id_check check (id ~ '^[a-z0-9][a-z0-9-]{0,39}$');
  alter table public.estoque_setores add constraint estoque_setores_nome_check check (length(btrim(nome)) between 1 and 60);
  alter table public.estoque_setores add constraint estoque_setores_desc_check check (descricao is null or length(descricao) <= 240);
  alter table public.estoque_setores add constraint estoque_setores_icone_check check (length(icone) <= 4);
exception when duplicate_object then null; end $$;

update public.estoque_setores set nome = 'Recepção', icone = '⌂',
  descricao = 'Espelho da aba “recepção” da planilha de materiais (escritório).' where id = 'recepcao' and nome = 'Estoque Recepção';
update public.estoque_setores set nome = 'Copa', icone = '♧',
  descricao = 'Espelho da aba “copa e limpeza” da planilha de materiais.' where id = 'copa' and nome = 'Estoque Copa';
update public.estoque_setores set nome = 'Rooftop', icone = '☀',
  descricao = 'Mesmo modelo da planilha: material, referência e quantidade mensal.' where id = 'rooftop' and nome = 'Estoque Rooftop';

drop trigger if exists estoque_setores_updated_at on public.estoque_setores;
create trigger estoque_setores_updated_at before update on public.estoque_setores
  for each row execute function public.estoque_itens_touch_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Perfis (um por usuário do Auth) e setores que cada um acessa
-- ---------------------------------------------------------------------------
create table if not exists public.perfis (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  nome       text not null default '' check (length(nome) <= 120),
  papel      text not null default 'leitor' check (papel in ('admin', 'editor', 'leitor')),
  ativo      boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.perfis is 'Perfil de acesso de cada usuário. Novos usuários entram inativos até um admin liberar.';

create table if not exists public.perfil_setores (
  perfil_id uuid not null references public.perfis (id) on delete cascade,
  setor_id  text not null references public.estoque_setores (id) on update cascade on delete cascade,
  primary key (perfil_id, setor_id)
);
comment on table public.perfil_setores is 'Setores que editores e leitores podem ver. Admin vê todos.';

drop trigger if exists perfis_updated_at on public.perfis;
create trigger perfis_updated_at before update on public.perfis
  for each row execute function public.estoque_itens_touch_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Funções de autorização (usadas nas políticas RLS)
-- ---------------------------------------------------------------------------
create or replace function public.app_papel()
returns text language sql stable security definer set search_path = '' as $$
  select p.papel from public.perfis p where p.id = auth.uid() and p.ativo
$$;

create or replace function public.app_is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.app_papel() = 'admin', false)
$$;

create or replace function public.app_pode_setor(p_setor text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.app_is_admin() or exists (
    select 1 from public.perfil_setores ps join public.perfis p on p.id = ps.perfil_id
    where ps.perfil_id = auth.uid() and ps.setor_id = p_setor and p.ativo)
$$;

-- ---------------------------------------------------------------------------
-- 4. Todo usuário criado no Auth ganha um perfil inativo
-- ---------------------------------------------------------------------------
create or replace function public.app_novo_usuario()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfis (id, email, nome)
  values (new.id, coalesce(new.email, ''), coalesce(nullif(btrim(new.raw_user_meta_data ->> 'nome'), ''), split_part(coalesce(new.email, ''), '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists app_novo_usuario on auth.users;
create trigger app_novo_usuario after insert on auth.users
  for each row execute function public.app_novo_usuario();

insert into public.perfis (id, email, nome)
select u.id, coalesce(u.email, ''), split_part(coalesce(u.email, ''), '@', 1) from auth.users u
on conflict (id) do nothing;

-- Nunca deixar o sistema sem administrador ativo.
create or replace function public.perfis_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.papel = 'admin' and old.ativo
     and (tg_op = 'DELETE' or new.papel <> 'admin' or not new.ativo)
     and not exists (select 1 from public.perfis where papel = 'admin' and ativo and id <> old.id) then
    raise exception 'É preciso manter pelo menos um administrador ativo.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and new.email is distinct from old.email and auth.uid() is not null then
    raise exception 'O e-mail não pode ser alterado por aqui.' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists perfis_guard on public.perfis;
create trigger perfis_guard before update or delete on public.perfis
  for each row execute function public.perfis_guard();

-- ---------------------------------------------------------------------------
-- 5. Criação de usuários (sem expor a chave service_role no navegador)
-- ---------------------------------------------------------------------------
create or replace function public.criar_usuario_interno(p_email text, p_senha text, p_nome text, p_papel text, p_setores text[] default '{}')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id    uuid := gen_random_uuid();
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Informe um e-mail válido.' using errcode = '22023'; end if;
  if length(coalesce(p_senha, '')) < 8 then raise exception 'A senha precisa ter pelo menos 8 caracteres.' using errcode = '22023'; end if;
  if p_papel not in ('admin', 'editor', 'leitor') then raise exception 'Perfil inválido.' using errcode = '22023'; end if;
  if exists (select 1 from auth.users where email = v_email) then raise exception 'Já existe um usuário com este e-mail.' using errcode = '23505'; end if;

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change, email_change_token_new)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
          extensions.crypt(p_senha, extensions.gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}', jsonb_build_object('nome', btrim(coalesce(p_nome, ''))),
          now(), now(), '', '', '', '');
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (v_id::text, v_id, jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true), 'email', now(), now(), now());

  update public.perfis set nome = btrim(coalesce(p_nome, '')), papel = p_papel, ativo = true where id = v_id;
  insert into public.perfil_setores (perfil_id, setor_id)
  select v_id, s from unnest(coalesce(p_setores, '{}')) s on conflict do nothing;
  return v_id;
end;
$$;
revoke all on function public.criar_usuario_interno(text, text, text, text, text[]) from public, anon, authenticated;

create or replace function public.admin_criar_usuario(p_email text, p_senha text, p_nome text, p_papel text, p_setores text[] default '{}')
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not public.app_is_admin() then raise exception 'Apenas administradores.' using errcode = '42501'; end if;
  return public.criar_usuario_interno(p_email, p_senha, p_nome, p_papel, p_setores);
end;
$$;

create or replace function public.admin_definir_senha(p_id uuid, p_senha text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.app_is_admin() then raise exception 'Apenas administradores.' using errcode = '42501'; end if;
  if length(coalesce(p_senha, '')) < 8 then raise exception 'A senha precisa ter pelo menos 8 caracteres.' using errcode = '22023'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_senha, extensions.gen_salt('bf')), updated_at = now() where id = p_id;
  if not found then raise exception 'Usuário não encontrado.' using errcode = 'P0002'; end if;
  delete from auth.sessions where user_id = p_id;   -- encerra as sessões abertas
end;
$$;

create or replace function public.admin_definir_setores(p_id uuid, p_setores text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.app_is_admin() then raise exception 'Apenas administradores.' using errcode = '42501'; end if;
  delete from public.perfil_setores where perfil_id = p_id and setor_id <> all (coalesce(p_setores, '{}'));
  insert into public.perfil_setores (perfil_id, setor_id)
  select p_id, s from unnest(coalesce(p_setores, '{}')) s on conflict do nothing;
end;
$$;

create or replace function public.admin_excluir_usuario(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.app_is_admin() then raise exception 'Apenas administradores.' using errcode = '42501'; end if;
  if p_id = auth.uid() then raise exception 'Você não pode excluir o próprio usuário.' using errcode = 'P0001'; end if;
  delete from auth.users where id = p_id;
end;
$$;

revoke all on function public.admin_criar_usuario(text, text, text, text, text[]) from public, anon;
revoke all on function public.admin_definir_senha(uuid, text) from public, anon;
revoke all on function public.admin_definir_setores(uuid, text[]) from public, anon;
revoke all on function public.admin_excluir_usuario(uuid) from public, anon;
grant execute on function public.admin_criar_usuario(text, text, text, text, text[]) to authenticated;
grant execute on function public.admin_definir_senha(uuid, text) to authenticated;
grant execute on function public.admin_definir_setores(uuid, text[]) to authenticated;
grant execute on function public.admin_excluir_usuario(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Editor só altera saldo e observação
-- ---------------------------------------------------------------------------
create or replace function public.estoque_itens_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not public.app_is_admin()
     and (new.setor_id, new.material, new.referencia, new.quantidade_mensal, new.unidade_mensal, new.sob_demanda, new.ordem)
         is distinct from (old.setor_id, old.material, old.referencia, old.quantidade_mensal, old.unidade_mensal, old.sob_demanda, old.ordem) then
    raise exception 'Seu perfil só pode alterar o saldo e a observação.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists estoque_itens_guard on public.estoque_itens;
create trigger estoque_itens_guard before update on public.estoque_itens
  for each row execute function public.estoque_itens_guard();

-- ---------------------------------------------------------------------------
-- 7. Histórico de alterações
-- ---------------------------------------------------------------------------
create table if not exists public.auditoria (
  id            bigint generated always as identity primary key,
  ocorrido_em   timestamptz not null default now(),
  usuario_id    uuid,
  usuario_email text,
  tabela        text not null,
  acao          text not null check (acao in ('insert', 'update', 'delete')),
  registro_id   text,
  setor_id      text,
  antes         jsonb,
  depois        jsonb
);
create index if not exists auditoria_ocorrido_idx on public.auditoria (ocorrido_em desc);
create index if not exists auditoria_setor_idx on public.auditoria (setor_id, ocorrido_em desc);
comment on table public.auditoria is 'Quem alterou o quê e quando (itens, setores, perfis e acessos).';

create or replace function public.auditar()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
begin
  if tg_op = 'UPDATE' and (v_old - 'updated_at') = (v_new - 'updated_at') then return new; end if;
  insert into public.auditoria (usuario_id, usuario_email, tabela, acao, registro_id, setor_id, antes, depois)
  values (auth.uid(), auth.jwt() ->> 'email', tg_table_name, lower(tg_op),
          coalesce(v_row ->> 'id', v_row ->> 'perfil_id'),
          case tg_table_name when 'estoque_setores' then v_row ->> 'id' else v_row ->> 'setor_id' end,
          v_old, v_new);
  return coalesce(new, old);
end;
$$;

do $$ declare t text; begin
  foreach t in array array['estoque_itens', 'estoque_setores', 'perfis', 'perfil_setores'] loop
    execute format('drop trigger if exists auditar on public.%I', t);
    execute format('create trigger auditar after insert or update or delete on public.%I for each row execute function public.auditar()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 8. Row Level Security: tudo exige login; o que cada um vê depende do perfil
-- ---------------------------------------------------------------------------
drop policy if exists "setores: leitura" on public.estoque_setores;
drop policy if exists "itens: leitura" on public.estoque_itens;
drop policy if exists "itens: inserir (autenticado)" on public.estoque_itens;
drop policy if exists "itens: alterar (autenticado)" on public.estoque_itens;
drop policy if exists "itens: excluir (autenticado)" on public.estoque_itens;
drop policy if exists "itens: inserir (local anon)" on public.estoque_itens;
drop policy if exists "itens: alterar (local anon)" on public.estoque_itens;
drop policy if exists "itens: excluir (local anon)" on public.estoque_itens;

alter table public.perfis         enable row level security;
alter table public.perfil_setores enable row level security;
alter table public.auditoria      enable row level security;

drop policy if exists "setores: ver" on public.estoque_setores;
create policy "setores: ver" on public.estoque_setores for select to authenticated
  using (public.app_is_admin() or (ativo and public.app_pode_setor(id)));
drop policy if exists "setores: admin" on public.estoque_setores;
create policy "setores: admin" on public.estoque_setores for all to authenticated
  using (public.app_is_admin()) with check (public.app_is_admin());

drop policy if exists "itens: ver" on public.estoque_itens;
create policy "itens: ver" on public.estoque_itens for select to authenticated
  using (public.app_pode_setor(setor_id));
drop policy if exists "itens: inserir" on public.estoque_itens;
create policy "itens: inserir" on public.estoque_itens for insert to authenticated
  with check (public.app_is_admin());
drop policy if exists "itens: alterar" on public.estoque_itens;
create policy "itens: alterar" on public.estoque_itens for update to authenticated
  using (public.app_papel() in ('admin', 'editor') and public.app_pode_setor(setor_id))
  with check (public.app_papel() in ('admin', 'editor') and public.app_pode_setor(setor_id));
drop policy if exists "itens: excluir" on public.estoque_itens;
create policy "itens: excluir" on public.estoque_itens for delete to authenticated
  using (public.app_is_admin());

drop policy if exists "perfis: ver" on public.perfis;
create policy "perfis: ver" on public.perfis for select to authenticated
  using (id = auth.uid() or public.app_is_admin());
drop policy if exists "perfis: admin altera" on public.perfis;
create policy "perfis: admin altera" on public.perfis for update to authenticated
  using (public.app_is_admin()) with check (public.app_is_admin());

drop policy if exists "perfil_setores: ver" on public.perfil_setores;
create policy "perfil_setores: ver" on public.perfil_setores for select to authenticated
  using (perfil_id = auth.uid() or public.app_is_admin());

drop policy if exists "auditoria: admin" on public.auditoria;
create policy "auditoria: admin" on public.auditoria for select to authenticated
  using (public.app_is_admin());

revoke all on public.estoque_setores, public.estoque_itens, public.perfis, public.perfil_setores, public.auditoria from anon;
grant select, insert, update, delete on public.estoque_setores, public.estoque_itens to authenticated;
revoke insert, update, delete on public.perfis, public.perfil_setores, public.auditoria from authenticated;
grant select on public.perfis, public.perfil_setores, public.auditoria to authenticated;
grant update (nome, papel, ativo) on public.perfis to authenticated;

notify pgrst, 'reload schema';
