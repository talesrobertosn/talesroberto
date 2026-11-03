-- Bunker · Pacientes: cadastro, evoluções (linha do tempo) e imagens (raio-x, fotos, PDFs)
--
-- Mesma regra das outras tabelas: só o dono cadastrado, só os próprios registros (private.proteger).
-- Os arquivos ficam no Storage, num bucket PRIVADO: só abrem com link assinado e temporário.

create table if not exists public.pacientes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 160),
  nascimento date,
  documento text check (length(documento) <= 60),
  telefone text check (length(telefone) <= 40),
  -- Diagnóstico e/ou procedimento principal, em uma linha ("Fratura do rádio distal D · placa volar").
  diagnostico text check (length(diagnostico) <= 300),
  observacoes text check (length(observacoes) <= 20000),
  arquivado boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists pacientes_nome on public.pacientes (user_id, nome);

create table if not exists public.paciente_evolucoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  paciente_id uuid not null references public.pacientes (id) on delete cascade,
  data date not null default current_date,
  tipo text not null default 'evolucao'
    check (tipo in ('consulta', 'cirurgia', 'retorno', 'raio-x', 'evolucao')),
  texto text not null default '' check (length(texto) <= 50000),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists paciente_evolucoes_linha on public.paciente_evolucoes (paciente_id, data desc, criado_em desc);

create table if not exists public.paciente_arquivos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  paciente_id uuid not null references public.pacientes (id) on delete cascade,
  evolucao_id uuid references public.paciente_evolucoes (id) on delete cascade,
  -- Caminho no bucket "pacientes": <user_id>/<paciente_id>/<arquivo>.
  caminho text not null check (length(caminho) <= 400),
  miniatura text check (length(miniatura) <= 400),
  tipo text not null default 'image/jpeg',
  bytes integer,
  largura integer,
  altura integer,
  legenda text check (length(legenda) <= 500),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists paciente_arquivos_paciente on public.paciente_arquivos (paciente_id, criado_em);

select private.proteger(t)
from unnest(array['pacientes', 'paciente_evolucoes', 'paciente_arquivos']) as t;

-- ── Storage ────────────────────────────────────────────────────────────────
-- Só roda onde existe o Storage do Supabase (o teste local não tem esse esquema).

do $bloco$
begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values (
    'pacientes', 'pacientes', false, 26214400,
    array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']
  )
  on conflict (id) do update
    set public = false,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

  execute 'drop policy if exists pacientes_somente_dono on storage.objects';
  execute $p$
    create policy pacientes_somente_dono on storage.objects for all to authenticated
      using (
        bucket_id = 'pacientes'
        and (storage.foldername(name))[1] = (select auth.uid())::text
        and private.e_dono()
      )
      with check (
        bucket_id = 'pacientes'
        and (storage.foldername(name))[1] = (select auth.uid())::text
        and private.e_dono()
      )
  $p$;
end
$bloco$;
