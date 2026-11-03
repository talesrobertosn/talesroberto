import { useEffect, useRef, useState, type ReactNode } from 'react'

// Caixa de envio: tocar para escolher, arrastar e soltar, Ctrl+V / ⌘+V, ou o botão "Colar"
// (no iPhone, cola a imagem copiada de outro app, como o WhatsApp ou a Fotos).

const doisDigitos = (n: number) => String(n).padStart(2, '0')

/** Dá nome a uma imagem colada (o que vem da área de transferência costuma chegar como "image.png"). */
function nomear(arquivo: File, indice: number): File {
  if (arquivo.name && arquivo.name !== 'image.png' && arquivo.name !== 'image.jpeg') return arquivo
  const d = new Date()
  const ext = arquivo.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png'
  const nome = `colado-${d.getFullYear()}${doisDigitos(d.getMonth() + 1)}${doisDigitos(d.getDate())}-${doisDigitos(d.getHours())}${doisDigitos(d.getMinutes())}${doisDigitos(d.getSeconds())}${indice ? `-${indice}` : ''}.${ext}`
  return new File([arquivo], nome, { type: arquivo.type })
}

function aceita(arquivo: File, aceitar: string) {
  if (aceitar === '*') return true
  return aceitar.split(',').some((regra) => {
    const r = regra.trim()
    if (r.endsWith('/*')) return arquivo.type.startsWith(r.slice(0, -1))
    if (r.startsWith('.')) return arquivo.name.toLowerCase().endsWith(r)
    return arquivo.type === r
  })
}

/** Lê arquivos de um evento de colar (Ctrl+V). */
export function arquivosDoColar(e: ClipboardEvent): File[] {
  const lista: File[] = []
  for (const item of e.clipboardData?.items ?? []) {
    if (item.kind === 'file') {
      const f = item.getAsFile()
      if (f) lista.push(f)
    }
  }
  return lista.map(nomear)
}

/** Botão "Colar": pede ao navegador o que está copiado (o iPhone mostra o balãozinho "Colar"). */
async function lerAreaDeTransferencia(): Promise<File[]> {
  if (!navigator.clipboard?.read) throw new Error('Este navegador não deixa colar por botão. Use Ctrl+V ou ⌘+V.')
  const itens = await navigator.clipboard.read()
  const lista: File[] = []
  for (const item of itens) {
    const tipo = item.types.find((t) => t.startsWith('image/') || t === 'application/pdf')
    if (!tipo) continue
    const blob = await item.getType(tipo)
    lista.push(new File([blob], 'image.png', { type: tipo }))
  }
  if (lista.length === 0) throw new Error('Nada de imagem copiada. Copie a imagem e toque em Colar de novo.')
  return lista.map(nomear)
}

export function CaixaArquivos({
  aoArquivos,
  aceitar = 'image/*,application/pdf',
  titulo = 'Arraste, cole ou toque para escolher',
  detalhe,
  ouvirColar = true,
  compacta = false,
  icone,
}: {
  aoArquivos: (arquivos: File[]) => void
  /** Tipos aceitos, como no <input accept>. '*' aceita qualquer arquivo. */
  aceitar?: string
  titulo?: string
  detalhe?: ReactNode
  /** Recebe Ctrl+V da página inteira enquanto a caixa estiver na tela. */
  ouvirColar?: boolean
  compacta?: boolean
  icone?: ReactNode
}) {
  const entrada = useRef<HTMLInputElement>(null)
  const [arrastando, setArrastando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const entregar = useRef(aoArquivos)
  entregar.current = aoArquivos

  const receber = (fs: File[]) => {
    const bons = fs.filter((f) => aceita(f, aceitar))
    setAviso(bons.length < fs.length ? 'Alguns arquivos não são do tipo aceito aqui e ficaram de fora.' : null)
    if (bons.length) entregar.current(bons)
  }

  useEffect(() => {
    if (!ouvirColar) return
    const colar = (e: ClipboardEvent) => {
      // Colando texto num campo, deixa o campo receber normalmente.
      const fs = arquivosDoColar(e)
      if (fs.length === 0) return
      e.preventDefault()
      receber(fs)
    }
    document.addEventListener('paste', colar)
    return () => document.removeEventListener('paste', colar)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouvirColar, aceitar])

  const teclaColar = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘+V' : 'Ctrl+V'

  return (
    <div
      className="caixa-arquivos"
      data-arrastando={arrastando}
      data-compacta={compacta}
      onDragOver={(e) => {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
        setArrastando(true)
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setArrastando(false)}
      onDrop={(e) => {
        e.preventDefault()
        setArrastando(false)
        receber([...e.dataTransfer.files])
      }}
    >
      <button type="button" className="caixa-arquivos-alvo" onClick={() => entrada.current?.click()}>
        {icone ?? (
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14" />
          </svg>
        )}
        <span>
          <strong>{arrastando ? 'Solte aqui' : titulo}</strong>
          <small>{detalhe ?? `Toque para escolher · arraste e solte · ${teclaColar} para colar`}</small>
        </span>
      </button>
      <button
        type="button"
        className="botao botao-secundario botao-pequeno caixa-arquivos-colar"
        onClick={async () => {
          try {
            receber(await lerAreaDeTransferencia())
          } catch (err) {
            setAviso((err as Error).message)
          }
        }}
      >
        Colar
      </button>
      <input
        ref={entrada}
        type="file"
        accept={aceitar === '*' ? undefined : aceitar}
        multiple
        hidden
        onChange={(e) => {
          const fs = [...(e.target.files ?? [])]
          e.target.value = ''
          receber(fs)
        }}
      />
      {aviso && <p className="caixa-arquivos-aviso">{aviso}</p>}
    </div>
  )
}
