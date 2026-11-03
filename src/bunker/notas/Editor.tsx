import { useEffect, useRef, useState, type ReactNode } from 'react'
import { higienizar } from './rico'

// Editor das Notas, no jeito das Notas do iPhone: barra fixa no alto com Título, negrito,
// itálico, sublinhado, riscado, marca-texto, listas e checklist dentro do próprio texto.

type Props = {
  html: string
  aoMudar: (html: string) => void
  aoSair?: () => void
  rotulo: string
}

function noSelecionado(): Node | null {
  const s = getSelection()
  return s && s.rangeCount ? s.getRangeAt(0).startContainer : null
}

function subirAte(no: Node | null, raiz: HTMLElement, teste: (el: HTMLElement) => boolean): HTMLElement | null {
  let atual: Node | null = no
  while (atual && atual !== raiz) {
    if (atual.nodeType === Node.ELEMENT_NODE && teste(atual as HTMLElement)) return atual as HTMLElement
    atual = atual.parentNode
  }
  return null
}

type Estado = { b: boolean; i: boolean; u: boolean; s: boolean; mark: boolean; bloco: string; lista: '' | 'ul' | 'ol' | 'check' }
const VAZIO: Estado = { b: false, i: false, u: false, s: false, mark: false, bloco: 'div', lista: '' }

/** Botão da barra: não tira o foco do texto (senão a seleção some antes do comando). */
function BotaoBarra({
  ativo,
  aoTocar,
  rotulo,
  children,
  largo,
}: {
  ativo?: boolean
  aoTocar: () => void
  rotulo: string
  children: ReactNode
  largo?: boolean
}) {
  return (
    <button
      type="button"
      className={`barra-botao${largo ? ' barra-botao-largo' : ''}`}
      aria-pressed={ativo}
      aria-label={rotulo}
      title={rotulo}
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      onClick={aoTocar}
    >
      {children}
    </button>
  )
}

export function EditorRico({ html, aoMudar, aoSair, rotulo }: Props) {
  const caixa = useRef<HTMLDivElement>(null)
  const [estado, setEstado] = useState<Estado>(VAZIO)
  const [vazio, setVazio] = useState(!html)

  // Conteúdo inicial: o editor é "não controlado" (o cursor não pula a cada tecla).
  useEffect(() => {
    if (caixa.current) caixa.current.innerHTML = html
    setVazio(!caixa.current?.textContent?.trim() && !caixa.current?.querySelector('li'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const avisarMudanca = () => {
    const el = caixa.current
    if (!el) return
    setVazio(!el.textContent?.trim() && !el.querySelector('li'))
    aoMudar(el.innerHTML)
  }

  const lerEstado = () => {
    const raiz = caixa.current
    if (!raiz) return
    const no = noSelecionado()
    if (!no || !raiz.contains(no)) return
    const ul = subirAte(no, raiz, (e) => e.tagName === 'UL' || e.tagName === 'OL')
    const bloco = subirAte(no, raiz, (e) => /^(H1|H2|DIV)$/.test(e.tagName))
    setEstado({
      b: document.queryCommandState('bold'),
      i: document.queryCommandState('italic'),
      u: document.queryCommandState('underline'),
      s: document.queryCommandState('strikeThrough'),
      mark: Boolean(subirAte(no, raiz, (e) => e.tagName === 'MARK')),
      bloco: bloco?.tagName.toLowerCase() ?? 'div',
      lista: !ul ? '' : ul.classList.contains('checklist') ? 'check' : ul.tagName === 'OL' ? 'ol' : 'ul',
    })
  }

  useEffect(() => {
    document.addEventListener('selectionchange', lerEstado)
    return () => document.removeEventListener('selectionchange', lerEstado)
  })

  const comando = (nome: string, valor?: string) => {
    caixa.current?.focus()
    document.execCommand(nome, false, valor)
    avisarMudanca()
    lerEstado()
  }

  const blocoDe = (tag: 'h1' | 'h2' | 'div') => comando('formatBlock', estado.bloco === tag ? 'div' : tag)

  const marcaTexto = () => {
    const raiz = caixa.current
    const sel = getSelection()
    if (!raiz || !sel || !sel.rangeCount) return
    const marca = subirAte(sel.anchorNode, raiz, (e) => e.tagName === 'MARK')
    if (marca) {
      // Já marcado: tira a marca e mantém o texto.
      const pai = marca.parentNode!
      while (marca.firstChild) pai.insertBefore(marca.firstChild, marca)
      pai.removeChild(marca)
    } else {
      const r = sel.getRangeAt(0)
      if (r.collapsed) return
      const m = document.createElement('mark')
      m.appendChild(r.extractContents())
      r.insertNode(m)
      sel.removeAllRanges()
      const novo = document.createRange()
      novo.selectNodeContents(m)
      sel.addRange(novo)
    }
    avisarMudanca()
    lerEstado()
  }

  const lista = (tipo: 'ul' | 'ol' | 'check') => {
    const raiz = caixa.current
    if (!raiz) return
    raiz.focus()
    const atual = subirAte(noSelecionado(), raiz, (e) => e.tagName === 'UL' || e.tagName === 'OL')
    const ehCheck = atual?.classList.contains('checklist')
    if (tipo === 'check') {
      if (atual && ehCheck) document.execCommand('insertUnorderedList')
      else if (atual?.tagName === 'UL') atual.className = 'checklist'
      else {
        if (atual?.tagName === 'OL') document.execCommand('insertOrderedList')
        document.execCommand('insertUnorderedList')
        const ul = subirAte(noSelecionado(), raiz, (e) => e.tagName === 'UL')
        if (ul) ul.className = 'checklist'
      }
    } else if (atual && ehCheck && tipo === 'ul') {
      atual.classList.remove('checklist')
      atual.querySelectorAll('li').forEach((li) => li.removeAttribute('data-feito'))
    } else {
      document.execCommand(tipo === 'ul' ? 'insertUnorderedList' : 'insertOrderedList')
    }
    avisarMudanca()
    lerEstado()
  }

  // Toque na caixinha da checklist (o espaço à esquerda do item) marca e desmarca.
  const tocarCaixinha = (e: React.PointerEvent<HTMLDivElement>) => {
    const li = (e.target as HTMLElement).closest('li')
    if (!li || !li.parentElement?.classList.contains('checklist')) return
    const x = e.clientX - li.getBoundingClientRect().left
    if (x > 34) return
    e.preventDefault()
    if (li.getAttribute('data-feito') === 'true') li.removeAttribute('data-feito')
    else li.setAttribute('data-feito', 'true')
    navigator.vibrate?.(15)
    avisarMudanca()
  }

  const aoTeclar = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.metaKey || e.ctrlKey) && ['b', 'i', 'u'].includes(e.key.toLowerCase())) {
      e.preventDefault()
      comando({ b: 'bold', i: 'italic', u: 'underline' }[e.key.toLowerCase() as 'b' | 'i' | 'u'])
      return
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      // Item novo da checklist nasce desmarcado (o navegador copiaria a marca do item de cima).
      requestAnimationFrame(() => {
        const li = subirAte(noSelecionado(), caixa.current!, (x) => x.tagName === 'LI')
        if (li && !li.textContent?.trim()) li.removeAttribute('data-feito')
        // Depois de um título, a linha nova volta a ser texto normal (como no iPhone).
        const titulo = subirAte(noSelecionado(), caixa.current!, (x) => x.tagName === 'H1' || x.tagName === 'H2')
        if (titulo && !titulo.textContent?.trim()) document.execCommand('formatBlock', false, 'div')
        avisarMudanca()
      })
    }
  }

  const colar = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault()
    const html = e.clipboardData.getData('text/html')
    if (html) document.execCommand('insertHTML', false, higienizar(html))
    else document.execCommand('insertText', false, e.clipboardData.getData('text/plain'))
    avisarMudanca()
  }

  return (
    <div className="editor">
      <div className="editor-barra" role="toolbar" aria-label="Formatação">
        <BotaoBarra ativo={estado.bloco === 'h1'} aoTocar={() => blocoDe('h1')} rotulo="Título" largo>
          Título
        </BotaoBarra>
        <BotaoBarra ativo={estado.bloco === 'h2'} aoTocar={() => blocoDe('h2')} rotulo="Subtítulo" largo>
          Sub
        </BotaoBarra>
        <span className="barra-divisor" />
        <BotaoBarra ativo={estado.b} aoTocar={() => comando('bold')} rotulo="Negrito">
          <b>B</b>
        </BotaoBarra>
        <BotaoBarra ativo={estado.i} aoTocar={() => comando('italic')} rotulo="Itálico">
          <i style={{ fontFamily: 'var(--fonte-titulo)' }}>I</i>
        </BotaoBarra>
        <BotaoBarra ativo={estado.u} aoTocar={() => comando('underline')} rotulo="Sublinhado">
          <u>U</u>
        </BotaoBarra>
        <BotaoBarra ativo={estado.s} aoTocar={() => comando('strikeThrough')} rotulo="Riscado">
          <s>S</s>
        </BotaoBarra>
        <BotaoBarra ativo={estado.mark} aoTocar={marcaTexto} rotulo="Marca-texto">
          <span className="barra-marca">A</span>
        </BotaoBarra>
        <span className="barra-divisor" />
        <BotaoBarra ativo={estado.lista === 'check'} aoTocar={() => lista('check')} rotulo="Checklist">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <circle cx="6" cy="7" r="2.6" />
            <path d="m4.8 7 .9.9 1.6-1.8" />
            <circle cx="6" cy="17" r="2.6" />
            <path d="M11 7h9M11 17h9" strokeLinecap="round" />
          </svg>
        </BotaoBarra>
        <BotaoBarra ativo={estado.lista === 'ul'} aoTocar={() => lista('ul')} rotulo="Lista com marcadores">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <circle cx="5.5" cy="7" r="1.2" fill="currentColor" />
            <circle cx="5.5" cy="12" r="1.2" fill="currentColor" />
            <circle cx="5.5" cy="17" r="1.2" fill="currentColor" />
            <path d="M10 7h10M10 12h10M10 17h10" strokeLinecap="round" />
          </svg>
        </BotaoBarra>
        <BotaoBarra ativo={estado.lista === 'ol'} aoTocar={() => lista('ol')} rotulo="Lista numerada">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M4.5 5.5h1.3v4M4.3 9.5h3M4.4 14.6c.3-.7 2.7-.9 2.7.5 0 1.1-2.8 2.1-2.8 3.4h3" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M11 7.5h9M11 16.5h9" strokeLinecap="round" />
          </svg>
        </BotaoBarra>
      </div>
      <div
        ref={caixa}
        className="editor-texto"
        data-vazio={vazio}
        data-dica="Escreva aqui. Fica salvo sozinho."
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={rotulo}
        spellCheck
        autoCapitalize="sentences"
        onInput={avisarMudanca}
        onKeyDown={aoTeclar}
        onPaste={colar}
        onPointerDown={tocarCaixinha}
        onBlur={aoSair}
      />
    </div>
  )
}
