-- Bunker · prioridade nos Projetos: 1 Urgente, 2 Alta, 3 Média, 4 Baixa (nulo = sem prioridade).
-- "ranking" ordena os itens dentro do mesmo nível, na visão Prioridades (independe da ordem na árvore).

alter table public.projeto_nos
  add column if not exists prioridade smallint check (prioridade between 1 and 4),
  add column if not exists ranking integer not null default 0;

create index if not exists projeto_nos_prioridade on public.projeto_nos (user_id, prioridade, ranking);
