// Formatação em pt-BR. Datas do banco chegam em ISO (UTC); exibimos no fuso do aparelho.

const kgFmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
const int = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })

export const kg = (n: number | null | undefined) => (n == null ? '—' : kgFmt.format(n))
export const inteiro = (n: number | null | undefined) => (n == null ? '—' : int.format(n))

export const dataCurta = (iso: string) =>
  new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** "Segunda-feira, 2 de novembro" — só a primeira letra em maiúscula, como em português. */
export const dataLonga = (iso: string) =>
  maiuscula(
    new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }),
  )

export const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

/** "hoje", "ontem", "há 3 dias" ou a data. */
export function quando(iso: string): string {
  const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso)
  const hoje = new Date()
  const zero = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const dias = Math.round((zero(hoje) - zero(d)) / 86_400_000)
  if (dias === 0) return 'hoje'
  if (dias === 1) return 'ontem'
  if (dias < 7) return `há ${dias} dias`
  return dataCurta(iso)
}

export const minutosSegundos = (s: number) => {
  const neg = s < 0
  const a = Math.abs(Math.round(s))
  return `${neg ? '−' : ''}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`
}

export const duracao = (ms: number) => {
  const min = Math.round(ms / 60_000)
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`
}

/** Data local AAAA-MM-DD (não UTC), para campos de data. */
export const hojeLocal = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function saudacao(d = new Date()) {
  const h = d.getHours()
  return h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

/** Texto para leitores de tela e títulos: "1 × 4–6 + 2 × 6–8". */
export const faixa = (min: number, max: number) => (min === max ? `${min}` : `${min}–${max}`)
