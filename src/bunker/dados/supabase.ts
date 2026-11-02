import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type {
  Academia,
  CategoriaDiario,
  Exercicio,
  Ficha,
  Item,
  MetasCorpo,
  PesoCorporal,
  Plano,
  RegistroDiario,
  Repositorio,
  Serie,
  SerieComContexto,
  Sessao,
} from './tipos'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const chave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const supabaseConfigurado = Boolean(url && chave)

let cliente: SupabaseClient | null = null

export function supabase(): SupabaseClient {
  if (!url || !chave) throw new Error('Supabase não configurado.')
  // Chaves secretas são recusadas já no build (vite.config.ts).
  cliente ??= createClient(url, chave, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: 'bunker-sessao',
    },
  })
  return cliente
}

/** Lança o erro do Supabase com uma mensagem legível; devolve os dados quando deu certo. */
function ok<T>(r: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (r.error) {
    const e = new Error(r.error.message) as Error & { code?: string }
    e.code = r.error.code
    throw e
  }
  return r.data as T
}

const n = (v: unknown) => (v == null ? null : Number(v))

function serie(r: Record<string, unknown>): Serie {
  return {
    ...(r as unknown as Serie),
    kg: Number(r.kg),
    reps: Number(r.reps),
    rir: n(r.rir),
    rpe: n(r.rpe),
  }
}

function serieComContexto(r: Record<string, unknown>): SerieComContexto {
  const s = r.treino_sessoes as { rodada: number | null; ficha_nome: string | null; plano_id: string | null } | null
  const { treino_sessoes: _ignorado, ...resto } = r
  return { ...serie(resto), rodada: s?.rodada ?? null, ficha_nome: s?.ficha_nome ?? null, plano_id: s?.plano_id ?? null }
}

export function repositorioSupabase(): Repositorio {
  const db = () => supabase()

  return {
    async academia(): Promise<Academia> {
      const plano = ok(await db().from('treino_planos').select('*').eq('ativo', true).maybeSingle()) as Plano | null
      const exercicios = ok(await db().from('treino_exercicios').select('*').order('nome')) as Exercicio[]
      if (!plano) return { plano: null, fichas: [], itens: [], exercicios }
      const fichas = ok(await db().from('treino_fichas').select('*').eq('plano_id', plano.id).order('ordem')) as Ficha[]
      const itens = ok(
        await db()
          .from('treino_itens')
          .select('*')
          .in(
            'ficha_id',
            fichas.map((f) => f.id),
          )
          .order('ordem'),
      ) as Item[]
      return {
        plano,
        fichas,
        itens: itens.map((i) => ({ ...i, referencia_kg: n(i.referencia_kg) })),
        exercicios,
      }
    },

    async importarPlano(pacote) {
      ok(await db().rpc('treino_importar_plano', { dados: pacote }))
    },

    async ultimaSessaoDoPlano(planoId) {
      return ok(
        await db()
          .from('treino_sessoes')
          .select('*')
          .eq('plano_id', planoId)
          .not('concluida_em', 'is', null)
          .order('iniciada_em', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ) as Sessao | null
    },

    async sessaoAberta() {
      // Sessão iniciada nas últimas 12 h e não concluída: o treino em andamento.
      const desde = new Date(Date.now() - 12 * 3600_000).toISOString()
      return ok(
        await db()
          .from('treino_sessoes')
          .select('*')
          .is('concluida_em', null)
          .gte('iniciada_em', desde)
          .order('iniciada_em', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ) as Sessao | null
    },

    async sessao(id) {
      return ok(await db().from('treino_sessoes').select('*').eq('id', id).maybeSingle()) as Sessao | null
    },

    async sessoesRecentes(limite) {
      const linhas = ok(
        await db()
          .from('treino_sessoes')
          .select('*, treino_series(kg, reps)')
          .order('iniciada_em', { ascending: false })
          .limit(limite),
      ) as (Sessao & { treino_series: { kg: number; reps: number }[] })[]
      return linhas.map(({ treino_series, ...s }) => ({
        ...s,
        series: treino_series.length,
        volume: treino_series.reduce((t, x) => t + Number(x.kg) * Number(x.reps), 0),
      }))
    },

    async abrirSessao(s) {
      return ok(await db().from('treino_sessoes').insert(s).select().single()) as Sessao
    },

    async concluirSessao(id, observacoes, concluidaEm) {
      ok(await db().from('treino_sessoes').update({ concluida_em: concluidaEm, observacoes }).eq('id', id))
    },

    async apagarSessao(id) {
      ok(await db().from('treino_sessoes').delete().eq('id', id))
    },

    async seriesDaSessao(sessaoId) {
      const r = ok(await db().from('treino_series').select('*').eq('sessao_id', sessaoId).order('feita_em'))
      return (r as Record<string, unknown>[]).map(serie)
    },

    async salvarSerie(s) {
      return serie(ok(await db().from('treino_series').insert(s).select().single()) as Record<string, unknown>)
    },

    async atualizarSerie(id, campos) {
      return serie(
        ok(await db().from('treino_series').update(campos).eq('id', id).select().single()) as Record<string, unknown>,
      )
    },

    async apagarSerie(id) {
      ok(await db().from('treino_series').delete().eq('id', id))
    },

    async ultimasSeries(exercicioIds, excetoSessao) {
      if (exercicioIds.length === 0) return {}
      // As 400 séries mais recentes desses exercícios bastam para achar a última sessão de cada um.
      let q = db()
        .from('treino_series')
        .select('*')
        .in('exercicio_id', exercicioIds)
        .order('feita_em', { ascending: false })
        .limit(400)
      if (excetoSessao) q = q.neq('sessao_id', excetoSessao)
      const linhas = (ok(await q) as Record<string, unknown>[]).map(serie)
      const resultado: Record<string, Serie[]> = {}
      for (const id of exercicioIds) {
        const doEx = linhas.filter((s) => s.exercicio_id === id)
        if (doEx.length === 0) continue
        const sessao = doEx[0].sessao_id
        resultado[id] = doEx.filter((s) => s.sessao_id === sessao).sort((a, b) => a.numero - b.numero)
      }
      return resultado
    },

    async seriesDoExercicio(exercicioId) {
      const r = ok(
        await db()
          .from('treino_series')
          .select('*, treino_sessoes(rodada, ficha_nome, plano_id)')
          .eq('exercicio_id', exercicioId)
          .order('feita_em'),
      )
      return (r as Record<string, unknown>[]).map(serieComContexto)
    },

    async todasAsSeries(desde, ate) {
      // Paginado: o PostgREST devolve no máximo 1000 linhas por requisição.
      const todas: SerieComContexto[] = []
      for (let de = 0; ; de += 1000) {
        let q = db()
          .from('treino_series')
          .select('*, treino_sessoes(rodada, ficha_nome, plano_id)')
          .order('feita_em')
          .range(de, de + 999)
        if (desde) q = q.gte('feita_em', desde)
        if (ate) q = q.lte('feita_em', ate)
        const lote = (ok(await q) as Record<string, unknown>[]).map(serieComContexto)
        todas.push(...lote)
        if (lote.length < 1000) return todas
      }
    },

    async metas() {
      const m = ok(await db().from('corpo_metas').select('*').maybeSingle()) as Record<string, unknown> | null
      if (!m) return null
      const out: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(m)) out[k] = typeof v === 'string' && k !== 'objetivo' ? Number(v) : v
      return out as MetasCorpo
    },

    async salvarMetas(m) {
      ok(await db().from('corpo_metas').upsert(m, { onConflict: 'user_id' }))
    },

    async pesos() {
      const r = ok(await db().from('corpo_pesos').select('*').order('medido_em')) as PesoCorporal[]
      return r.map((p) => ({ ...p, kg: Number(p.kg) }))
    },

    async salvarPeso(medidoEm, kg) {
      ok(await db().from('corpo_pesos').upsert({ medido_em: medidoEm, kg }, { onConflict: 'user_id,medido_em' }))
    },

    async apagarPeso(id) {
      ok(await db().from('corpo_pesos').delete().eq('id', id))
    },

    async categorias() {
      return ok(await db().from('diario_categorias').select('*').order('ordem')) as CategoriaDiario[]
    },

    async criarCategoria(nome, tom) {
      return ok(await db().from('diario_categorias').insert({ nome, tom }).select().single()) as CategoriaDiario
    },

    async registros({ busca, categoria, limite = 200 }) {
      let q = db()
        .from('diario_registros')
        .select('id, escrito_em, titulo, texto, humor, categoria, etiquetas')
        .order('escrito_em', { ascending: false })
        .limit(limite)
      if (busca?.trim()) q = q.textSearch('busca', busca.trim(), { config: 'portuguese', type: 'websearch' })
      if (categoria) q = q.eq('categoria', categoria)
      return ok(await q) as RegistroDiario[]
    },

    async salvarRegistro(r, id) {
      const q = id
        ? db().from('diario_registros').update(r).eq('id', id)
        : db().from('diario_registros').insert(r)
      return ok(await q.select('id, escrito_em, titulo, texto, humor, categoria, etiquetas').single()) as RegistroDiario
    },

    async apagarRegistro(id) {
      ok(await db().from('diario_registros').delete().eq('id', id))
    },
  }
}
