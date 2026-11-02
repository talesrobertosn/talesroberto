-- Bunker · projeto Supabase PESSOAL · fundação de segurança
--
-- Regra única de acesso, aplicada pela RLS em todas as tabelas do bunker:
--   1. o registro pertence a quem está logado (user_id = auth.uid());
--   2. quem está logado é o dono cadastrado em private.dono;
--   3. a sessão passou pelo segundo fator (aal2 no JWT).
-- Sem qualquer um dos três, o banco devolve zero linhas e recusa gravações.
-- O módulo clínico NÃO mora aqui: terá projeto Supabase próprio (Fase 4).

create schema if not exists private;
revoke all on schema private from public;
revoke all on schema private from anon;
grant usage on schema private to authenticated;

-- Único dono. Preenchido à mão no SQL Editor (docs/PASSO-A-PASSO.md, passo 8).
create table if not exists private.dono (
  user_id uuid primary key references auth.users (id) on delete cascade,
  criado_em timestamptz not null default now()
);
create unique index if not exists dono_unico on private.dono ((true));
revoke all on private.dono from public, anon, authenticated;

create or replace function private.e_dono()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.dono d where d.user_id = (select auth.uid()))
$$;

create or replace function private.pode_acessar(dono_do_registro uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select dono_do_registro = (select auth.uid())
     and coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
     and private.e_dono()
$$;

revoke all on function private.e_dono() from public, anon;
revoke all on function private.pode_acessar(uuid) from public, anon;
grant execute on function private.e_dono() to authenticated;
grant execute on function private.pode_acessar(uuid) to authenticated;

create or replace function private.tocar_atualizado_em()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end
$$;

-- Aplica RLS, a política única, os privilégios e o gatilho de atualização numa tabela do bunker.
create or replace function private.proteger(tabela text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  execute format('alter table public.%I enable row level security', tabela);
  execute format('alter table public.%I force row level security', tabela);
  execute format('drop policy if exists somente_dono on public.%I', tabela);
  execute format(
    'create policy somente_dono on public.%I for all to authenticated
       using (private.pode_acessar(user_id)) with check (private.pode_acessar(user_id))',
    tabela
  );
  execute format('revoke all on public.%I from anon, public', tabela);
  execute format('grant select, insert, update, delete on public.%I to authenticated', tabela);
  execute format('drop trigger if exists tocar_atualizado_em on public.%I', tabela);
  execute format(
    'create trigger tocar_atualizado_em before update on public.%I
       for each row execute function private.tocar_atualizado_em()',
    tabela
  );
end
$$;
revoke all on function private.proteger(text) from public, anon, authenticated;
