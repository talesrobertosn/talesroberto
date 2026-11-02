-- Bunker · Academia, Corpo e Diário
-- Todas as tabelas: user_id do dono, timestamps e private.proteger() (RLS + aal2 + dono).

-- ── Academia ───────────────────────────────────────────────────────────────

create table public.treino_exercicios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 120),
  grupo text not null check (length(grupo) between 1 and 40),
  unilateral boolean not null default false,
  -- Carga anotada é somada ao peso do corpo (ex.: barra fixa com carga).
  soma_peso_corporal boolean not null default false,
  observacoes text,
  arquivado boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (user_id, nome)
);

create table public.treino_planos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 120),
  descricao text,
  regras text[] not null default '{}',
  -- [{ "numero": 1, "rir": "3", "carga": "Partir da última referência" }, ...]
  rodadas jsonb not null default '[]'::jsonb check (jsonb_typeof(rodadas) = 'array'),
  versao integer not null default 1 check (versao >= 1),
  plano_origem_id uuid references public.treino_planos (id) on delete set null,
  ativo boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index treino_planos_um_ativo on public.treino_planos (user_id) where ativo;

create table public.treino_fichas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plano_id uuid not null references public.treino_planos (id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 80),
  tipo text,
  minutos integer check (minutos between 1 and 600),
  conteudo text,
  ordem integer not null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index treino_fichas_plano on public.treino_fichas (plano_id, ordem);

create table public.treino_itens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ficha_id uuid not null references public.treino_fichas (id) on delete cascade,
  exercicio_id uuid not null references public.treino_exercicios (id) on delete restrict,
  par text not null default '',
  ordem integer not null,
  prescricao_texto text not null,
  principal_series integer check (principal_series between 1 and 20),
  principal_min integer check (principal_min between 1 and 200),
  principal_max integer check (principal_max between 1 and 200),
  apoio_series integer not null check (apoio_series between 1 and 30),
  apoio_min integer not null check (apoio_min between 1 and 200),
  apoio_max integer not null check (apoio_max between 1 and 200),
  por_lado text check (por_lado in ('perna', 'lado')),
  descanso_s integer check (descanso_s between 0 and 1800),
  referencia_texto text,
  referencia_kg numeric(6, 2) check (referencia_kg >= 0),
  referencia_reps integer check (referencia_reps between 0 and 200),
  referencia_carga_adicional boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index treino_itens_ficha on public.treino_itens (ficha_id, ordem);
create index treino_itens_exercicio on public.treino_itens (exercicio_id);

create table public.treino_sessoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plano_id uuid references public.treino_planos (id) on delete set null,
  ficha_id uuid references public.treino_fichas (id) on delete set null,
  -- Nome da ficha no momento do treino: o histórico não muda se a ficha for renomeada.
  ficha_nome text,
  rodada integer check (rodada between 1 and 50),
  iniciada_em timestamptz not null default now(),
  concluida_em timestamptz check (concluida_em is null or concluida_em >= iniciada_em),
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index treino_sessoes_data on public.treino_sessoes (user_id, iniciada_em desc);

-- Uma linha por série, gravada no momento em que é feita.
create table public.treino_series (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  sessao_id uuid not null references public.treino_sessoes (id) on delete cascade,
  exercicio_id uuid not null references public.treino_exercicios (id) on delete restrict,
  item_id uuid references public.treino_itens (id) on delete set null,
  numero integer not null check (numero between 1 and 50),
  tipo text not null default 'normal' check (tipo in ('principal', 'apoio', 'normal', 'aquecimento')),
  kg numeric(6, 2) not null check (kg >= 0 and kg <= 2000),
  reps integer not null check (reps between 0 and 500),
  rir numeric(3, 1) check (rir between 0 and 10),
  rpe numeric(3, 1) check (rpe between 1 and 10),
  descanso_s integer check (descanso_s between 0 and 3600),
  lado text check (lado in ('direito', 'esquerdo')),
  observacao text,
  feita_em timestamptz not null default now(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index treino_series_exercicio on public.treino_series (user_id, exercicio_id, feita_em);
create index treino_series_sessao on public.treino_series (sessao_id, numero);

-- ── Corpo ──────────────────────────────────────────────────────────────────

create table public.corpo_pesos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  medido_em date not null default current_date,
  kg numeric(5, 2) not null check (kg between 20 and 400),
  observacao text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (user_id, medido_em)
);

create table public.corpo_metas (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  peso_inicial_kg numeric(5, 2),
  altura_cm numeric(5, 1),
  idade integer,
  fator_atividade numeric(3, 2),
  gasto_repouso_kcal integer,
  manutencao_kcal integer,
  kcal integer,
  proteina_g integer,
  gordura_g integer,
  carboidrato_g integer,
  creatina_g numeric(4, 1),
  objetivo text,
  ritmo_min_pct numeric(4, 2),
  ritmo_max_pct numeric(4, 2),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- ── Diário ─────────────────────────────────────────────────────────────────

create table public.diario_categorias (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 40),
  tom text not null default 'neutro' check (tom in ('positivo', 'negativo', 'neutro')),
  ordem integer not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (user_id, nome)
);

create table public.diario_registros (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  escrito_em timestamptz not null default now(),
  titulo text,
  texto text not null default '',
  humor integer check (humor between 1 and 5),
  categoria text,
  etiquetas text[] not null default '{}',
  busca tsvector generated always as (
    to_tsvector('portuguese', coalesce(titulo, '') || ' ' || coalesce(texto, '') || ' ' || coalesce(categoria, ''))
  ) stored,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (length(coalesce(titulo, '')) + length(texto) > 0)
);
create index diario_registros_data on public.diario_registros (user_id, escrito_em desc);
create index diario_registros_busca on public.diario_registros using gin (busca);
create index diario_registros_etiquetas on public.diario_registros using gin (etiquetas);

-- ── Proteção ───────────────────────────────────────────────────────────────

select private.proteger(t)
from unnest(array[
  'treino_exercicios', 'treino_planos', 'treino_fichas', 'treino_itens', 'treino_sessoes', 'treino_series',
  'corpo_pesos', 'corpo_metas', 'diario_categorias', 'diario_registros'
]) as t;
