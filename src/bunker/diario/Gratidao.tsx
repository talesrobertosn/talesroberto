import { useMemo, useState } from 'react'
import { repo } from '../dados/repo'
import type { RegistroDiario } from '../dados/tipos'
import { Carregando, Falha, useAviso, useDados } from '../ui/componentes'
import { dataLonga } from '../ui/formato'
import { BotaoDitado, juntarDitado } from '../ui/Ditado'

// Diário de gratidão: três coisas por dia. Fica no mesmo diário (categoria "Gratidão"),
// então aparece também na busca e nas lembranças de um mês atrás.

const CATEGORIA = 'Gratidão'

const diaLocal = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Dias seguidos com gratidão registrada, contando hoje (ou ontem, se hoje ainda não escreveu). */
function sequencia(registros: RegistroDiario[]) {
  const dias = new Set(registros.map((r) => diaLocal(r.escrito_em)))
  const d = new Date()
  if (!dias.has(diaLocal(d.toISOString()))) d.setDate(d.getDate() - 1)
  let n = 0
  while (dias.has(diaLocal(d.toISOString()))) {
    n++
    d.setDate(d.getDate() - 1)
  }
  return n
}

export function Gratidao() {
  const { dados, erro, carregando, recarregar } = useDados(() => repo.registros({ categoria: CATEGORIA, limite: 1000 }))
  const [itens, setItens] = useState(['', '', ''])
  const [salvando, setSalvando] = useState(false)
  const avisar = useAviso()

  const hoje = diaLocal(new Date().toISOString())
  const deHoje = useMemo(() => (dados ?? []).filter((r) => diaLocal(r.escrito_em) === hoje), [dados, hoje])
  const seq = useMemo(() => sequencia(dados ?? []), [dados])

  const salvar = async () => {
    const linhas = itens.map((t) => t.trim()).filter(Boolean)
    if (linhas.length === 0) return
    setSalvando(true)
    try {
      await repo.salvarRegistro({
        titulo: null,
        texto: linhas.map((l, i) => `${i + 1}. ${l}`).join('\n'),
        humor: null,
        categoria: CATEGORIA,
        etiquetas: ['gratidao'],
      })
      setItens(['', '', ''])
      avisar('Gratidão guardada')
      recarregar()
    } catch (e) {
      avisar((e as Error).message, 'erro')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="pilha-4">
      <section className="painel painel-corpo pilha gratidao">
        <div className="linha">
          <h2 className="secao-titulo espaco">Hoje sou grato por…</h2>
          {seq > 0 && <span className="etiqueta etiqueta-latao">{seq} {seq === 1 ? 'dia' : 'dias'} seguidos</span>}
        </div>
        {itens.map((t, i) => (
          <label key={i} className="gratidao-item">
            <span className="gratidao-numero">{i + 1}</span>
            <input
              className="entrada"
              placeholder={['Uma pessoa', 'Um momento de hoje', 'Algo simples'][i]}
              value={t}
              onChange={(e) => setItens((l) => l.map((x, j) => (j === i ? e.target.value : x)))}
            />
          </label>
        ))}
        <div className="linha" style={{ flexWrap: 'wrap' }}>
          <BotaoDitado
            rotulo="Falar"
            aoTexto={(trecho) =>
              setItens((l) => {
                // Preenche a primeira linha vazia (ou continua a última).
                const k = l.findIndex((x) => !x.trim())
                const alvo = k === -1 ? l.length - 1 : k
                return l.map((x, j) => (j === alvo ? juntarDitado(x, trecho) : x))
              })
            }
          />
          <span className="espaco" />
          <button className="botao botao-primario" disabled={salvando || itens.every((t) => !t.trim())} onClick={() => void salvar()}>
            {salvando ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
        {deHoje.length > 0 && <p className="discreto">Você já escreveu {deHoje.length === 1 ? 'uma vez' : `${deHoje.length} vezes`} hoje. Pode escrever de novo.</p>}
      </section>

      {erro != null && <Falha erro={erro} tentar={recarregar} />}
      {carregando && !dados && <Carregando />}

      {dados?.map((r) => (
        <article key={r.id} className="registro gratidao-registro">
          <span className="registro-meta">
            <span>{dataLonga(r.escrito_em)}</span>
          </span>
          <span className="registro-texto" style={{ WebkitLineClamp: 'unset' }}>
            {r.texto}
          </span>
        </article>
      ))}
    </div>
  )
}
