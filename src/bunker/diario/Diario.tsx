import { useMemo, useState } from 'react'
import { repo } from '../dados/repo'
import { CATEGORIAS_PADRAO, type CategoriaDiario, type RegistroDiario } from '../dados/tipos'
import { Carregando, Falha, Folha, useAviso, useDados, Vazio } from '../ui/componentes'
import { IconeBusca, IconeDiario } from '../ui/icones'
import { dataLonga, hora, hojeLocal } from '../ui/formato'
import { normalizar } from '../pacientes/util'
import { BotaoDitado, juntarDitado } from '../ui/Ditado'
import { Gratidao } from './Gratidao'

export const HUMORES = [
  { valor: 1, rotulo: 'Muito ruim', cor: '#a3392c' },
  { valor: 2, rotulo: 'Ruim', cor: '#c4733a' },
  { valor: 3, rotulo: 'Neutro', cor: '#a49a83' },
  { valor: 4, rotulo: 'Bom', cor: '#6f9a82' },
  { valor: 5, rotulo: 'Muito bom', cor: '#1f6b4a' },
]

const corHumor = (h: number | null) => HUMORES.find((x) => x.valor === h)?.cor

function useCategorias() {
  const { dados, recarregar } = useDados(() => repo.categorias())
  const todas = useMemo(() => {
    const proprias = dados ?? []
    const nomes = new Set(proprias.map((c) => c.nome))
    return [...CATEGORIAS_PADRAO.filter((c) => !nomes.has(c.nome)), ...proprias] as Pick<CategoriaDiario, 'nome' | 'tom'>[]
  }, [dados])
  return { todas, recarregar }
}

export function Compor({
  inicial,
  categorias,
  aoSalvar,
  compacto = false,
  aoNovaCategoria,
}: {
  inicial?: RegistroDiario
  categorias: Pick<CategoriaDiario, 'nome' | 'tom'>[]
  aoSalvar: (r: RegistroDiario) => void
  compacto?: boolean
  aoNovaCategoria?: (nome: string) => Promise<void>
}) {
  const [texto, setTexto] = useState(inicial?.texto ?? '')
  const [titulo, setTitulo] = useState(inicial?.titulo ?? '')
  const [humor, setHumor] = useState<number | null>(inicial?.humor ?? null)
  const [categoria, setCategoria] = useState<string | null>(inicial?.categoria ?? null)
  const [etiquetas, setEtiquetas] = useState((inicial?.etiquetas ?? []).join(', '))
  const [dia, setDia] = useState(inicial ? diaLocal(inicial.escrito_em) : hojeLocal())
  const [aberto, setAberto] = useState(!compacto || Boolean(inicial))
  const [salvando, setSalvando] = useState(false)
  const avisar = useAviso()

  const salvar = async () => {
    if (!texto.trim() && !titulo.trim()) return
    setSalvando(true)
    try {
      const r = await repo.salvarRegistro(
        {
          texto: texto.trim(),
          titulo: titulo.trim() || null,
          humor,
          categoria,
          etiquetas: etiquetas
            .split(',')
            .map((e) => e.trim().toLowerCase())
            .filter(Boolean),
          escrito_em: momentoDoDia(dia, inicial?.escrito_em),
        },
        inicial?.id,
      )
      if (!inicial) {
        setTexto('')
        setTitulo('')
        setHumor(null)
        setCategoria(null)
        setEtiquetas('')
        setDia(hojeLocal())
        setAberto(!compacto)
      }
      avisar(inicial ? 'Registro atualizado' : 'Guardado no diário')
      aoSalvar(r)
    } catch (e) {
      avisar((e as Error).message, 'erro')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="compor">
      {aberto && (
        <input className="entrada area-escrita" style={{ minHeight: 0, fontSize: 22 }} placeholder="Título (opcional)" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
      )}
      <textarea
        className="area area-escrita"
        placeholder="O que está na sua cabeça?"
        value={texto}
        onFocus={() => setAberto(true)}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void salvar()
        }}
        rows={compacto && !aberto ? 2 : 4}
      />
      <BotaoDitado
        rotulo="Falar"
        aoTexto={(t) => {
          setAberto(true)
          setTexto((atual) => juntarDitado(atual, t))
        }}
      />
      {aberto && (
        <>
          <div className="linha" style={{ flexWrap: 'wrap' }}>
            <span className="campo-rotulo">Humor</span>
            <div className="humores" role="group" aria-label="Humor">
              {HUMORES.map((h) => (
                <button
                  key={h.valor}
                  type="button"
                  className="humor"
                  style={{ color: h.cor }}
                  aria-pressed={humor === h.valor}
                  aria-label={h.rotulo}
                  title={h.rotulo}
                  onClick={() => setHumor(humor === h.valor ? null : h.valor)}
                >
                  <span style={{ opacity: 0.25 + h.valor * 0.15 }} />
                </button>
              ))}
            </div>
          </div>
          <div className="fichas-opcao" role="group" aria-label="Categoria">
            {categorias.map((c) => (
              <button
                key={c.nome}
                type="button"
                className="pilula"
                aria-pressed={categoria === c.nome}
                onClick={() => setCategoria(categoria === c.nome ? null : c.nome)}
              >
                {c.nome}
              </button>
            ))}
            {aoNovaCategoria && (
              <button
                type="button"
                className="pilula"
                onClick={async () => {
                  const nome = prompt('Nome da nova categoria')?.trim()
                  if (!nome) return
                  await aoNovaCategoria(nome)
                  setCategoria(nome)
                }}
              >
                + Nova
              </button>
            )}
          </div>
          <div className="grade-campos">
            <label className="campo">
              <span className="campo-rotulo">Pessoas e etiquetas</span>
              <input
                className="entrada"
                placeholder="valéria, ciclo, trabalho"
                autoCapitalize="none"
                value={etiquetas}
                onChange={(e) => setEtiquetas(e.target.value)}
              />
            </label>
            <label className="campo">
              <span className="campo-rotulo">Dia</span>
              <input className="entrada" type="date" value={dia} max={hojeLocal()} onChange={(e) => setDia(e.target.value || hojeLocal())} />
            </label>
          </div>
          <div className="linha">
            <span className="discreto espaco so-teclado">⌘ + Enter salva</span>
            <button className="botao botao-primario" onClick={salvar} disabled={salvando || (!texto.trim() && !titulo.trim())}>
              {salvando ? 'Guardando…' : inicial ? 'Salvar alterações' : 'Guardar'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

/** AAAA-MM-DD local de um instante. */
function diaLocal(iso: string) {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Hoje: agora. Outro dia: mantém a hora original (edição) ou usa o meio-dia. */
function momentoDoDia(dia: string, original?: string): string {
  if (dia === hojeLocal() && !original) return new Date().toISOString()
  if (original && diaLocal(original) === dia) return original
  const base = original ? new Date(original) : null
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(a, m - 1, d, base?.getHours() ?? 12, base?.getMinutes() ?? 0).toISOString()
}

/** Normaliza letra por letra (sem acento, minúscula) mantendo as posições do texto original. */
const plano = (t: string) => [...t].map((c) => normalizar(c).charAt(0) || c).join('')

function trecho(texto: string, termo: string) {
  if (!termo) return texto
  const i = plano(texto).indexOf(termo)
  if (i <= 90) return texto
  const inicio = texto.lastIndexOf(' ', i - 60)
  return '…' + texto.slice(inicio > 0 ? inicio + 1 : i - 60)
}

function Destacar({ texto, termo }: { texto: string; termo: string }) {
  if (!termo) return <>{texto}</>
  const p = plano(texto)
  const partes: React.ReactNode[] = []
  let de = 0
  for (let i = p.indexOf(termo); i >= 0; i = p.indexOf(termo, i + termo.length)) {
    partes.push(texto.slice(de, i), <mark key={i}>{texto.slice(i, i + termo.length)}</mark>)
    de = i + termo.length
  }
  partes.push(texto.slice(de))
  return <>{partes}</>
}

/** Registros de ~1 mês atrás (26 a 34 dias): para lembrar de ciclos, humores e combinados. */
export function haUmMes(registros: RegistroDiario[]) {
  const agora = Date.now()
  return registros.filter((r) => {
    const dias = (agora - new Date(r.escrito_em).getTime()) / 86_400_000
    return dias >= 26 && dias <= 34
  })
}

export function Diario() {
  const [aba, setAba] = useState<'diario' | 'gratidao'>(() => (location.hash.includes('gratidao') ? 'gratidao' : 'diario'))
  return (
    <div className="pagina">
      <header className="cabecalho">
        <p className="sobrescrito">Diário</p>
        <h1 className="titulo">
          {aba === 'gratidao' ? (
            <>
              Diário de <em>gratidão</em>
            </>
          ) : (
            <>
              Pensamentos <em>&amp;</em> registros
            </>
          )}
        </h1>
      </header>
      <div className="segmentado segmentado-largo diario-abas" role="tablist" aria-label="Seção do diário">
        <button role="tab" aria-pressed={aba === 'diario'} aria-selected={aba === 'diario'} onClick={() => setAba('diario')}>
          Diário
        </button>
        <button role="tab" aria-pressed={aba === 'gratidao'} aria-selected={aba === 'gratidao'} onClick={() => setAba('gratidao')}>
          Gratidão
        </button>
      </div>
      {aba === 'gratidao' ? <Gratidao /> : <DiarioRegistros />}
    </div>
  )
}

function DiarioRegistros() {
  const [busca, setBusca] = useState('')
  const [categoria, setCategoria] = useState<string | null>(null)
  const [etiqueta, setEtiqueta] = useState<string | null>(null)
  const [editando, setEditando] = useState<RegistroDiario | null>(null)
  const { todas, recarregar: recarregarCategorias } = useCategorias()
  // Tudo de uma vez: a busca roda no aparelho, instantânea e sem ligar para acentos ("valeria" acha "Valéria").
  const { dados: todos, erro, carregando, recarregar } = useDados(() => repo.registros({ limite: 5000 }), [])
  const avisar = useAviso()
  const termo = plano(busca.trim())

  const dados = useMemo(
    () =>
      (todos ?? []).filter(
        (r) =>
          (!categoria || r.categoria === categoria) &&
          (!etiqueta || r.etiquetas.includes(etiqueta)) &&
          (!termo || plano(`${r.titulo ?? ''}\n${r.texto}\n${r.categoria ?? ''}\n${r.etiquetas.join(' ')}`).includes(termo)),
      ),
    [todos, categoria, etiqueta, termo],
  )

  // Pessoas e etiquetas mais usadas viram atalhos de filtro.
  const etiquetasFrequentes = useMemo(() => {
    const conta = new Map<string, number>()
    for (const r of todos ?? []) for (const e of r.etiquetas) conta.set(e, (conta.get(e) ?? 0) + 1)
    return [...conta.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([e]) => e)
  }, [todos])

  const lembrancas = useMemo(() => haUmMes(todos ?? []), [todos])

  const porDia = useMemo(() => {
    const m = new Map<string, RegistroDiario[]>()
    for (const r of dados) {
      const d = new Date(r.escrito_em)
      const k = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
      m.set(k, [...(m.get(k) ?? []), r])
    }
    return [...m.values()]
  }, [dados])

  const novaCategoria = async (nome: string) => {
    await repo.criarCategoria(nome, 'neutro')
    recarregarCategorias()
  }

  return (
    <>
      <section className="painel painel-corpo">
        <Compor categorias={todas} aoSalvar={recarregar} compacto aoNovaCategoria={novaCategoria} />
      </section>

      {lembrancas.length > 0 && !termo && (
        <section className="lembranca">
          <span className="lembranca-rotulo">Há cerca de um mês</span>
          {lembrancas.slice(0, 3).map((r) => (
            <button key={r.id} className="registro" style={{ ['--cor-humor' as string]: corHumor(r.humor) }} onClick={() => setEditando(r)}>
              <span className="lembranca-texto">{r.titulo ?? r.texto}</span>
              <span className="registro-meta">
                <span>{dataLonga(r.escrito_em)}</span>
                {r.humor && <span className="etiqueta">{HUMORES.find((h) => h.valor === r.humor)?.rotulo}</span>}
                {r.etiquetas.map((e) => (
                  <span key={e} className="etiqueta etiqueta-verde">
                    #{e}
                  </span>
                ))}
              </span>
            </button>
          ))}
        </section>
      )}

      <section className="pilha">
        <div className="busca">
          <IconeBusca />
          <input
            className="entrada"
            type="search"
            enterKeyHint="search"
            placeholder="Buscar: um nome, um lugar, uma palavra…"
            aria-label="Buscar no diário"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        {termo && todos && (
          <p className="discreto">
            {dados.length} {dados.length === 1 ? 'registro' : 'registros'} com “{busca.trim()}”
          </p>
        )}
        {etiquetasFrequentes.length > 0 && (
          <div className="fichas-opcao" aria-label="Pessoas e etiquetas">
            {etiquetasFrequentes.map((e) => (
              <button key={e} className="pilula" aria-pressed={etiqueta === e} onClick={() => setEtiqueta(etiqueta === e ? null : e)}>
                #{e}
              </button>
            ))}
          </div>
        )}
        <div className="fichas-opcao">
          <button className="pilula" aria-pressed={categoria === null} onClick={() => setCategoria(null)}>
            Tudo
          </button>
          {todas.map((c) => (
            <button key={c.nome} className="pilula" aria-pressed={categoria === c.nome} onClick={() => setCategoria(categoria === c.nome ? null : c.nome)}>
              {c.nome}
            </button>
          ))}
        </div>
      </section>

      {erro != null && <Falha erro={erro} tentar={recarregar} />}
      {carregando && !todos && <Carregando />}
      {todos && dados.length === 0 && (
        <div className="painel">
          <Vazio icone={<IconeDiario />} titulo={termo || categoria || etiqueta ? 'Nada encontrado' : 'Página em branco'}>
            <p>{termo || categoria || etiqueta ? 'Tente outras palavras ou outro filtro.' : 'Escreva o primeiro registro acima — uma linha já basta.'}</p>
          </Vazio>
        </div>
      )}

      {porDia.map((lista) => (
        <section className="dia-diario" key={lista[0].id}>
          <h2 className="dia-rotulo">
            {dataLonga(lista[0].escrito_em)}
          </h2>
          {lista.map((r) => (
            <button
              key={r.id}
              className="registro"
              style={{ ['--cor-humor' as string]: corHumor(r.humor) }}
              onClick={() => setEditando(r)}
            >
              {r.titulo && (
                <span className="registro-titulo">
                  <Destacar texto={r.titulo} termo={termo} />
                </span>
              )}
              {r.texto && (
                <span className="registro-texto">
                  <Destacar texto={trecho(r.texto, termo)} termo={termo} />
                </span>
              )}
              <span className="registro-meta">
                <span>{hora(r.escrito_em)}</span>
                {r.humor && <span className="etiqueta">{HUMORES.find((h) => h.valor === r.humor)?.rotulo}</span>}
                {r.categoria && <span className="etiqueta">{r.categoria}</span>}
                {r.etiquetas.map((e) => (
                  <span key={e} className="etiqueta etiqueta-verde">
                    #{e}
                  </span>
                ))}
              </span>
            </button>
          ))}
        </section>
      ))}

      <Folha aberta={editando != null} aoFechar={() => setEditando(null)} titulo="Editar registro">
        {editando && (
          <>
            <Compor
              key={editando.id}
              inicial={editando}
              categorias={todas}
              aoSalvar={() => {
                setEditando(null)
                recarregar()
              }}
            />
            <button
              className="botao botao-perigo"
              onClick={async () => {
                if (!confirm('Apagar este registro para sempre?')) return
                await repo.apagarRegistro(editando.id)
                setEditando(null)
                avisar('Registro apagado')
                recarregar()
              }}
            >
              Apagar registro
            </button>
          </>
        )}
      </Folha>
    </>
  )
}
