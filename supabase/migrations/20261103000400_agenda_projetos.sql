-- Bunker · Agenda (compromissos com "feito") e Projetos em árvore.

create table if not exists public.compromissos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  titulo text not null check (length(trim(titulo)) between 1 and 200),
  inicio timestamptz not null,
  dia_inteiro boolean not null default false,
  duracao_min integer not null default 60 check (duracao_min between 0 and 10080),
  local text check (length(local) <= 200),
  notas text check (length(notas) <= 5000),
  -- Minutos antes do início para avisar (nulo = sem aviso). Usado pelo aviso por e-mail e pelo calendário do iPhone.
  lembrete_min integer check (lembrete_min between 0 and 20160),
  lembrete_enviado_em timestamptz,
  feito boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists compromissos_inicio on public.compromissos (user_id, inicio);

create table if not exists public.projeto_nos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pai_id uuid references public.projeto_nos (id) on delete cascade,
  titulo text not null check (length(trim(titulo)) between 1 and 200),
  nota text check (length(nota) <= 5000),
  estado text not null default 'ideia' check (estado in ('ideia', 'fazendo', 'feito')),
  ordem integer not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists projeto_nos_pai on public.projeto_nos (user_id, pai_id, ordem);

select private.proteger(t) from unnest(array['compromissos', 'projeto_nos']) as t;

-- ── Arquivos (o "pendrive") ────────────────────────────────────────────────
-- Qualquer tipo de arquivo, num bucket privado, sem limite próprio por arquivo: vale o limite
-- global do projeto (50 MB no plano gratuito do Supabase). Espaço total do plano gratuito: 1 GB,
-- somando os raio-x. Apagar no site apaga o arquivo do Storage também.

create table if not exists public.arquivos_pessoais (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 255),
  caminho text not null check (length(caminho) <= 400),
  tipo text not null default 'application/octet-stream',
  bytes bigint not null default 0,
  pasta text check (length(pasta) <= 80),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists arquivos_pessoais_data on public.arquivos_pessoais (user_id, criado_em desc);

select private.proteger('arquivos_pessoais');

do $bloco$
begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('arquivos', 'arquivos', false, null, null)
  on conflict (id) do update set public = false, file_size_limit = null, allowed_mime_types = null;

  execute 'drop policy if exists arquivos_somente_dono on storage.objects';
  execute $p$
    create policy arquivos_somente_dono on storage.objects for all to authenticated
      using (
        bucket_id = 'arquivos'
        and (storage.foldername(name))[1] = (select auth.uid())::text
        and private.e_dono()
      )
      with check (
        bucket_id = 'arquivos'
        and (storage.foldername(name))[1] = (select auth.uid())::text
        and private.e_dono()
      )
  $p$;
end
$bloco$;
