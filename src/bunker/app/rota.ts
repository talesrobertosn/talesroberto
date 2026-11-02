import { useEffect, useState } from 'react'

// Rotas por hash (/bunker/#/treino): o GitHub Pages é estático e não reescreve caminhos,
// então o F5 em qualquer tela continua funcionando sem truques de 404.

export const rota = (r: string) => `#${r}`

const atual = () => (location.hash.replace(/^#/, '') || '/').split('?')[0]

export function useRota() {
  const [r, setR] = useState(atual)
  useEffect(() => {
    const mudou = () => {
      setR(atual())
      window.scrollTo({ top: 0 })
    }
    addEventListener('hashchange', mudou)
    return () => removeEventListener('hashchange', mudou)
  }, [])
  return r
}

export const ir = (r: string) => {
  location.hash = r
}

/** "/treino/exercicio/abc" casado com "/treino/exercicio/:id" → { id: 'abc' }. */
export function casar(padrao: string, caminho: string): Record<string, string> | null {
  const a = padrao.split('/')
  const b = caminho.split('/')
  if (a.length !== b.length) return null
  const out: Record<string, string> = {}
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) out[a[i].slice(1)] = decodeURIComponent(b[i])
    else if (a[i] !== b[i]) return null
  }
  return out
}
