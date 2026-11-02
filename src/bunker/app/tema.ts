export type Tema = 'auto' | 'claro' | 'escuro'

const CHAVE = 'bunker-tema'

export function temaSalvo(): Tema {
  try {
    const t = localStorage.getItem(CHAVE)
    return t === 'claro' || t === 'escuro' ? t : 'auto'
  } catch {
    return 'auto'
  }
}

export function aplicarTema(t: Tema) {
  if (t === 'auto') document.documentElement.removeAttribute('data-tema')
  else document.documentElement.setAttribute('data-tema', t)
  try {
    localStorage.setItem(CHAVE, t)
  } catch {
    // Navegação privada: o tema vale só nesta visita.
  }
}
