// Utilidades dos pacientes: idade, pós-operatório, telefone, busca e preparo das imagens.

import type { EnvioArquivo, TipoEvolucao } from '../dados/tipos'

const dia = (iso: string) => new Date(iso + 'T12:00:00')

export function idade(nascimento: string | null): number | null {
  if (!nascimento) return null
  const n = dia(nascimento)
  const h = new Date()
  let a = h.getFullYear() - n.getFullYear()
  if (h.getMonth() < n.getMonth() || (h.getMonth() === n.getMonth() && h.getDate() < n.getDate())) a--
  return a >= 0 && a < 130 ? a : null
}

export const dataBr = (iso: string | null) => (iso ? dia(iso).toLocaleDateString('pt-BR') : '')

/** Dias desde uma data AAAA-MM-DD, no fuso do aparelho. */
export function diasDesde(iso: string): number {
  const h = new Date()
  const zero = new Date(h.getFullYear(), h.getMonth(), h.getDate(), 12).getTime()
  return Math.round((zero - dia(iso).getTime()) / 86_400_000)
}

/** "PO 9 dias", "PO 6 sem", "PO 5 meses", "PO 2 anos". Cirurgia marcada para o futuro: "cirurgia em 3 dias". */
export function posOperatorio(cirurgia: string | null): string | null {
  if (!cirurgia) return null
  const d = diasDesde(cirurgia)
  if (d < 0) return d === -1 ? 'cirurgia amanhã' : `cirurgia em ${-d} dias`
  if (d === 0) return 'operado hoje'
  if (d < 14) return `PO ${d} ${d === 1 ? 'dia' : 'dias'}`
  if (d < 91) return `PO ${Math.floor(d / 7)} sem`
  if (d < 730) return `PO ${Math.floor(d / 30.44)} meses`
  return `PO ${Math.floor(d / 365.25)} anos`
}

export const soDigitos = (t: string | null) => (t ?? '').replace(/\D/g, '')

/** Link do WhatsApp: acrescenta o 55 quando o número parece brasileiro sem DDI. */
export function linkWhatsapp(telefone: string | null): string | null {
  let d = soDigitos(telefone)
  if (d.length < 10) return null
  if (d.length <= 11) d = '55' + d
  return `https://wa.me/${d}`
}

/** "Fábio" encontra "fabio"; telefone e documento por dígitos. */
export const normalizar = (t: string | null | undefined) =>
  (t ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

export const TIPOS: { valor: TipoEvolucao; rotulo: string }[] = [
  { valor: 'evolucao', rotulo: 'Evolução' },
  { valor: 'consulta', rotulo: 'Consulta' },
  { valor: 'cirurgia', rotulo: 'Cirurgia' },
  { valor: 'retorno', rotulo: 'Retorno' },
  { valor: 'raio-x', rotulo: 'Raio-x' },
]

export const rotuloTipo = (t: TipoEvolucao) => TIPOS.find((x) => x.valor === t)?.rotulo ?? t

// ── Imagens ──────────────────────────────────────────────────────────────
// A foto do iPhone (3–6 MB) é reduzida no aparelho antes de subir: o lado maior fica com até
// 2560 px (o suficiente para ler um raio-x com zoom) e a miniatura com 480 px.

const LADO_MAXIMO = 2560
const LADO_MINIATURA = 480

async function carregarBitmap(arquivo: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(arquivo, { imageOrientation: 'from-image' } as ImageBitmapOptions)
    } catch {
      /* alguns formatos só abrem pela <img> */
    }
  }
  const url = URL.createObjectURL(arquivo)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return img
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

function desenhar(fonte: ImageBitmap | HTMLImageElement, ladoMaximo: number, qualidade: number) {
  const w = 'naturalWidth' in fonte ? fonte.naturalWidth : fonte.width
  const h = 'naturalHeight' in fonte ? fonte.naturalHeight : fonte.height
  const escala = Math.min(1, ladoMaximo / Math.max(w, h))
  const largura = Math.max(1, Math.round(w * escala))
  const altura = Math.max(1, Math.round(h * escala))
  const c = document.createElement('canvas')
  c.width = largura
  c.height = altura
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(fonte, 0, 0, largura, altura)
  return new Promise<{ blob: Blob; largura: number; altura: number }>((ok, falha) =>
    c.toBlob((b) => (b ? ok({ blob: b, largura, altura }) : falha(new Error('Não foi possível ler a imagem.'))), 'image/jpeg', qualidade),
  )
}

export async function prepararArquivo(arquivo: File): Promise<EnvioArquivo> {
  if (arquivo.type === 'application/pdf') {
    return { principal: arquivo, miniatura: null, tipo: 'application/pdf', largura: null, altura: null }
  }
  const fonte = await carregarBitmap(arquivo)
  const principal = await desenhar(fonte, LADO_MAXIMO, 0.86)
  const miniatura = await desenhar(fonte, LADO_MINIATURA, 0.78)
  if ('close' in fonte) fonte.close()
  return { principal: principal.blob, miniatura: miniatura.blob, tipo: 'image/jpeg', largura: principal.largura, altura: principal.altura }
}
