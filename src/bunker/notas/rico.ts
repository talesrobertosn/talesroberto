// Texto rico das Notas: guardado como HTML enxuto e sempre higienizado (só as marcações que o
// editor usa). Notas antigas em texto puro ou em lista "[ ] item" são convertidas ao abrir.

const BLOCOS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'UL', 'OL', 'LI', 'BR'])
const EM_LINHA: Record<string, string> = {
  B: 'b',
  STRONG: 'b',
  I: 'i',
  EM: 'i',
  U: 'u',
  S: 's',
  STRIKE: 's',
  DEL: 's',
  MARK: 'mark',
}

const escapar = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export const ehHtml = (conteudo: string) => /^\s*</.test(conteudo)

/** Converte o que estiver guardado (texto puro, lista antiga ou HTML) em HTML limpo para o editor. */
export function paraHtml(conteudo: string, tipo: 'texto' | 'lista'): string {
  if (!conteudo.trim()) return tipo === 'lista' ? '<ul class="checklist"><li><br></li></ul>' : ''
  if (ehHtml(conteudo)) return higienizar(conteudo)
  const linhas = conteudo.split('\n')
  if (tipo === 'lista' || linhas.every((l) => !l.trim() || /^\s*(?:[-*•]\s*)?\[( |x|X)\]/.test(l))) {
    const itens = linhas
      .filter((l) => l.trim())
      .map((l) => {
        const m = l.match(/^\s*(?:[-*•]\s*)?\[( |x|X)\]\s?(.*)$/)
        const feito = Boolean(m && m[1] !== ' ')
        const texto = m ? m[2] : l.replace(/^\s*[-*•]\s+/, '')
        return `<li${feito ? ' data-feito="true"' : ''}>${escapar(texto) || '<br>'}</li>`
      })
    return `<ul class="checklist">${itens.join('')}</ul>`
  }
  return linhas.map((l) => `<div>${escapar(l) || '<br>'}</div>`).join('')
}

/** Mantém só as marcações do editor; o resto vira texto. Protege contra o que vier colado. */
export function higienizar(html: string): string {
  const molde = document.createElement('template')
  molde.innerHTML = html
  const saida = document.createElement('div')
  copiarLimpo(molde.content, saida)
  return saida.innerHTML
}

function copiarLimpo(origem: Node, destino: Node) {
  origem.childNodes.forEach((no) => {
    if (no.nodeType === Node.TEXT_NODE) {
      destino.appendChild(document.createTextNode(no.textContent ?? ''))
      return
    }
    if (no.nodeType !== Node.ELEMENT_NODE) return
    const el = no as HTMLElement
    const tag = el.tagName
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEMPLATE') return
    let novo: HTMLElement | null = null
    if (EM_LINHA[tag]) novo = document.createElement(EM_LINHA[tag])
    else if (BLOCOS.has(tag)) novo = document.createElement(tag === 'P' ? 'div' : tag.toLowerCase())
    // Negrito/itálico vindos de outros apps como <span style="font-weight:bold">.
    else if (tag === 'SPAN') {
      const s = el.style
      if (s.fontWeight === 'bold' || Number(s.fontWeight) >= 600) novo = document.createElement('b')
      else if (s.fontStyle === 'italic') novo = document.createElement('i')
      else if (s.backgroundColor && s.backgroundColor !== 'transparent') novo = document.createElement('mark')
    }
    if (!novo) {
      // Etiqueta desconhecida (a, span, font…): fica só o conteúdo.
      copiarLimpo(el, destino)
      return
    }
    if (novo.tagName === 'UL' && el.classList.contains('checklist')) novo.className = 'checklist'
    if (novo.tagName === 'LI' && el.getAttribute('data-feito') === 'true') novo.setAttribute('data-feito', 'true')
    copiarLimpo(el, novo)
    destino.appendChild(novo)
  })
}

/** Texto puro para copiar e colar em qualquer lugar (WhatsApp, e-mail): checklist vira ☐/☑. */
export function paraTextoPuro(html: string): string {
  const molde = document.createElement('div')
  molde.innerHTML = html
  const linhas: string[] = []
  const andar = (no: Node, prefixo = '') => {
    no.childNodes.forEach((filho) => {
      if (filho.nodeType === Node.TEXT_NODE) {
        if (linhas.length === 0) linhas.push('')
        linhas[linhas.length - 1] += filho.textContent ?? ''
        return
      }
      if (filho.nodeType !== Node.ELEMENT_NODE) return
      const el = filho as HTMLElement
      const tag = el.tagName
      if (tag === 'BR') return void linhas.push('')
      if (tag === 'UL' || tag === 'OL') {
        let n = 0
        el.childNodes.forEach((li) => {
          if ((li as HTMLElement).tagName !== 'LI') return
          n++
          const marca = el.classList.contains('checklist')
            ? (li as HTMLElement).getAttribute('data-feito') === 'true'
              ? '☑ '
              : '☐ '
            : tag === 'OL'
              ? `${n}. `
              : '• '
          linhas.push(prefixo + marca)
          andar(li, prefixo + '  ')
        })
        linhas.push('')
        return
      }
      if (tag === 'DIV' || tag === 'H1' || tag === 'H2' || tag === 'H3') {
        linhas.push('')
        andar(el, prefixo)
        return
      }
      andar(el, prefixo)
    })
  }
  andar(molde)
  return linhas
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Resumo de uma linha para a lista de abas e buscas. */
export const resumo = (html: string) => paraTextoPuro(html).split('\n').find((l) => l.trim()) ?? ''
