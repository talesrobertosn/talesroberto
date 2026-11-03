-- Bunker · dados do atendimento em cada evolução: hospital, cidade e código de atendimento.
-- Cada consulta ou cirurgia pode ser num hospital diferente, por isso ficam na evolução.

alter table public.paciente_evolucoes
  add column if not exists hospital text check (length(hospital) <= 160),
  add column if not exists cidade text check (length(cidade) <= 80),
  add column if not exists codigo_atendimento text check (length(codigo_atendimento) <= 60);

create index if not exists paciente_evolucoes_codigo
  on public.paciente_evolucoes (user_id, codigo_atendimento)
  where codigo_atendimento is not null;

-- ── Livro de cirurgias ─────────────────────────────────────────────────────
-- Contagem por semana, mês, ano e subárea; "residência" separa as cirurgias da residência médica.
-- Pode ser registro rápido (sem paciente) ou vir de uma evolução do tipo cirurgia (evolucao_id).

create table if not exists public.cirurgias (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data date not null default current_date,
  subarea text not null default 'trauma' check (subarea in (
    'trauma', 'joelho', 'quadril', 'coluna', 'ombro-cotovelo', 'mao', 'pe-tornozelo',
    'pediatrica', 'tumor', 'reconstrucao', 'outra'
  )),
  residencia boolean not null default false,
  descricao text check (length(descricao) <= 300),
  hospital text check (length(hospital) <= 160),
  paciente_id uuid references public.pacientes (id) on delete set null,
  evolucao_id uuid unique references public.paciente_evolucoes (id) on delete cascade,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists cirurgias_data on public.cirurgias (user_id, data desc);

select private.proteger('cirurgias');
