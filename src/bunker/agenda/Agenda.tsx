import { useMemo, useState } from 'react'
import { repo } from '../dados/repo'
import type { Compromisso } from '../dados/tipos'
import { Carregando, Falha, Folha, useAviso, useDados, Vazio } from '../ui/componentes'
import { IconeCheck, IconeLixo, IconeMais } from '../ui/icones'
import { dataLonga, hojeLocal } from '../ui/formato'

// Agenda: compromissos e reuniões com "feito", calendário do mês e envio para o calendário do iPhone.

const DIAS_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
export const AVISOS: { valor: number | null; rotulo: string }[] = [
  { valor: null, rotulo: 'Sem aviso' },
  { valor: 15, rotulo: '15 min antes' },
  { valor: 60, rotulo: '1 hora antes' },
  { valor: 1440, rotulo: '1 dia antes' },
]

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const diaDe = (instante: string) => iso(new Date(instante))
const horaDe = (instante: string) => new Date(instante).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

/** Primeiro dia exibido na grade do mês (domingo da primeira semana). */
function inicioGrade(ano: number, mes: number) {
  const d = new Date(ano, mes, 1, 12)
  d.setDate(1 - d.getDay())
  return d
}

export function Agenda() {
  const hoje = hojeLocal()
  const [mes, setMes] = useState(() => {
    const d = new Date()
    return { ano: d.getFullYear(), mes: d.getMonth() }
  })
  const [dia, setDia] = useState(hoje)
  const [editando, setEditando] = useState<Compromisso | 'novo' | null>(null)
  const avisar = useAviso()

  const grade = useMemo(() => {
    const ini = inicioGrade(mes.ano, mes.mes)
    return Array.from({ length: 42 }, (_, k) => {
      const d = new Date(ini)
      d.setDate(ini.getDate() + k)
      return d
    })
  }, [mes])

  // Busca a grade do mês e os próximos 30 dias (para a lista "Próximos").
  const faixa = useMemo(() => {
    const de = grade[0]
    const ate = new Date(Math.max(grade[41].getTime(), Date.now() + 31 * 864e5))
    return { de: new Date(de.getFullYear(), de.getMonth(), de.getDate()).toISOString(), ate: ate.toISOString() }
  }, [grade])

  const { dados, erro, carregando, recarregar } = useDados(() => repo.compromissos(faixa.de, faixa.ate), [faixa.de, faixa.ate])

  const porDia = useMemo(() => {
    const m = new Map<string, Compromisso[]>()
    for (const c of dados ?? []) m.set(diaDe(c.inicio), [...(m.get(diaDe(c.inicio)) ?? []), c])
    return m
  }, [dados])

  const doDia = porDia.get(dia) ?? []
  const proximos = (dados ?? []).filter((c) => diaDe(c.inicio) > dia && !c.feito).slice(0, 8)

  const alternarFeito = async (c: Compromisso) => {
    try {
      await repo.salvarCompromisso({ feito: !c.feito }, c.id)
      navigator.vibrate?.(15)
      recarregar()
    } catch (e) {
      avisar((e as Error).message, 'erro')
    }
  }

  const mudarMes = (d: number) =>
    setMes((m) => {
      const x = new Date(m.ano, m.mes + d, 1)
      return { ano: x.getFullYear(), mes: x.getMonth() }
    })

  return (
    <div className="pagina">
      <header className="cabecalho-linha">
        <div className="cabecalho">
          <p className="sobrescrito">{dataLonga(hoje)}</p>
          <h1 className="titulo">Agenda</h1>
        </div>
        <button className="botao botao-primario" onClick={() => setEditando('novo')}>
          <IconeMais /> Novo
        </button>
      </header>

      <section className="painel painel-corpo calendario">
        <div className="linha">
          <button className="botao botao-fantasma botao-icone botao-icone-pequeno" onClick={() => mudarMes(-1)} aria-label="Mês anterior">
            ‹
          </button>
          <h2 className="secao-titulo espaco" style={{ textAlign: 'center' }}>
            {MESES[mes.mes]} {mes.ano}
          </h2>
          <button className="botao botao-fantasma botao-icone botao-icone-pequeno" onClick={() => mudarMes(1)} aria-label="Próximo mês">
            ›
          </button>
        </div>
        <div className="calendario-grade" role="grid" aria-label="Dias do mês">
          {DIAS_SEMANA.map((d, i) => (
            <span key={i} className="calendario-semana">
              {d}
            </span>
          ))}
          {grade.map((d) => {
            const chave = iso(d)
            const itens = porDia.get(chave) ?? []
            return (
              <button
                key={chave}
                className="calendario-dia"
                data-fora={d.getMonth() !== mes.mes}
                data-hoje={chave === hoje}
                aria-pressed={chave === dia}
                onClick={() => setDia(chave)}
                aria-label={`${d.getDate()}${itens.length ? `, ${itens.length} compromisso${itens.length > 1 ? 's' : ''}` : ''}`}
              >
                {d.getDate()}
                {itens.length > 0 && <span className="calendario-ponto" data-feito={itens.every((c) => c.feito)} />}
              </button>
            )
          })}
        </div>
        {(dia !== hoje || mes.mes !== new Date().getMonth()) && (
          <button
            className="botao botao-fantasma botao-pequeno"
            onClick={() => {
              setDia(hoje)
              setMes({ ano: new Date().getFullYear(), mes: new Date().getMonth() })
            }}
          >
            Voltar para hoje
          </button>
        )}
      </section>

      {erro != null && <Falha erro={erro} tentar={recarregar} />}
      {carregando && !dados && <Carregando linhas={2} />}

      <section className="secao">
        <h2 className="secao-titulo">{dia === hoje ? 'Hoje' : dataLonga(dia)}</h2>
        {dados && doDia.length === 0 ? (
          <div className="painel">
            <Vazio icone={<IconeCheck />} titulo="Nada marcado">
              <button className="botao botao-secundario" onClick={() => setEditando('novo')}>
                <IconeMais /> Marcar algo neste dia
              </button>
            </Vazio>
          </div>
        ) : (
          <div className="painel lista">
            {doDia.map((c) => (
              <LinhaCompromisso key={c.id} c={c} aoFeito={() => void alternarFeito(c)} aoAbrir={() => setEditando(c)} />
            ))}
          </div>
        )}
      </section>

      {proximos.length > 0 && (
        <section className="secao">
          <h2 className="secao-titulo">Próximos</h2>
          <div className="painel lista">
            {proximos.map((c) => (
              <LinhaCompromisso key={c.id} c={c} comData aoFeito={() => void alternarFeito(c)} aoAbrir={() => setEditando(c)} />
            ))}
          </div>
        </section>
      )}

      {editando && (
        <EditarCompromisso
          compromisso={editando === 'novo' ? null : editando}
          diaInicial={dia}
          aoFechar={() => setEditando(null)}
          aoSalvar={() => {
            setEditando(null)
            recarregar()
          }}
        />
      )}
    </div>
  )
}

function LinhaCompromisso({ c, comData, aoFeito, aoAbrir }: { c: Compromisso; comData?: boolean; aoFeito: () => void; aoAbrir: () => void }) {
  return (
    <div className="linha-lista compromisso" data-feito={c.feito}>
      <button className="compromisso-caixa" onClick={aoFeito} aria-pressed={c.feito} aria-label={c.feito ? `Desmarcar ${c.titulo}` : `Marcar ${c.titulo} como feito`}>
        <span>
          <IconeCheck />
        </span>
      </button>
      <button className="compromisso-corpo" onClick={aoAbrir}>
        <span className="compromisso-hora num">{c.dia_inteiro ? 'Dia todo' : horaDe(c.inicio)}</span>
        <span className="linha-principal">
          <strong>{c.titulo}</strong>
          <span>{[comData && dataLonga(diaDe(c.inicio)), c.local].filter(Boolean).join(' · ')}</span>
        </span>
      </button>
    </div>
  )
}

// ── Calendário do iPhone (.ics) ──────────────────────────────────────────

const icsData = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
const icsTexto = (t: string) => t.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (x) => '\\' + x)

/** Abre o compromisso no app Calendário (iPhone e Mac perguntam "Adicionar"), com o aviso configurado. */
export function enviarAoCalendario(c: Pick<Compromisso, 'id' | 'titulo' | 'inicio' | 'dia_inteiro' | 'duracao_min' | 'local' | 'notas' | 'lembrete_min'>) {
  const ini = new Date(c.inicio)
  const fim = new Date(ini.getTime() + Math.max(15, c.duracao_min) * 60_000)
  const linhas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Bunker Tales Roberto//Agenda//PT',
    'BEGIN:VEVENT',
    `UID:${c.id}@bunker`,
    `DTSTAMP:${icsData(new Date())}`,
    c.dia_inteiro ? `DTSTART;VALUE=DATE:${diaDe(c.inicio).replace(/-/g, '')}` : `DTSTART:${icsData(ini)}`,
    c.dia_inteiro ? '' : `DTEND:${icsData(fim)}`,
    `SUMMARY:${icsTexto(c.titulo)}`,
    c.local ? `LOCATION:${icsTexto(c.local)}` : '',
    c.notas ? `DESCRIPTION:${icsTexto(c.notas)}` : '',
    ...(c.lembrete_min != null
      ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsTexto(c.titulo)}`, `TRIGGER:-PT${c.lembrete_min}M`, 'END:VALARM']
      : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean)
  const blob = new Blob([linhas.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${c.titulo.replace(/[^\p{L}\p{N} ]/gu, '').slice(0, 40) || 'compromisso'}.ics`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function EditarCompromisso({
  compromisso,
  diaInicial,
  aoFechar,
  aoSalvar,
}: {
  compromisso: Compromisso | null
  diaInicial: string
  aoFechar: () => void
  aoSalvar: () => void
}) {
  const c = compromisso
  const [titulo, setTitulo] = useState(c?.titulo ?? '')
  const [data, setData] = useState(c ? diaDe(c.inicio) : diaInicial)
  const [horario, setHorario] = useState(c && !c.dia_inteiro ? horaDe(c.inicio) : '09:00')
  const [diaInteiro, setDiaInteiro] = useState(c?.dia_inteiro ?? false)
  const [duracao, setDuracao] = useState(c?.duracao_min ?? 60)
  const [local, setLocal] = useState(c?.local ?? '')
  const [notas, setNotas] = useState(c?.notas ?? '')
  const [aviso, setAviso] = useState<number | null>(c ? c.lembrete_min : 60)
  const [salvando, setSalvando] = useState(false)
  const [apagar, setApagar] = useState(false)
  const avisar = useAviso()

  const montar = () => {
    const [a, m, d] = data.split('-').map(Number)
    const [h, mi] = (diaInteiro ? '08:00' : horario || '09:00').split(':').map(Number)
    return {
      titulo: titulo.trim(),
      inicio: new Date(a, m - 1, d, h, mi).toISOString(),
      dia_inteiro: diaInteiro,
      duracao_min: duracao,
      local: local.trim() || null,
      notas: notas.trim() || null,
      lembrete_min: aviso,
    }
  }

  const salvar = async (eCalendario = false) => {
    if (!titulo.trim()) return avisar('Dê um nome ao compromisso', 'erro')
    setSalvando(true)
    try {
      const salvo = await repo.salvarCompromisso(montar(), c?.id)
      if (eCalendario) enviarAoCalendario(salvo)
      avisar(c ? 'Compromisso atualizado' : 'Compromisso marcado')
      aoSalvar()
    } catch (e) {
      avisar((e as Error).message, 'erro')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Folha aberta aoFechar={aoFechar} titulo={c ? 'Compromisso' : 'Novo compromisso'}>
      <div className="pilha">
        <label className="campo">
          <span className="campo-rotulo">O quê</span>
          <input
            className="entrada"
            autoFocus={!c}
            maxLength={200}
            placeholder="Reunião, cirurgia, aula, consulta…"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
          />
        </label>
        <div className="grade-campos">
          <label className="campo">
            <span className="campo-rotulo">Dia</span>
            <input className="entrada" type="date" value={data} onChange={(e) => setData(e.target.value || hojeLocal())} />
          </label>
          <label className="campo">
            <span className="campo-rotulo">Hora</span>
            <input className="entrada" type="time" value={horario} disabled={diaInteiro} onChange={(e) => setHorario(e.target.value)} />
          </label>
        </div>
        <label className="caixa-marcar">
          <input type="checkbox" checked={diaInteiro} onChange={(e) => setDiaInteiro(e.target.checked)} />
          <span>
            <strong>Dia inteiro</strong>
          </span>
        </label>
        {!diaInteiro && (
          <div className="fichas-opcao" role="group" aria-label="Duração">
            {[30, 60, 90, 120, 240].map((m) => (
              <button key={m} type="button" className="pilula" aria-pressed={duracao === m} onClick={() => setDuracao(m)}>
                {m < 60 ? `${m} min` : `${m / 60} h`.replace('.5', ',5')}
              </button>
            ))}
          </div>
        )}
        <label className="campo">
          <span className="campo-rotulo">Onde (opcional)</span>
          <input className="entrada" maxLength={200} value={local} onChange={(e) => setLocal(e.target.value)} />
        </label>
        <label className="campo">
          <span className="campo-rotulo">Notas (opcional)</span>
          <textarea className="area" rows={3} value={notas} onChange={(e) => setNotas(e.target.value)} />
        </label>
        <div>
          <p className="campo-rotulo" style={{ marginBottom: 6 }}>
            Aviso
          </p>
          <div className="fichas-opcao" role="group" aria-label="Aviso">
            {AVISOS.map((a) => (
              <button key={String(a.valor)} type="button" className="pilula" aria-pressed={aviso === a.valor} onClick={() => setAviso(a.valor)}>
                {a.rotulo}
              </button>
            ))}
          </div>
        </div>
        <div className="acoes-grandes">
          <button className="botao botao-primario botao-grande" disabled={salvando} onClick={() => void salvar(false)}>
            {salvando ? 'Salvando…' : 'Salvar'}
          </button>
          <button className="botao botao-secundario botao-grande" disabled={salvando} onClick={() => void salvar(true)}>
            Salvar + iPhone
          </button>
        </div>
        <p className="discreto">
          “Salvar + iPhone” manda o compromisso para o app Calendário, que avisa no horário escolhido (toque em “Adicionar”).
        </p>
        {c &&
          (apagar ? (
            <div className="acoes">
              <button
                className="botao botao-perigo"
                onClick={async () => {
                  try {
                    await repo.apagarCompromisso(c.id)
                    avisar('Compromisso apagado')
                    aoSalvar()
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
              <IconeLixo /> Apagar compromisso
            </button>
          ))}
      </div>
    </Folha>
  )
}
