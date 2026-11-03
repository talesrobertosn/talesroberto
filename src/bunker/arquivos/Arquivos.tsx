import { useMemo, useRef, useState } from 'react'
import { repo } from '../dados/repo'
import type { ArquivoPessoal } from '../dados/tipos'
import { Carregando, Falha, Folha, useAviso, useDados, Vazio } from '../ui/componentes'
import { IconeBusca, IconeDownload, IconeLixo, IconeMais } from '../ui/icones'
import { dataCurta } from '../ui/formato'
import { normalizar, tamanhoLegivel } from '../pacientes/util'

// "Pendrive": qualquer arquivo, para pegar em outro computador. Bucket privado; apagar aqui
// apaga também no Supabase.

/** Espaço do plano gratuito do Supabase (somando os raio-x dos pacientes). */
export const ESPACO_TOTAL = 1024 ** 3
/** Limite por arquivo do plano gratuito do Supabase (vale para o projeto inteiro). */
export const LIMITE_ARQUIVO = 50 * 1024 ** 2

type Envio = { nome: string; bytes: number; estado: 'esperando' | 'enviando' | 'ok' | 'erro'; erro?: string }

function rotuloTipo(a: Pick<ArquivoPessoal, 'nome' | 'tipo'>) {
  const ext = a.nome.split('.').pop()?.toLowerCase() ?? ''
  if (a.tipo === 'application/pdf' || ext === 'pdf') return 'PDF'
  if (a.tipo.startsWith('image/')) return 'IMG'
  if (a.tipo.startsWith('video/')) return 'VÍD'
  if (a.tipo.startsWith('audio/')) return 'ÁUD'
  if (['doc', 'docx', 'odt', 'rtf', 'pages'].includes(ext)) return 'DOC'
  if (['xls', 'xlsx', 'csv', 'ods', 'numbers'].includes(ext)) return 'PLAN'
  if (['ppt', 'pptx', 'key', 'odp'].includes(ext)) return 'APRES'
  if (['zip', 'rar', '7z', 'gz'].includes(ext)) return 'ZIP'
  return ext.slice(0, 4).toUpperCase() || 'ARQ'
}

async function carregar() {
  const [lista, usado] = await Promise.all([repo.arquivosPessoais(), repo.espacoUsado()])
  return { lista, usado }
}

export function Arquivos() {
  const { dados, erro, carregando, recarregar } = useDados(carregar)
  const [busca, setBusca] = useState('')
  const [envios, setEnvios] = useState<Envio[]>([])
  const [arrastando, setArrastando] = useState(false)
  const [apagar, setApagar] = useState<ArquivoPessoal | null>(null)
  const entrada = useRef<HTMLInputElement>(null)
  const avisar = useAviso()

  const usoArquivos = dados?.usado.arquivos ?? 0
  const usoImagens = dados?.usado.imagens ?? 0
  const usado = usoArquivos + usoImagens
  const livre = Math.max(0, ESPACO_TOTAL - usado)
  const pct = Math.min(100, (usado / ESPACO_TOTAL) * 100)
  const pctDe = (b: number) => `${Math.max((b / ESPACO_TOTAL) * 100, b > 0 ? 0.8 : 0)}%`
  const lista = useMemo(() => {
    const t = normalizar(busca.trim())
    return (dados?.lista ?? []).filter((a) => !t || normalizar(a.nome).includes(t))
  }, [dados, busca])

  const enviar = async (arquivos: File[]) => {
    if (arquivos.length === 0) return
    let livre = ESPACO_TOTAL - usado
    const fila: Envio[] = arquivos.map((f) => ({ nome: f.name, bytes: f.size, estado: 'esperando' }))
    setEnvios(fila)
    for (let i = 0; i < arquivos.length; i++) {
      const f = arquivos[i]
      const marcar = (e: Partial<Envio>) => setEnvios((l) => l.map((x, j) => (j === i ? { ...x, ...e } : x)))
      if (f.size > LIMITE_ARQUIVO) {
        marcar({ estado: 'erro', erro: `passa de ${tamanhoLegivel(LIMITE_ARQUIVO)}` })
        continue
      }
      if (f.size > livre) {
        marcar({ estado: 'erro', erro: 'não cabe no espaço que sobrou' })
        continue
      }
      marcar({ estado: 'enviando' })
      try {
        await repo.enviarArquivoPessoal(f)
        livre -= f.size
        marcar({ estado: 'ok' })
      } catch (e) {
        marcar({ estado: 'erro', erro: (e as Error).message })
      }
    }
    recarregar()
  }

  const baixar = async (a: ArquivoPessoal) => {
    try {
      const link = await repo.linkParaBaixar('arquivos', a.caminho, a.nome)
      const el = document.createElement('a')
      el.href = link
      el.download = a.nome
      el.rel = 'noreferrer'
      document.body.appendChild(el)
      el.click()
      el.remove()
    } catch (e) {
      avisar((e as Error).message, 'erro')
    }
  }

  const confirmarApagar = async () => {
    if (!apagar) return
    try {
      await repo.apagarArquivoPessoal(apagar)
      avisar('Arquivo apagado (do site e do Supabase)')
      setApagar(null)
      recarregar()
    } catch (e) {
      avisar((e as Error).message, 'erro')
    }
  }

  return (
    <div
      className="pagina"
      onDragOver={(e) => {
        e.preventDefault()
        setArrastando(true)
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setArrastando(false)}
      onDrop={(e) => {
        e.preventDefault()
        setArrastando(false)
        void enviar([...e.dataTransfer.files])
      }}
    >
      <header className="cabecalho-linha">
        <div className="cabecalho">
          <p className="sobrescrito">Seu pendrive</p>
          <h1 className="titulo">Arquivos</h1>
        </div>
        <button className="botao botao-primario" onClick={() => entrada.current?.click()}>
          <IconeMais /> Enviar
        </button>
        <input
          ref={entrada}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            const fs = [...(e.target.files ?? [])]
            e.target.value = ''
            void enviar(fs)
          }}
        />
      </header>

      <section className="espaco-uso painel painel-corpo" aria-label="Espaço usado">
        <div className="linha">
          <strong className="num">{tamanhoLegivel(usado)}</strong>
          <span className="discreto espaco">de 1 GB usados</span>
          <span className="discreto num">{pct < 1 && usado > 0 ? '<1' : Math.round(pct)}%</span>
        </div>
        <div className="espaco-barra" data-cheio={pct > 90} role="img" aria-label={`${tamanhoLegivel(usado)} usados de 1 GB`}>
          <span className="espaco-arquivos" style={{ width: pctDe(usoArquivos) }} />
          <span className="espaco-imagens" style={{ width: pctDe(usoImagens) }} />
        </div>
        <ul className="espaco-legenda">
          <li>
            <i className="espaco-arquivos" /> Arquivos <b className="num">{tamanhoLegivel(usoArquivos)}</b>
          </li>
          <li>
            <i className="espaco-imagens" /> Imagens dos pacientes <b className="num">{tamanhoLegivel(usoImagens)}</b>
          </li>
          <li>
            <i className="espaco-livre" /> Livre <b className="num">{tamanhoLegivel(livre)}</b>
          </li>
        </ul>
        <p className="discreto">
          Cada arquivo pode ter até <b>50 MB</b>, e o total é <b>1 GB</b> (plano gratuito do Supabase). Qualquer tipo de arquivo. Apagar aqui
          apaga também no Supabase e libera o espaço.
        </p>
      </section>

      <button className="soltar" data-ativo={arrastando} onClick={() => entrada.current?.click()}>
        <IconeDownload style={{ transform: 'rotate(180deg)' }} />
        <span>
          <strong>{arrastando ? 'Solte para enviar' : 'Toque para escolher arquivos'}</strong>
          <small>No computador, dá para arrastar e soltar aqui</small>
        </span>
      </button>

      {envios.length > 0 && (
        <div className="painel lista">
          {envios.map((e, i) => (
            <div key={i} className="linha-lista envio" data-estado={e.estado}>
              <span className="linha-principal">
                <strong>{e.nome}</strong>
                <span>
                  {tamanhoLegivel(e.bytes)} ·{' '}
                  {e.estado === 'esperando' ? 'na fila' : e.estado === 'enviando' ? 'enviando…' : e.estado === 'ok' ? 'enviado ✓' : `não subiu: ${e.erro}`}
                </span>
              </span>
            </div>
          ))}
          {envios.every((e) => e.estado === 'ok' || e.estado === 'erro') && (
            <button className="linha-lista" onClick={() => setEnvios([])}>
              <span className="linha-principal">
                <span>Limpar esta lista</span>
              </span>
            </button>
          )}
        </div>
      )}

      {dados && dados.lista.length > 4 && (
        <div className="busca">
          <IconeBusca />
          <input className="entrada" type="search" placeholder="Buscar pelo nome" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
      )}

      {erro != null && <Falha erro={erro} tentar={recarregar} />}
      {carregando && !dados && <Carregando linhas={3} />}

      {dados && dados.lista.length === 0 && (
        <div className="painel">
          <Vazio icone={<IconeDownload />} titulo="Nada guardado ainda">
            <p className="subtitulo">Envie PDFs, planilhas, fotos ou o que precisar, e baixe de qualquer computador.</p>
          </Vazio>
        </div>
      )}

      {lista.length > 0 && (
        <div className="painel lista">
          {lista.map((a) => (
            <div key={a.id} className="linha-lista arquivo">
              <button className="arquivo-abrir" onClick={() => void baixar(a)} aria-label={`Baixar ${a.nome}`}>
                <span className="arquivo-tipo">{rotuloTipo(a)}</span>
                <span className="linha-principal">
                  <strong>{a.nome}</strong>
                  <span>
                    {tamanhoLegivel(a.bytes)} · {dataCurta(a.criado_em)}
                  </span>
                </span>
              </button>
              <button className="botao botao-secundario botao-icone" onClick={() => void baixar(a)} aria-label={`Baixar ${a.nome}`}>
                <IconeDownload />
              </button>
              <button className="botao botao-fantasma botao-icone" onClick={() => setApagar(a)} aria-label={`Apagar ${a.nome}`}>
                <IconeLixo />
              </button>
            </div>
          ))}
        </div>
      )}

      <Folha aberta={apagar != null} aoFechar={() => setApagar(null)} titulo="Apagar arquivo?">
        <p className="subtitulo">
          <b>{apagar?.nome}</b> sai do site e do Supabase. Não dá para desfazer.
        </p>
        <div className="acoes">
          <button className="botao botao-perigo" onClick={() => void confirmarApagar()}>
            <IconeLixo /> Apagar de vez
          </button>
          <button className="botao botao-secundario" onClick={() => setApagar(null)}>
            Cancelar
          </button>
        </div>
      </Folha>
    </div>
  )
}
