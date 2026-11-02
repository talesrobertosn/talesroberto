import { useState } from 'react'
import { repo } from '../dados/repo'
import type { MetasCorpo, PesoCorporal } from '../dados/tipos'
import { Carregando, Falha, Folha, Passo, useAviso, useDados, Vazio } from '../ui/componentes'
import { GraficoLinha } from '../ui/grafico'
import { IconeCorpo, IconeLixo } from '../ui/icones'
import { dataCurta, hojeLocal, inteiro, kg as fmtKg, quando } from '../ui/formato'

async function carregar() {
  const [pesos, metas] = await Promise.all([repo.pesos(), repo.metas()])
  return { pesos, metas }
}

/** Ritmo semanal (%/semana) entre a média das últimas 2 semanas e a das 2 anteriores — como na planilha. */
function ritmoSemanal(pesos: PesoCorporal[]) {
  if (pesos.length < 2) return null
  const t = (p: PesoCorporal) => new Date(p.medido_em + 'T12:00:00').getTime()
  const fim = t(pesos.at(-1)!)
  const media = (de: number, ate: number) => {
    const xs = pesos.filter((p) => t(p) > fim - ate * 86_400_000 && t(p) <= fim - de * 86_400_000)
    return xs.length ? xs.reduce((s, p) => s + p.kg, 0) / xs.length : null
  }
  const recente = media(0, 14)
  const anterior = media(14, 28)
  if (recente != null && anterior != null) return ((recente - anterior) / anterior / 2) * 100
  // Menos de 4 semanas: ritmo médio desde a primeira medida.
  const semanas = (fim - t(pesos[0])) / (7 * 86_400_000)
  if (semanas < 1) return null
  return ((pesos.at(-1)!.kg - pesos[0].kg) / pesos[0].kg / semanas) * 100
}

export function Corpo() {
  const { dados, erro, carregando, recarregar } = useDados(carregar)
  const [data, setData] = useState(hojeLocal())
  const [peso, setPeso] = useState<number | ''>('')
  const [salvando, setSalvando] = useState(false)
  const [editandoMetas, setEditandoMetas] = useState(false)
  const avisar = useAviso()

  if (erro) return <div className="pagina"><Falha erro={erro} tentar={recarregar} /></div>
  if ((carregando && !dados) || !dados) return <div className="pagina"><Carregando /></div>
  const { pesos, metas } = dados
  const ultimo = pesos.at(-1)
  const valorPeso = peso === '' ? (ultimo?.kg ?? metas?.peso_inicial_kg ?? '') : peso
  const ritmo = ritmoSemanal(pesos)
  const inicial = pesos[0]?.kg ?? metas?.peso_inicial_kg ?? null
  const alvoMin = metas?.ritmo_min_pct ?? null
  const alvoMax = metas?.ritmo_max_pct ?? null

  const faixa =
    inicial && alvoMin != null && alvoMax != null && pesos.length > 1
      ? pesos.map((p) => {
          const semanas = (new Date(p.medido_em).getTime() - new Date(pesos[0].medido_em).getTime()) / (7 * 86_400_000)
          return { min: inicial * (1 + (alvoMin / 100) * semanas), max: inicial * (1 + (alvoMax / 100) * semanas) }
        })
      : undefined

  const salvar = async () => {
    if (valorPeso === '' || !data) return
    setSalvando(true)
    try {
      await repo.salvarPeso(data, valorPeso)
      avisar('Peso registrado')
      setPeso('')
      recarregar()
    } catch (e) {
      avisar((e as Error).message, 'erro')
    } finally {
      setSalvando(false)
    }
  }

  const leitura =
    ritmo == null || alvoMin == null || alvoMax == null
      ? null
      : ritmo < alvoMin
        ? { texto: 'abaixo do alvo — considere subir ~150 kcal', classe: 'negativo' }
        : ritmo > alvoMax
          ? { texto: 'acima do alvo — considere reduzir ~150 kcal', classe: 'negativo' }
          : { texto: 'dentro do alvo', classe: 'positivo' }

  return (
    <div className="pagina">
      <header className="cabecalho">
        <p className="sobrescrito">Corpo</p>
        <h1 className="titulo">
          {ultimo ? (
            <>
              {fmtKg(ultimo.kg)} <em>kg</em>
            </>
          ) : (
            'Peso e metas'
          )}
        </h1>
        {metas?.objetivo && <p className="subtitulo">{metas.objetivo}</p>}
      </header>

      <section className="painel painel-corpo pilha-4">
        <h2 className="secao-titulo">Registrar peso</h2>
        <div className="grade-campos">
          <label className="campo">
            <span className="campo-rotulo">Data</span>
            <input className="entrada" type="date" value={data} max={hojeLocal()} onChange={(e) => setData(e.target.value)} />
          </label>
          <div className="campo">
            <span className="campo-rotulo">Peso (kg)</span>
            <Passo valor={valorPeso} aoMudar={setPeso} passo={0.1} rotulo="peso em kg" decimais />
          </div>
        </div>
        <button className="botao botao-primario" onClick={salvar} disabled={salvando || valorPeso === ''}>
          {salvando ? 'Salvando…' : 'Salvar'}
        </button>
        <p className="discreto">Uma medida por dia: salvar de novo na mesma data substitui o valor.</p>
      </section>

      {pesos.length === 0 ? (
        <div className="painel">
          <Vazio icone={<IconeCorpo />} titulo="Nenhuma medida ainda">
            <p>Pese-se em jejum, no mesmo horário, uma vez por semana. A leitura usa a média de 2 semanas.</p>
          </Vazio>
        </div>
      ) : (
        <>
          <div className="numeros">
            <div className="numero">
              <span className="numero-rotulo">Atual</span>
              <span className="numero-valor">
                {fmtKg(ultimo!.kg)}
                <small>kg</small>
              </span>
              <span className="numero-nota">{quando(ultimo!.medido_em + 'T12:00:00')}</span>
            </div>
            <div className="numero">
              <span className="numero-rotulo">Variação total</span>
              <span className="numero-valor">
                {inicial != null ? `${ultimo!.kg - inicial >= 0 ? '+' : ''}${fmtKg(Math.round((ultimo!.kg - inicial) * 10) / 10)}` : '—'}
                <small>kg</small>
              </span>
              <span className="numero-nota">desde {inicial != null ? `${fmtKg(inicial)} kg` : '—'}</span>
            </div>
            <div className="numero">
              <span className="numero-rotulo">Ritmo / semana</span>
              <span className={`numero-valor ${leitura?.classe ?? ''}`}>
                {ritmo == null ? '—' : `${ritmo >= 0 ? '+' : ''}${ritmo.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`}
              </span>
              <span className="numero-nota">{leitura?.texto ?? 'precisa de 1 semana de dados'}</span>
            </div>
            <div className="numero">
              <span className="numero-rotulo">Alvo</span>
              <span className="numero-valor" style={{ fontSize: 22 }}>
                {alvoMin != null && alvoMax != null
                  ? `${alvoMin.toLocaleString('pt-BR')}–${alvoMax.toLocaleString('pt-BR')}%`
                  : '—'}
              </span>
              <span className="numero-nota">do peso por semana</span>
            </div>
          </div>

          <section className="painel painel-corpo pilha">
            <div className="linha">
              <h2 className="secao-titulo espaco">Evolução</h2>
              {faixa && <span className="etiqueta etiqueta-latao">faixa = ritmo-alvo</span>}
            </div>
            <GraficoLinha
              unidade="kg"
              pontos={pesos.map((p) => ({ x: dataCurta(p.medido_em), y: p.kg }))}
              faixa={faixa}
            />
          </section>
        </>
      )}

      <section className="grade-2">
        <div className="secao">
          <div className="secao-cabecalho">
            <h2 className="secao-titulo">Metas diárias</h2>
            <button className="botao botao-fantasma botao-pequeno" onClick={() => setEditandoMetas(true)}>
              Editar
            </button>
          </div>
          <div className="painel lista">
            {(
              [
                ['Calorias', metas?.kcal, 'kcal'],
                ['Proteína', metas?.proteina_g, 'g'],
                ['Carboidrato', metas?.carboidrato_g, 'g'],
                ['Gordura', metas?.gordura_g, 'g'],
                ['Creatina', metas?.creatina_g, 'g'],
                ['Manutenção', metas?.manutencao_kcal, 'kcal'],
              ] as [string, number | null | undefined, string][]
            ).map(([r, v, u]) => (
              <div className="linha-lista" key={r}>
                <span className="linha-principal">
                  <strong>{r}</strong>
                </span>
                <span className="linha-valor">
                  {inteiro(v)} <small style={{ display: 'inline' }}>{u}</small>
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className="secao">
          <h2 className="secao-titulo">Medidas</h2>
          <div className="painel lista">
            {[...pesos].reverse().slice(0, 12).map((p) => (
              <div className="linha-lista" key={p.id}>
                <span className="linha-principal">
                  <strong className="num">{fmtKg(p.kg)} kg</strong>
                  <span>{dataCurta(p.medido_em)}</span>
                </span>
                <button
                  className="botao botao-fantasma botao-icone"
                  aria-label={`Apagar medida de ${dataCurta(p.medido_em)}`}
                  onClick={async () => {
                    if (!confirm(`Apagar a medida de ${dataCurta(p.medido_em)} (${fmtKg(p.kg)} kg)?`)) return
                    await repo.apagarPeso(p.id)
                    recarregar()
                  }}
                >
                  <IconeLixo />
                </button>
              </div>
            ))}
            {pesos.length === 0 && <p className="painel-corpo discreto">Sem medidas.</p>}
          </div>
        </div>
      </section>

      <Folha aberta={editandoMetas} aoFechar={() => setEditandoMetas(false)} titulo="Metas diárias">
        <EditorMetas
          metas={metas}
          aoSalvar={async (m) => {
            await repo.salvarMetas(m)
            setEditandoMetas(false)
            avisar('Metas atualizadas')
            recarregar()
          }}
        />
      </Folha>
    </div>
  )
}

const CAMPOS_METAS: [keyof MetasCorpo, string][] = [
  ['kcal', 'Calorias (kcal)'],
  ['proteina_g', 'Proteína (g)'],
  ['carboidrato_g', 'Carboidrato (g)'],
  ['gordura_g', 'Gordura (g)'],
  ['creatina_g', 'Creatina (g)'],
  ['manutencao_kcal', 'Manutenção (kcal)'],
  ['ritmo_min_pct', 'Ritmo mín. (%/sem)'],
  ['ritmo_max_pct', 'Ritmo máx. (%/sem)'],
]

function EditorMetas({ metas, aoSalvar }: { metas: MetasCorpo | null; aoSalvar: (m: Partial<MetasCorpo>) => Promise<void> }) {
  const [v, setV] = useState<Record<string, string>>(
    Object.fromEntries(CAMPOS_METAS.map(([k]) => [k, metas?.[k] != null ? String(metas[k]).replace('.', ',') : ''])),
  )
  const [salvando, setSalvando] = useState(false)
  return (
    <form
      className="pilha-4"
      onSubmit={async (e) => {
        e.preventDefault()
        setSalvando(true)
        const m: Record<string, number | null> = {}
        for (const [k] of CAMPOS_METAS) m[k] = v[k].trim() === '' ? null : Number(v[k].replace(',', '.'))
        await aoSalvar(m as Partial<MetasCorpo>)
        setSalvando(false)
      }}
    >
      <div className="grade-campos">
        {CAMPOS_METAS.map(([k, r]) => (
          <label className="campo" key={k}>
            <span className="campo-rotulo">{r}</span>
            <input className="entrada" inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
          </label>
        ))}
      </div>
      <button className="botao botao-primario botao-bloco" disabled={salvando}>
        {salvando ? 'Salvando…' : 'Salvar metas'}
      </button>
    </form>
  )
}
