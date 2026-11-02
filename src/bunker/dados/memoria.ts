// Repositório em memória — SOMENTE para `npm run demo` (revisar o design sem Supabase).
// O vite.config.ts recusa build de produção com VITE_DEMO ligado. Os dados de exemplo
// são fictícios, gerados a partir das referências da planilha, e somem ao recarregar.

import { FICHAS } from '../treino/bloco1'
import { pacoteBloco1, type PacotePlano } from '../treino/importacao'
import type {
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

const id = () => crypto.randomUUID()
const espera = () => new Promise((r) => setTimeout(r, 120))

type Banco = {
  exercicios: Exercicio[]
  planos: Plano[]
  fichas: Ficha[]
  itens: Item[]
  sessoes: Sessao[]
  series: Serie[]
  pesos: PesoCorporal[]
  metas: MetasCorpo | null
  categorias: CategoriaDiario[]
  registros: RegistroDiario[]
}

function vazio(): Banco {
  return {
    exercicios: [],
    planos: [],
    fichas: [],
    itens: [],
    sessoes: [],
    series: [],
    pesos: [],
    metas: null,
    categorias: [],
    registros: [],
  }
}

function importar(b: Banco, pacote: PacotePlano) {
  for (const e of pacote.exercicios) {
    if (b.exercicios.some((x) => x.nome === e.nome)) continue
    b.exercicios.push({
      id: id(),
      nome: e.nome,
      grupo: e.grupo,
      unilateral: Boolean(e.unilateral),
      soma_peso_corporal: Boolean(e.somaPesoCorporal),
      arquivado: false,
    })
  }
  b.planos.forEach((p) => (p.ativo = false))
  const plano: Plano = {
    id: id(),
    nome: pacote.plano.nome,
    descricao: pacote.plano.descricao,
    regras: pacote.plano.regras,
    rodadas: pacote.plano.rodadas,
    versao: 1,
    ativo: true,
  }
  b.planos.push(plano)
  pacote.fichas.forEach((f, i) => {
    const ficha: Ficha = { id: id(), plano_id: plano.id, nome: f.nome, tipo: f.tipo, minutos: f.minutos, conteudo: f.conteudo, ordem: i + 1 }
    b.fichas.push(ficha)
    f.itens.forEach((it, j) =>
      b.itens.push({
        id: id(),
        ficha_id: ficha.id,
        exercicio_id: b.exercicios.find((e) => e.nome === it.exercicio)!.id,
        par: it.par,
        ordem: j + 1,
        prescricao_texto: it.prescricao,
        principal_series: it.principalSeries,
        principal_min: it.principalMin,
        principal_max: it.principalMax,
        apoio_series: it.apoioSeries,
        apoio_min: it.apoioMin,
        apoio_max: it.apoioMax,
        por_lado: it.porLado,
        descanso_s: it.descansoS,
        referencia_texto: it.referencia,
        referencia_kg: it.referenciaKg,
        referencia_reps: it.referenciaReps,
        referencia_carga_adicional: it.referenciaCargaAdicional,
      }),
    )
  })
  const m = pacote.metas
  b.metas ??= {
    peso_inicial_kg: m.pesoInicialKg,
    altura_cm: m.alturaCm,
    idade: m.idade,
    fator_atividade: m.fatorAtividade,
    gasto_repouso_kcal: m.gastoRepousoKcal,
    manutencao_kcal: m.manutencaoKcal,
    kcal: m.kcal,
    proteina_g: m.proteinaG,
    gordura_g: m.gorduraG,
    carboidrato_g: m.carboidratoG,
    creatina_g: m.creatinaG,
    objetivo: m.objetivo,
    ritmo_min_pct: m.ritmoMinPct,
    ritmo_max_pct: m.ritmoMaxPct,
  }
}

/** Seis treinos fictícios (rodada 1 e metade da 2) para o design ter algo a mostrar. */
function semearHistoricoFicticio(b: Banco) {
  importar(b, pacoteBloco1())
  const fichas = [...b.fichas].sort((a, c) => a.ordem - c.ordem)
  const hoje = new Date()
  const dias = [16, 14, 11, 9, 6, 4]
  dias.forEach((diasAtras, k) => {
    const ficha = fichas[k % 4]
    const rodada = k < 4 ? 1 : 2
    const inicio = new Date(hoje)
    inicio.setDate(hoje.getDate() - diasAtras)
    inicio.setHours(18, 30, 0, 0)
    const sessao: Sessao = {
      id: id(),
      plano_id: ficha.plano_id,
      ficha_id: ficha.id,
      ficha_nome: ficha.nome,
      rodada,
      iniciada_em: inicio.toISOString(),
      concluida_em: new Date(inicio.getTime() + 52 * 60_000).toISOString(),
      observacoes: null,
    }
    b.sessoes.push(sessao)
    let minuto = 0
    for (const item of b.itens.filter((i) => i.ficha_id === ficha.id)) {
      const base = item.referencia_kg ?? 20
      const total = (item.principal_series ?? 0) + item.apoio_series
      for (let s = 0; s < total; s++) {
        const principal = s < (item.principal_series ?? 0)
        const kg = principal ? base + rodada * 2.5 : Math.round((base * 0.9 + rodada * 2.5) / 2.5) * 2.5
        const reps = principal ? (item.principal_max ?? 6) - (rodada === 1 ? 1 : 0) : item.apoio_max - s
        minuto += 2
        b.series.push({
          id: id(),
          sessao_id: sessao.id,
          exercicio_id: item.exercicio_id,
          item_id: item.id,
          numero: s + 1,
          tipo: item.principal_series ? (principal ? 'principal' : 'apoio') : 'normal',
          kg,
          reps: Math.max(reps, item.apoio_min),
          rir: rodada === 1 ? 3 : 2,
          rpe: null,
          descanso_s: item.descanso_s,
          lado: null,
          observacao: null,
          feita_em: new Date(inicio.getTime() + minuto * 60_000).toISOString(),
        })
      }
    }
  })
  const pesos = [69, 69.2, 69.1, 69.5, 69.6]
  pesos.forEach((kg, i) => {
    const d = new Date(hoje)
    d.setDate(hoje.getDate() - (pesos.length - 1 - i) * 7)
    b.pesos.push({ id: id(), medido_em: d.toISOString().slice(0, 10), kg, observacao: null })
  })
  const r = (dias: number, titulo: string | null, texto: string, categoria: string, humor: number, etiquetas: string[]) => {
    const d = new Date(hoje)
    d.setDate(hoje.getDate() - dias)
    d.setHours(22, 10)
    b.registros.push({ id: id(), escrito_em: d.toISOString(), titulo, texto, categoria, humor, etiquetas })
  }
  r(0, 'Exemplo de registro', 'Texto fictício do modo demonstração. Nada aqui é real nem é salvo.', 'Reflexão', 4, ['demo'])
  r(2, null, 'Outro registro fictício, curto, como um pensamento rápido.', 'Ideia', 3, [])
  r(5, 'Aprendizado de exemplo', 'Registros longos também cabem aqui, com quantos parágrafos forem necessários.\n\nSegundo parágrafo.', 'Aprendizado', 5, ['estudo'])
}

export function repositorioMemoria(): Repositorio {
  const b = vazio()
  if (FICHAS.length) semearHistoricoFicticio(b)

  const ctx = (s: Serie): SerieComContexto => {
    const sessao = b.sessoes.find((x) => x.id === s.sessao_id)
    return { ...s, rodada: sessao?.rodada ?? null, ficha_nome: sessao?.ficha_nome ?? null, plano_id: sessao?.plano_id ?? null }
  }

  return {
    async academia() {
      await espera()
      const plano = b.planos.find((p) => p.ativo) ?? null
      const fichas = plano ? b.fichas.filter((f) => f.plano_id === plano.id).sort((a, c) => a.ordem - c.ordem) : []
      const ids = new Set(fichas.map((f) => f.id))
      return {
        plano,
        fichas,
        itens: b.itens.filter((i) => ids.has(i.ficha_id)).sort((a, c) => a.ordem - c.ordem),
        exercicios: [...b.exercicios].sort((a, c) => a.nome.localeCompare(c.nome)),
      }
    },
    async importarPlano(p) {
      await espera()
      importar(b, p)
    },
    async ultimaSessaoDoPlano(planoId) {
      return (
        b.sessoes
          .filter((s) => s.plano_id === planoId && s.concluida_em)
          .sort((a, c) => c.iniciada_em.localeCompare(a.iniciada_em))[0] ?? null
      )
    },
    async sessaoAberta() {
      const desde = Date.now() - 12 * 3600_000
      return b.sessoes.find((s) => !s.concluida_em && new Date(s.iniciada_em).getTime() >= desde) ?? null
    },
    async sessao(sid) {
      await espera()
      return b.sessoes.find((s) => s.id === sid) ?? null
    },
    async sessoesRecentes(limite) {
      return [...b.sessoes]
        .sort((a, c) => c.iniciada_em.localeCompare(a.iniciada_em))
        .slice(0, limite)
        .map((s) => {
          const ss = b.series.filter((x) => x.sessao_id === s.id)
          return { ...s, series: ss.length, volume: ss.reduce((t, x) => t + x.kg * x.reps, 0) }
        })
    },
    async abrirSessao(s) {
      const nova: Sessao = { id: id(), iniciada_em: new Date().toISOString(), concluida_em: null, observacoes: null, ...s }
      b.sessoes.push(nova)
      return nova
    },
    async concluirSessao(sid, observacoes, concluidaEm) {
      const s = b.sessoes.find((x) => x.id === sid)
      if (s) Object.assign(s, { concluida_em: concluidaEm, observacoes })
    },
    async apagarSessao(sid) {
      b.sessoes = b.sessoes.filter((x) => x.id !== sid)
      b.series = b.series.filter((x) => x.sessao_id !== sid)
    },
    async seriesDaSessao(sid) {
      return b.series.filter((s) => s.sessao_id === sid).sort((a, c) => a.feita_em.localeCompare(c.feita_em))
    },
    async salvarSerie(s) {
      await espera()
      const nova: Serie = { id: id(), feita_em: new Date().toISOString(), ...s }
      b.series.push(nova)
      return nova
    },
    async atualizarSerie(sid, campos) {
      const s = b.series.find((x) => x.id === sid)!
      Object.assign(s, campos)
      return s
    },
    async apagarSerie(sid) {
      b.series = b.series.filter((x) => x.id !== sid)
    },
    async ultimasSeries(exIds, exceto) {
      const out: Record<string, Serie[]> = {}
      for (const eid of exIds) {
        const doEx = b.series
          .filter((s) => s.exercicio_id === eid && s.sessao_id !== exceto)
          .sort((a, c) => c.feita_em.localeCompare(a.feita_em))
        if (!doEx.length) continue
        out[eid] = doEx.filter((s) => s.sessao_id === doEx[0].sessao_id).sort((a, c) => a.numero - c.numero)
      }
      return out
    },
    async seriesDoExercicio(eid) {
      return b.series
        .filter((s) => s.exercicio_id === eid)
        .sort((a, c) => a.feita_em.localeCompare(c.feita_em))
        .map(ctx)
    },
    async todasAsSeries(desde, ate) {
      return b.series
        .filter((s) => (!desde || s.feita_em >= desde) && (!ate || s.feita_em <= ate))
        .sort((a, c) => a.feita_em.localeCompare(c.feita_em))
        .map(ctx)
    },
    async metas() {
      return b.metas
    },
    async salvarMetas(m) {
      b.metas = { ...(b.metas as MetasCorpo), ...m }
    },
    async pesos() {
      return [...b.pesos].sort((a, c) => a.medido_em.localeCompare(c.medido_em))
    },
    async salvarPeso(medidoEm, kg) {
      const p = b.pesos.find((x) => x.medido_em === medidoEm)
      if (p) p.kg = kg
      else b.pesos.push({ id: id(), medido_em: medidoEm, kg, observacao: null })
    },
    async apagarPeso(pid) {
      b.pesos = b.pesos.filter((x) => x.id !== pid)
    },
    async categorias() {
      return b.categorias
    },
    async criarCategoria(nome, tom) {
      const c = { id: id(), nome, tom, ordem: b.categorias.length }
      b.categorias.push(c)
      return c
    },
    async registros({ busca, categoria, limite = 200 }) {
      const termo = busca?.trim().toLowerCase()
      return b.registros
        .filter((r) => !categoria || r.categoria === categoria)
        .filter((r) => !termo || `${r.titulo ?? ''} ${r.texto}`.toLowerCase().includes(termo))
        .sort((a, c) => c.escrito_em.localeCompare(a.escrito_em))
        .slice(0, limite)
    },
    async salvarRegistro(r, rid) {
      await espera()
      if (rid) {
        const atual = b.registros.find((x) => x.id === rid)!
        Object.assign(atual, r)
        return atual
      }
      const novo: RegistroDiario = { id: id(), escrito_em: new Date().toISOString(), ...r }
      b.registros.push(novo)
      return novo
    },
    async apagarRegistro(rid) {
      b.registros = b.registros.filter((x) => x.id !== rid)
    },
  }
}
