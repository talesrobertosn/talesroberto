-- Bunker · Rascunho de evoluções (visita na enfermaria): pacientes internados, a evolução de cada
-- dia (para copiar e colar no sistema do hospital) e a lista de pendências para a alta.

create table if not exists public.rascunho_pacientes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 160),
  idade integer check (idade between 0 and 130),
  codigo_atendimento text check (length(codigo_atendimento) <= 60),
  leito text check (length(leito) <= 40),
  diagnostico text check (length(diagnostico) <= 300),
  -- [{ "texto": "Raio-x de controle", "feito": false }, ...]
  pendencias jsonb not null default '[]'::jsonb check (jsonb_typeof(pendencias) = 'array'),
  ordem integer not null default 0,
  -- Alta: sai da lista do dia, mas o histórico fica.
  alta_em timestamptz,
  paciente_id uuid references public.pacientes (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists rascunho_pacientes_ativos on public.rascunho_pacientes (user_id, ordem) where alta_em is null;

create table if not exists public.rascunho_evolucoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rascunho_paciente_id uuid not null references public.rascunho_pacientes (id) on delete cascade,
  dia date not null default current_date,
  texto text not null default '' check (length(texto) <= 50000),
  feito boolean not null default false,
  copiado_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (rascunho_paciente_id, dia)
);

select private.proteger(t) from unnest(array['rascunho_pacientes', 'rascunho_evolucoes']) as t;
