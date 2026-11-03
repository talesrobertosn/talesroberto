import { useMemo, useState } from 'react'
import { repo } from '../dados/repo'
import { rota } from '../app/rota'
import type { Cirurgia, SubareaCirurgia } from '../dados/tipos'
import { Carregando, Falha, Folha, useAviso, useDados, Vazio } from '../ui/componentes'
import { IconeLixo, IconeMais, IconeSeta } from '../ui/icones'
import { hojeLocal } from '../ui/formato'
import { dataBr, hospitaisConhecidos, lembrarHospital } from '../pacientes/util'

// Livro de cirurgias: quantas por semana, mês e ano, por subárea, e as da residência médica à parte.

export const SUBAREAS: { valor: SubareaCirurgia; rotulo: string }[] = [
  { valor: 'trauma', rotulo: 'Trauma' },
  { valor: 'joelho', rotulo: 'Joelho' },
  { valor: 'quadril', rotulo: 'Quadril' },
  { valor: 'coluna', rotulo: 'Coluna' },
  { valor: 'ombro-cotovelo', rotulo: 'Ombro e cotovelo' },
  { valor: 'mao', rotulo: 'Mão' },
  { valor: 'pe-tornozelo', rotulo: 'Pé e tornozelo' },
  { valor: 'pediatrica', rotulo: 'Pediátrica' },
  { valor: 'tumor', rotulo: 'Tumor' },
  { valor: 'reconstrucao', rotulo: 'Reconstrução óssea' },
  { valor: 'outra', rotulo: 'Outra' },
]
export const rotuloSubarea = (s: SubareaCirurgia) => SUBAREAS.find((x) => x.valor === s)?.rotulo ?? s

const CHAVE_RESIDENCIA = 'bunker-cirurgia-residencia'
export function residenciaPadrao() {
  try {
    return localStorage.getItem(CHAVE_RESIDENCIA) !== 'nao'
  } catch {
    return true
  }
}
export function lembrarResidencia(v: boolean) {
  try {
    localStorage.setItem(CHAVE_RESIDENCIA, v ? 'sim' : 'nao')
  } catch {
    /* sem armazenamento local */
  }
}

type Filtro = 'todas' | 'residencia' | 'fora'

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** Segunda-feira da semana de uma data (AAAA-MM-DD). */
function inicioDaSemana(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12)
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
  return x
}
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function Cirurgias() {
  const { dados, erro, carregando, recarregar } = useDados(() => repo.cirurgias())
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const [editando, setEditando] = useState<Cirurgia | 'nova' | null>(null)

  const lista = useMemo(
    () =>
      (dados ?? []).filter((c) => (filtro === 'todas' ? true : filtro === 'residencia' ? c.residencia : !c.residencia)),
    [dados, filtro],
  )

  const contas = useMemo(() => {
    const hoje = new Date()
    const semana = iso(inicioDaSemana(hoje))
    const mes = iso(new Date(hoje.getFullYear(), hoje.getMonth(), 1))
    const ano = `${hoje.getFullYear()}-01-01`
    const hojeIso = hojeLocal()
    const ate = (c: Cirurgia) => c.data <= hojeIso
    return {
      semana: lista.filter((c) => c.data >= semana && ate(c)).length,
      mes: lista.filter((c) => c.data >= mes && ate(c)).length,
      ano: lista.filter((c) => c.data >= ano && ate(c)).length,
      total: lista.length,
    }
  }, [lista])

  // Últimos 12 meses, do mais antigo ao atual.
  const porMes = useMemo(() => {
    const hoje = new Date()
    return Array.from({ length: 12 }, (_, k) => {
      const d = new Date(hoje.getFullYear(), hoje.getMonth() - 11 + k, 1)
      const chave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      return { chave, rotulo: MESES[d.getMonth()], ano: d.getFullYear(), n: lista.filter((c) => c.data.startsWith(chave)).length }
    })
  }, [lista])

  // Últimas 8 semanas.
  const porSemana = useMemo(() => {
    const seg = inicioDaSemana(new Date())
    return Array.from({ length: 8 }, (_, k) => {
      const ini = new Date(seg)
      ini.setDate(seg.getDate() - (7 - k) * 7)
      const fim = new Date(ini)
      fim.setDate(ini.getDate() + 6)
      const a = iso(ini)
      const b = iso(fim)
      return { rotulo: `${ini.getDate()}/${ini.getMonth() + 1}`, n: lista.filter((c) => c.data >= a && c.data <= b).length }
    })
  }, [lista])

  const porSubarea = useMemo(() => {
    const conta = new Map<SubareaCirurgia, number>()
    for (const c of lista) conta.set(c.subarea, (conta.get(c.subarea) ?? 0) + 1)
    return [...conta.entries()].sort((a, b) => b[1] - a[1])
  }, [lista])

  const porMesLista = useMemo(() => {
    const m = new Map<string, Cirurgia[]>()
    for (const c of lista) m.set(c.data.slice(0, 7), [...(m.get(c.data.slice(0, 7)) ?? []), c])
    return [...m.entries()]
  }, [lista])

  return (
    <div className="pagina">
      <header className="cabecalho-linha">
        <div className="cabecalho">
          <p className="sobrescrito">Livro de cirurgias</p>
          <h1 className="titulo">Cirurgias</h1>
        </div>
        <button className="botao botao-primario" onClick={() => setEditando('nova')}>
          <IconeMais /> Registrar
        </button>
      </header>

      <div className="segmentado segmentado-largo" role="group" aria-label="Quais cirurgias">
        <button aria-pressed={filtro === 'todas'} onClick={() => setFiltro('todas')}>
          Todas
        </button>
        <button aria-pressed={filtro === 'residencia'} onClick={() => setFiltro('residencia')}>
          Residência
        </button>
        <button aria-pressed={filtro === 'fora'} onClick={() => setFiltro('fora')}>
          Fora da residência
        </button>
      </div>

      {erro != null && <Falha erro={erro} tentar={recarregar} />}
      {carregando && !dados && <Carregando linhas={3} />}

      {dados && (
        <>
          <div className="contadores">
            <Contador rotulo="Esta semana" valor={contas.semana} />
            <Contador rotulo="Este mês" valor={contas.mes} />
            <Contador rotulo="Este ano" valor={contas.ano} />
            <Contador rotulo="Total" valor={contas.total} destaque />
          </div>

          {lista.length === 0 ? (
            <div className="painel">
              <Vazio icone={<IconeMais />} titulo="Nenhuma cirurgia registrada">
                <p className="subtitulo">Toque em Registrar: data, subárea e se foi na residência. Leva cinco segundos.</p>
              </Vazio>
            </div>
          ) : (
            <>
              <section className="painel painel-corpo pilha">
                <div className="secao-cabecalho">
                  <h2 className="secao-titulo">Por mês</h2>
                  <span className="discreto">últimos 12 meses</span>
                </div>
                <Barras itens={porMes.map((m) => ({ rotulo: m.rotulo, n: m.n, titulo: `${m.rotulo}/${m.ano}: ${m.n}` }))} />
              </section>

              <section className="painel painel-corpo pilha">
                <div className="secao-cabecalho">
                  <h2 className="secao-titulo">Por semana</h2>
                  <span className="discreto">últimas 8 semanas</span>
                </div>
                <Barras itens={porSemana.map((s) => ({ rotulo: s.rotulo, n: s.n, titulo: `Semana de ${s.rotulo}: ${s.n}` }))} />
              </section>

              <section className="painel painel-corpo pilha">
                <h2 className="secao-titulo">Por subárea</h2>
                <div className="subareas">
                  {porSubarea.map(([s, n]) => (
                    <div key={s} className="subarea-linha">
                      <span className="subarea-nome">{rotuloSubarea(s)}</span>
                      <span className="subarea-barra">
                        <span style={{ width: `${(n / porSubarea[0][1]) * 100}%` }} />
                      </span>
                      <span className="subarea-n num">{n}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="secao">
                <h2 className="secao-titulo">Registros</h2>
                {porMesLista.map(([mes, cs]) => (
                  <div key={mes} className="pilha" style={{ gap: 6 }}>
                    <h3 className="dia-rotulo">
                      {MESES[Number(mes.slice(5)) - 1]} de {mes.slice(0, 4)} · {cs.length}
                    </h3>
                    <div className="painel lista">
                      {cs.map((c) => (
                        <button key={c.id} className="linha-lista" onClick={() => setEditando(c)}>
                          <span className="linha-principal">
                            <strong>{c.descricao || rotuloSubarea(c.subarea)}</strong>
                            <span>
                              {dataBr(c.data)} · {rotuloSubarea(c.subarea)}
                              {c.hospital ? ` · ${c.hospital}` : ''}
                            </span>
                          </span>
                          <span className="linha-valor">{c.residencia && <span className="etiqueta etiqueta-verde">Residência</span>}</span>
                          <IconeSeta className="seta" />
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </section>
            </>
          )}
        </>
      )}

      {editando && (
        <RegistroCirurgia
          cirurgia={editando === 'nova' ? null : editando}
          aoFechar={() => setEditando(null)}
          aoSalvar={(continuar) => {
            if (!continuar) setEditando(null)
            recarregar()
          }}
        />
      )}
    </div>
  )
}

function Contador({ rotulo, valor, destaque }: { rotulo: string; valor: number; destaque?: boolean }) {
  return (
    <div className="contador" data-destaque={destaque}>
      <span className="contador-valor num">{valor}</span>
      <span className="contador-rotulo">{rotulo}</span>
    </div>
  )
}

function Barras({ itens }: { itens: { rotulo: string; n: number; titulo: string }[] }) {
  const max = Math.max(1, ...itens.map((i) => i.n))
  return (
    <div className="barras" role="img" aria-label={itens.map((i) => i.titulo).join(', ')}>
      {itens.map((i, k) => (
        <div key={k} className="barra" title={i.titulo} data-atual={k === itens.length - 1}>
          <span className="barra-n num">{i.n || ''}</span>
          <span className="barra-coluna">
            <span style={{ height: `${(i.n / max) * 100}%` }} />
          </span>
          <span className="barra-rotulo">{i.rotulo}</span>
        </div>
      ))}
    </div>
  )
}

function RegistroCirurgia({
  cirurgia,
  aoFechar,
  aoSalvar,
}: {
  cirurgia: Cirurgia | null
  aoFechar: () => void
  aoSalvar: (continuar: boolean) => void
}) {
  const [data, setData] = useState(cirurgia?.data ?? hojeLocal())
  const [subarea, setSubarea] = useState<SubareaCirurgia>(cirurgia?.subarea ?? 'trauma')
  const [residencia, setResidencia] = useState(cirurgia?.residencia ?? residenciaPadrao())
  const [descricao, setDescricao] = useState(cirurgia?.descricao ?? '')
  const [hospital, setHospital] = useState(cirurgia?.hospital ?? '')
  const [salvando, setSalvando] = useState(false)
  const [apagar, setApagar] = useState(false)
  const avisar = useAviso()
  const ontem = (() => {
    const d = new Date()
    d.setDate(d.getDate() - 1)
    return iso(d)
  })()

  const salvar = async (continuar: boolean) => {
    setSalvando(true)
    try {
      await repo.salvarCirurgia(
        { data, subarea, residencia, descricao: descricao.trim() || null, hospital: hospital.trim() || null },
        cirurgia?.id,
      )
      lembrarResidencia(residencia)
      lembrarHospital(hospital.trim() || null, null)
      avisar(cirurgia ? 'Cirurgia atualizada' : 'Cirurgia registrada')
      if (continuar) setDescricao('')
      aoSalvar(continuar)
    } catch (e) {
      avisar((e as Error).message, 'erro')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Folha aberta aoFechar={aoFechar} titulo={cirurgia ? 'Cirurgia' : 'Registrar cirurgia'}>
      <div className="pilha">
        <div className="linha" style={{ flexWrap: 'wrap', gap: 6 }}>
          <button type="button" className="pilula" aria-pressed={data === hojeLocal()} onClick={() => setData(hojeLocal())}>
            Hoje
          </button>
          <button type="button" className="pilula" aria-pressed={data === ontem} onClick={() => setData(ontem)}>
            Ontem
          </button>
          <input
            className="entrada"
            style={{ flex: 1, minWidth: 150 }}
            type="date"
            value={data}
            onChange={(e) => setData(e.target.value || hojeLocal())}
            aria-label="Data da cirurgia"
          />
        </div>
        <div>
          <p className="campo-rotulo" style={{ marginBottom: 6 }}>
            Subárea
          </p>
          <div className="fichas-opcao" role="group" aria-label="Subárea">
            {SUBAREAS.map((s) => (
              <button key={s.valor} type="button" className="pilula" aria-pressed={subarea === s.valor} onClick={() => setSubarea(s.valor)}>
                {s.rotulo}
              </button>
            ))}
          </div>
        </div>
        <label className="caixa-marcar">
          <input type="checkbox" checked={residencia} onChange={(e) => setResidencia(e.target.checked)} />
          <span>
            <strong>Cirurgia da residência médica</strong>
            <small>Entra na contagem da residência</small>
          </span>
        </label>
        <label className="campo">
          <span className="campo-rotulo">Descrição (opcional)</span>
          <input
            className="entrada"
            placeholder="Ex.: patela, fêmur, artroscopia"
            autoComplete="off"
            maxLength={300}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
          />
        </label>
        <label className="campo">
          <span className="campo-rotulo">Hospital (opcional)</span>
          <input
            className="entrada"
            list="hospitais-cirurgia"
            autoComplete="off"
            maxLength={160}
            value={hospital}
            onChange={(e) => setHospital(e.target.value)}
          />
          <datalist id="hospitais-cirurgia">
            {Object.keys(hospitaisConhecidos()).map((h) => (
              <option key={h} value={h} />
            ))}
          </datalist>
        </label>
        {cirurgia?.paciente_id && (
          <a className="botao botao-secundario" href={rota(`/pacientes/${cirurgia.paciente_id}`)}>
            Abrir a ficha do paciente
          </a>
        )}
        <div className="acoes-grandes">
          <button className="botao botao-primario botao-grande" disabled={salvando} onClick={() => void salvar(false)}>
            {salvando ? 'Salvando…' : 'Salvar'}
          </button>
          {!cirurgia && (
            <button className="botao botao-secundario botao-grande" disabled={salvando} onClick={() => void salvar(true)}>
              Salvar e outra
            </button>
          )}
        </div>
        {cirurgia &&
          (apagar ? (
            <div className="acoes">
              <button
                className="botao botao-perigo"
                onClick={async () => {
                  try {
                    await repo.apagarCirurgia(cirurgia.id)
                    avisar('Cirurgia apagada')
                    aoSalvar(false)
                  } catch (e) {
                    avisar((e as Error).message, 'erro')
                  }
                }}
              >
                <IconeLixo /> Apagar de vez
              </button>
              <button className="botao botao-secundario" onClick={() => setApagar(false)}>
                Cancelar
              </button>
            </div>
          ) : (
            <button className="botao botao-fantasma notas-apagar" onClick={() => setApagar(true)}>
              <IconeLixo /> Apagar registro
            </button>
          ))}
      </div>
    </Folha>
  )
}
