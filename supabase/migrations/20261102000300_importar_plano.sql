-- Importa um plano de treino completo (exercícios, plano, fichas, itens e, opcionalmente,
-- metas do corpo) numa única transação: ou entra tudo, ou nada.
-- security invoker: roda com as permissões de quem chama, então a RLS vale normalmente.

create or replace function public.treino_importar_plano(dados jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_plano uuid;
  v_ficha uuid;
  v_ex jsonb;
  v_fi jsonb;
  v_it jsonb;
  v_ordem_ficha integer := 0;
  v_ordem_item integer;
begin
  if not private.pode_acessar((select auth.uid())) then
    raise exception 'acesso negado' using errcode = '42501';
  end if;

  for v_ex in select * from jsonb_array_elements(dados -> 'exercicios') loop
    insert into public.treino_exercicios (nome, grupo, unilateral, soma_peso_corporal)
    values (
      v_ex ->> 'nome',
      v_ex ->> 'grupo',
      coalesce((v_ex ->> 'unilateral')::boolean, false),
      coalesce((v_ex ->> 'somaPesoCorporal')::boolean, false)
    )
    on conflict (user_id, nome) do nothing;
  end loop;

  update public.treino_planos set ativo = false where ativo;

  insert into public.treino_planos (nome, descricao, regras, rodadas, ativo)
  values (
    dados -> 'plano' ->> 'nome',
    dados -> 'plano' ->> 'descricao',
    coalesce(array(select jsonb_array_elements_text(dados -> 'plano' -> 'regras')), '{}'),
    coalesce(dados -> 'plano' -> 'rodadas', '[]'::jsonb),
    true
  )
  returning id into v_plano;

  for v_fi in select * from jsonb_array_elements(dados -> 'fichas') loop
    v_ordem_ficha := v_ordem_ficha + 1;
    insert into public.treino_fichas (plano_id, nome, tipo, minutos, conteudo, ordem)
    values (v_plano, v_fi ->> 'nome', v_fi ->> 'tipo', (v_fi ->> 'minutos')::integer, v_fi ->> 'conteudo', v_ordem_ficha)
    returning id into v_ficha;

    v_ordem_item := 0;
    for v_it in select * from jsonb_array_elements(v_fi -> 'itens') loop
      v_ordem_item := v_ordem_item + 1;
      insert into public.treino_itens (
        ficha_id, exercicio_id, par, ordem, prescricao_texto,
        principal_series, principal_min, principal_max, apoio_series, apoio_min, apoio_max, por_lado,
        descanso_s, referencia_texto, referencia_kg, referencia_reps, referencia_carga_adicional
      )
      values (
        v_ficha,
        (select e.id from public.treino_exercicios e where e.user_id = (select auth.uid()) and e.nome = v_it ->> 'exercicio'),
        coalesce(v_it ->> 'par', ''),
        v_ordem_item,
        v_it ->> 'prescricao',
        (v_it ->> 'principalSeries')::integer,
        (v_it ->> 'principalMin')::integer,
        (v_it ->> 'principalMax')::integer,
        (v_it ->> 'apoioSeries')::integer,
        (v_it ->> 'apoioMin')::integer,
        (v_it ->> 'apoioMax')::integer,
        v_it ->> 'porLado',
        (v_it ->> 'descansoS')::integer,
        v_it ->> 'referencia',
        (v_it ->> 'referenciaKg')::numeric,
        (v_it ->> 'referenciaReps')::integer,
        coalesce((v_it ->> 'referenciaCargaAdicional')::boolean, false)
      );
    end loop;
  end loop;

  if dados ? 'metas' then
    insert into public.corpo_metas (
      peso_inicial_kg, altura_cm, idade, fator_atividade, gasto_repouso_kcal, manutencao_kcal,
      kcal, proteina_g, gordura_g, carboidrato_g, creatina_g, objetivo, ritmo_min_pct, ritmo_max_pct
    )
    values (
      (dados -> 'metas' ->> 'pesoInicialKg')::numeric,
      (dados -> 'metas' ->> 'alturaCm')::numeric,
      (dados -> 'metas' ->> 'idade')::integer,
      (dados -> 'metas' ->> 'fatorAtividade')::numeric,
      (dados -> 'metas' ->> 'gastoRepousoKcal')::integer,
      (dados -> 'metas' ->> 'manutencaoKcal')::integer,
      (dados -> 'metas' ->> 'kcal')::integer,
      (dados -> 'metas' ->> 'proteinaG')::integer,
      (dados -> 'metas' ->> 'gorduraG')::integer,
      (dados -> 'metas' ->> 'carboidratoG')::integer,
      (dados -> 'metas' ->> 'creatinaG')::numeric,
      dados -> 'metas' ->> 'objetivo',
      (dados -> 'metas' ->> 'ritmoMinPct')::numeric,
      (dados -> 'metas' ->> 'ritmoMaxPct')::numeric
    )
    on conflict (user_id) do nothing;
  end if;

  return v_plano;
end
$$;

revoke all on function public.treino_importar_plano(jsonb) from public, anon;
grant execute on function public.treino_importar_plano(jsonb) to authenticated;
