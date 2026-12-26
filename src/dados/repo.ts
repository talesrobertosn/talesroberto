import { pacoteBloco1 } from '../treino/importacao'
import { bancoComPlano } from './semente'
import type { Academia, Banco, Serie, SerieComContexto, Sessao } from './tipos'

// Sem login e sem servidor: tudo fica no IndexedDB deste navegador. O banco é um documento só,
// lido e gravado dentro da mesma transação, então duas abas abertas não se atropelam.

const LOJA = 'dados'
const CHAVE = 'banco'

let conexao: Promise<IDBDatabase> | null = null

function abrir(): Promise<IDBDatabase> {
  conexao ??= new Promise<IDBDatabase>((ok, falha) => {
    const p = indexedDB.open('treino', 1)
    p.onupgradeneeded = () => p.result.createObjectStore(LOJA)
    p.onsuccess = () => {
      // O navegador pode fechar a conexão (iPhone em segundo plano): a próxima operação reabre.
      p.result.onclose = () => (conexao = null)
      ok(p.result)
    }
    p.onerror = () => falha(new Error('Este navegador não deixou guardar os treinos. Saia da navegação privada e tente de novo.'))
  }).catch((e) => {
    conexao = null
    throw e
  })
  return conexao
}

async function transacao(): Promise<IDBTransaction> {
  try {
    return (await abrir()).transaction(LOJA, 'readwrite')
  } catch (e) {
    if (!(e instanceof DOMException)) throw e
    conexao = null
    return (await abrir()).transaction(LOJA, 'readwrite')
  }
}

/** Só devolve depois de gravado de verdade; se `fn` falhar, nada é gravado. */
async function operar<T>(gravar: boolean, fn: (b: Banco) => T): Promise<T> {
  const t = await transacao()
  return new Promise<T>((ok, falha) => {
    let resultado: T
    let erro: unknown = null
    const loja = t.objectStore(LOJA)
    const leitura = loja.get(CHAVE)
    leitura.onsuccess = () => {
      try {
        const salvo = leitura.result as Banco | undefined
        const b = salvo ?? bancoComPlano(pacoteBloco1())
        resultado = fn(b)
        if (gravar || !salvo) loja.put(b, CHAVE)
      } catch (e) {
        erro = e
        t.abort()
      }
    }
    t.oncomplete = () => ok(resultado)
    t.onabort = t.onerror = () => falha(erro ?? t.error ?? new Error('Não foi possível salvar neste aparelho.'))
  })
}

const ler = <T,>(fn: (b: Banco) => T) => operar(false, fn)
const mudar = <T,>(fn: (b: Banco) => T) => operar(true, fn)
const id = () => crypto.randomUUID()

const comContexto = (b: Banco, lista: Serie[]): SerieComContexto[] => {
  const sessoes = new Map(b.sessoes.map((s) => [s.id, s]))
  return [...lista]
    .sort((a, c) => a.feita_em.localeCompare(c.feita_em))
    .map((s) => {
      const x = sessoes.get(s.sessao_id)
      return { ...s, rodada: x?.rodada ?? null, ficha_nome: x?.ficha_nome ?? null, plano_id: x?.plano_id ?? null }
    })
}

export const repo = {
  academia: () =>
    ler((b): Academia => {
      const plano = b.planos.find((p) => p.ativo) ?? null
      const fichas = b.fichas.filter((f) => f.plano_id === plano?.id).sort((a, c) => a.ordem - c.ordem)
      const ids = new Set(fichas.map((f) => f.id))
      return {
        plano,
        fichas,
        itens: b.itens.filter((i) => ids.has(i.ficha_id)).sort((a, c) => a.ordem - c.ordem),
        exercicios: [...b.exercicios].sort((a, c) => a.nome.localeCompare(c.nome)),
      }
    }),

  ultimaSessaoDoPlano: (planoId: string) =>
    ler(
      (b): Sessao | null =>
        b.sessoes
          .filter((s) => s.plano_id === planoId && s.concluida_em)
          .sort((a, c) => c.iniciada_em.localeCompare(a.iniciada_em))[0] ?? null,
    ),

  sessaoAberta: () =>
    ler((b): Sessao | null => {
      const desde = Date.now() - 12 * 3600_000
      return b.sessoes.find((s) => !s.concluida_em && new Date(s.iniciada_em).getTime() >= desde) ?? null
    }),

  sessao: (sid: string) => ler((b): Sessao | null => b.sessoes.find((s) => s.id === sid) ?? null),

  sessoesRecentes: (limite: number) =>
    ler((b) => {
      const total = new Map<string, { series: number; volume: number }>()
      for (const s of b.series) {
        const t = total.get(s.sessao_id) ?? { series: 0, volume: 0 }
        total.set(s.sessao_id, { series: t.series + 1, volume: t.volume + s.kg * s.reps })
      }
      return [...b.sessoes]
        .sort((a, c) => c.iniciada_em.localeCompare(a.iniciada_em))
        .slice(0, limite)
        .map((s) => ({ ...s, ...(total.get(s.id) ?? { series: 0, volume: 0 }) }))
    }),

  abrirSessao: (s: Pick<Sessao, 'plano_id' | 'ficha_id' | 'ficha_nome' | 'rodada'>) =>
    mudar((b) => {
      const nova: Sessao = { ...s, id: id(), iniciada_em: new Date().toISOString(), concluida_em: null, observacoes: null }
      b.sessoes.push(nova)
      return nova
    }),

  concluirSessao: (sid: string, observacoes: string | null, concluidaEm: string) =>
    mudar((b) => {
      const s = b.sessoes.find((x) => x.id === sid)
      if (!s) throw new Error('Treino não encontrado.')
      Object.assign(s, { concluida_em: concluidaEm, observacoes })
    }),

  apagarSessao: (sid: string) =>
    mudar((b) => {
      b.sessoes = b.sessoes.filter((x) => x.id !== sid)
      b.series = b.series.filter((x) => x.sessao_id !== sid)
    }),

  seriesDaSessao: (sid: string) =>
    ler((b) => b.series.filter((s) => s.sessao_id === sid).sort((a, c) => a.feita_em.localeCompare(c.feita_em))),

  salvarSerie: (s: Omit<Serie, 'id' | 'feita_em'>) =>
    mudar((b) => {
      if (!b.sessoes.some((x) => x.id === s.sessao_id)) throw new Error('Este treino foi apagado.')
      const nova: Serie = { ...s, id: id(), feita_em: new Date().toISOString() }
      b.series.push(nova)
      return nova
    }),

  atualizarSerie: (sid: string, campos: Partial<Pick<Serie, 'kg' | 'reps'>>) =>
    mudar((b) => {
      const s = b.series.find((x) => x.id === sid)
      if (!s) throw new Error('Série não encontrada.')
      return Object.assign(s, campos)
    }),

  apagarSerie: (sid: string) =>
    mudar((b) => {
      b.series = b.series.filter((x) => x.id !== sid)
    }),

  /** Séries do treino anterior mais recente que contém cada exercício. */
  ultimasSeries: (exercicioIds: string[], excetoSessao?: string) =>
    ler((b) => {
      const out: Record<string, Serie[]> = {}
      for (const eid of exercicioIds) {
        const doEx = b.series
          .filter((s) => s.exercicio_id === eid && s.sessao_id !== excetoSessao)
          .sort((a, c) => c.feita_em.localeCompare(a.feita_em))
        if (doEx.length) out[eid] = doEx.filter((s) => s.sessao_id === doEx[0].sessao_id).sort((a, c) => a.numero - c.numero)
      }
      return out
    }),

  seriesDoExercicio: (eid: string) => ler((b) => comContexto(b, b.series.filter((s) => s.exercicio_id === eid))),
  todasAsSeries: () => ler((b) => comContexto(b, b.series)),

  // Backup
  tudo: () => ler((b) => b),
  aplicar: <T,>(fn: (b: Banco) => T) => mudar(fn),
  recomecar: () => mudar((b) => void Object.assign(b, bancoComPlano(pacoteBloco1()))),
}
