import { useEffect, useMemo, useState } from 'react'
import { repo } from '../dados/repo'
import { CATEGORIAS_PADRAO, type CategoriaDiario, type RegistroDiario } from '../dados/tipos'
import { Carregando, Falha, Folha, useAviso, useDados, Vazio } from '../ui/componentes'
import { IconeBusca, IconeDiario } from '../ui/icones'
import { dataLonga, hora } from '../ui/formato'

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
        },
        inicial?.id,
      )
      if (!inicial) {
        setTexto('')
        setTitulo('')
        setHumor(null)
        setCategoria(null)
        setEtiquetas('')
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
          <input
            className="entrada"
            placeholder="Etiquetas, separadas por vírgula"
            value={etiquetas}
            onChange={(e) => setEtiquetas(e.target.value)}
          />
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

export function Diario() {
  const [busca, setBusca] = useState('')
  const [buscaAtiva, setBuscaAtiva] = useState('')
  const [categoria, setCategoria] = useState<string | null>(null)
  const [editando, setEditando] = useState<RegistroDiario | null>(null)
  const { todas, recarregar: recarregarCategorias } = useCategorias()
  const { dados, erro, carregando, recarregar } = useDados(
    () => repo.registros({ busca: buscaAtiva, categoria: categoria ?? undefined }),
    [buscaAtiva, categoria],
  )
  const avisar = useAviso()

  useEffect(() => {
    const t = setTimeout(() => setBuscaAtiva(busca), 300)
    return () => clearTimeout(t)
  }, [busca])

  const porDia = useMemo(() => {
    const m = new Map<string, RegistroDiario[]>()
    for (const r of dados ?? []) {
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
    <div className="pagina">
      <header className="cabecalho">
        <p className="sobrescrito">Diário</p>
        <h1 className="titulo">
          Pensamentos <em>&amp;</em> registros
        </h1>
      </header>

      <section className="painel painel-corpo">
        <Compor categorias={todas} aoSalvar={recarregar} compacto aoNovaCategoria={novaCategoria} />
      </section>

      <section className="pilha">
        <label className="campo">
          <span className="visualmente-oculto">Buscar no diário</span>
          <div className="linha" style={{ position: 'relative' }}>
            <IconeBusca style={{ position: 'absolute', left: 14, width: 18, color: 'var(--tinta-3)' }} />
            <input
              className="entrada"
              type="search"
              placeholder="Buscar palavras…"
              style={{ paddingLeft: 40 }}
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </div>
        </label>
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
      {carregando && !dados && <Carregando />}
      {dados && dados.length === 0 && (
        <div className="painel">
          <Vazio icone={<IconeDiario />} titulo={buscaAtiva || categoria ? 'Nada encontrado' : 'Página em branco'}>
            <p>{buscaAtiva || categoria ? 'Tente outras palavras ou outra categoria.' : 'Escreva o primeiro registro acima — uma linha já basta.'}</p>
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
              {r.titulo && <span className="registro-titulo">{r.titulo}</span>}
              {r.texto && <span className="registro-texto">{r.texto}</span>}
              <span className="registro-meta">
                <span>{hora(r.escrito_em)}</span>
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
    </div>
  )
}
