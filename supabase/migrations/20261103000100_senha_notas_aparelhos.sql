-- Bunker · login só com senha, Notas e Aparelhos conectados
--
-- 1. Tira a exigência do segundo fator (Tales, 03/11/2026: entrar rápido, inclusive na academia).
--    Continua valendo: o registro é do dono logado e quem está logado é o dono cadastrado.
-- 2. Notas: blocos de texto com abas, salvos automaticamente.
-- 3. Aparelhos: lista das sessões abertas da conta e desconexão de uma delas.

-- ── 1. Acesso sem segundo fator ─────────────────────────────────────────────

create or replace function private.pode_acessar(dono_do_registro uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select dono_do_registro = (select auth.uid())
     and private.e_dono()
$$;

-- ── 2. Notas ────────────────────────────────────────────────────────────────

create table if not exists public.notas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  titulo text not null default 'Nova aba' check (length(trim(titulo)) between 1 and 60),
  -- texto: bloco livre · lista: checklist, uma linha por item ("[ ] item" ou "[x] item").
  tipo text not null default 'texto' check (tipo in ('texto', 'lista')),
  conteudo text not null default '' check (length(conteudo) <= 500000),
  ordem integer not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists notas_ordem on public.notas (user_id, ordem);

select private.proteger('notas');

-- ── 3. Aparelhos conectados ─────────────────────────────────────────────────
-- auth.sessions não é exposta pela API; estas funções mostram só as sessões do dono.

create or replace function public.bunker_aparelhos()
returns table (
  id uuid,
  criada_em timestamptz,
  ultimo_uso timestamptz,
  navegador text,
  ip text,
  atual boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id,
         s.created_at,
         coalesce(s.refreshed_at at time zone 'UTC', s.updated_at, s.created_at),
         coalesce(s.user_agent, ''),
         coalesce(host(s.ip), ''),
         s.id::text = coalesce((select auth.jwt() ->> 'session_id'), '')
  from auth.sessions s
  where s.user_id = (select auth.uid())
    and private.pode_acessar((select auth.uid()))
    and (s.not_after is null or s.not_after > now())
  order by 3 desc
$$;

create or replace function public.bunker_desconectar(aparelho uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.pode_acessar((select auth.uid())) then
    raise exception 'acesso negado' using errcode = '42501';
  end if;
  delete from auth.sessions where id = aparelho and user_id = (select auth.uid());
end
$$;

revoke all on function public.bunker_aparelhos() from public, anon;
revoke all on function public.bunker_desconectar(uuid) from public, anon;
grant execute on function public.bunker_aparelhos() to authenticated;
grant execute on function public.bunker_desconectar(uuid) to authenticated;
