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

/** Link do WhatsApp: acrescenta o 55 quando o número parece brasileiro sem DDI; `texto` já vem escrito. */
export function linkWhatsapp(telefone: string | null, texto?: string): string | null {
  let d = soDigitos(telefone)
  if (d.length < 10) return null
  if (d.length <= 11) d = '55' + d
  return `https://wa.me/${d}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`
}

// ── Aniversários ─────────────────────────────────────────────────────────

/** Dias até o próximo aniversário (0 = hoje). 29/02 comemora em 28/02 nos anos comuns. */
export function diasParaAniversario(nascimento: string | null): number | null {
  if (!nascimento) return null
  const [, m, d] = nascimento.split('-').map(Number)
  const h = new Date()
  const hoje = new Date(h.getFullYear(), h.getMonth(), h.getDate())
  const naData = (ano: number) => {
    const ehBissexto = (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0
    return new Date(ano, m - 1, m === 2 && d === 29 && !ehBissexto ? 28 : d)
  }
  let alvo = naData(hoje.getFullYear())
  if (alvo < hoje) alvo = naData(hoje.getFullYear() + 1)
  return Math.round((alvo.getTime() - hoje.getTime()) / 86_400_000)
}

/** "hoje", "amanhã", "em 3 dias", "12/11" */
export function quandoAniversario(nascimento: string | null): string | null {
  const dias = diasParaAniversario(nascimento)
  if (dias == null) return null
  if (dias === 0) return 'hoje'
  if (dias === 1) return 'amanhã'
  if (dias <= 7) return `em ${dias} dias`
  const [, m, d] = nascimento!.split('-')
  return `${d}/${m}`
}

export const primeiroNome = (nome: string) => {
  const p = nome.trim().split(/\s+/)[0] ?? ''
  return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()
}

/** Mensagem de parabéns, gentil e formal, assinada pelo Dr. Tales. */
export function mensagemParabens(nome: string) {
  return [
    `Olá, ${primeiroNome(nome)}! Tudo bem?`,
    '',
    'Hoje é o seu aniversário e eu não podia deixar de lembrar de você. Desejo de coração um novo ano de vida com muita saúde, alegria, conquistas e momentos especiais ao lado de quem você ama.',
    '',
    'Conte sempre comigo. Feliz aniversário! 🎉',
    '',
    'Um grande abraço,',
    'Dr. Tales Roberto',
  ].join('\n')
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
// O arquivo vai para o banco EXATAMENTE como saiu do celular: mesma resolução, mesmos bytes,
// sem recompressão (Tales, 03/11/2026: raio-x tem que ficar inteiro). Só a miniatura da linha
// do tempo é uma cópia pequena, para a ficha abrir rápido.

const LADO_MINIATURA = 480
/** Limite do bucket "pacientes" (25 MB). Foto do iPhone tem 2–8 MB. */
export const TAMANHO_MAXIMO = 25 * 1024 * 1024

const TIPOS_POR_EXTENSAO: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  pdf: 'application/pdf',
}

/** Tipo do arquivo: o informado pelo navegador ou, se vier vazio, o da extensão. */
export function tipoDoArquivo(arquivo: File): string {
  if (arquivo.type) return arquivo.type
  const ext = arquivo.name.split('.').pop()?.toLowerCase() ?? ''
  return TIPOS_POR_EXTENSAO[ext] ?? 'application/octet-stream'
}

export const extensaoDoTipo = (tipo: string) =>
  Object.entries(TIPOS_POR_EXTENSAO).find(([, t]) => t === tipo)?.[0].replace('jpeg', 'jpg') ?? 'bin'

export function tamanhoLegivel(bytes: number | null) {
  if (bytes == null) return ''
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}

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

function miniatura(fonte: ImageBitmap | HTMLImageElement) {
  const w = 'naturalWidth' in fonte ? fonte.naturalWidth : fonte.width
  const h = 'naturalHeight' in fonte ? fonte.naturalHeight : fonte.height
  const escala = Math.min(1, LADO_MINIATURA / Math.max(w, h))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w * escala))
  c.height = Math.max(1, Math.round(h * escala))
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(fonte, 0, 0, c.width, c.height)
  return new Promise<{ blob: Blob | null; largura: number; altura: number }>((ok) =>
    c.toBlob((b) => ok({ blob: b, largura: w, altura: h }), 'image/jpeg', 0.8),
  )
}

export async function prepararArquivo(arquivo: File): Promise<EnvioArquivo> {
  const tipo = tipoDoArquivo(arquivo)
  if (arquivo.size > TAMANHO_MAXIMO)
    throw new Error(`${arquivo.name} tem ${tamanhoLegivel(arquivo.size)}; o limite é ${tamanhoLegivel(TAMANHO_MAXIMO)}.`)
  const base = { principal: arquivo as Blob, tipo, miniatura: null, largura: null, altura: null }
  if (!tipo.startsWith('image/')) return base
  // A miniatura é opcional: se o navegador não abrir o formato (ex.: HEIC fora do Safari), o original sobe mesmo assim.
  try {
    const fonte = await carregarBitmap(arquivo)
    const m = await miniatura(fonte)
    if ('close' in fonte) fonte.close()
    return { ...base, miniatura: m.blob, largura: m.largura, altura: m.altura }
  } catch {
    return base
  }
}

// ── Hospitais já usados: o nome sugere a cidade na próxima vez ───────────

const CHAVE_HOSPITAIS = 'bunker-hospitais'
export const CIDADE_PADRAO = 'Curitiba'

export function hospitaisConhecidos(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_HOSPITAIS) ?? '{}') as Record<string, string>
  } catch {
    return {}
  }
}

export function lembrarHospital(hospital: string | null, cidade: string | null) {
  if (!hospital?.trim()) return
  try {
    const mapa = hospitaisConhecidos()
    mapa[hospital.trim()] = cidade?.trim() || CIDADE_PADRAO
    localStorage.setItem(CHAVE_HOSPITAIS, JSON.stringify(mapa))
  } catch {
    /* sem armazenamento local */
  }
}

/** Cidade de um hospital já usado (ignora maiúsculas e acentos). */
export function cidadeDoHospital(hospital: string): string | null {
  const alvo = normalizar(hospital.trim())
  const achado = Object.entries(hospitaisConhecidos()).find(([h]) => normalizar(h) === alvo)
  return achado?.[1] ?? null
}

/** "Hospital X · Curitiba · Atend. 12345" */
export function linhaAtendimento(e: { hospital: string | null; cidade: string | null; codigo_atendimento: string | null }) {
  return [e.hospital, e.hospital || e.codigo_atendimento ? e.cidade : null, e.codigo_atendimento && `Atend. ${e.codigo_atendimento}`]
    .filter(Boolean)
    .join(' · ')
}

// ── Máscaras de formulário ───────────────────────────────────────────────

/** dd/mm/aaaa enquanto digita (teclado numérico) ↔ AAAA-MM-DD no banco. */
export function mascaraData(t: string) {
  const d = t.replace(/\D/g, '').slice(0, 8)
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/')
}
export function dataParaBanco(t: string): string | null | 'invalida' {
  if (!t.trim()) return null
  const m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!m) return 'invalida'
  const [, dd, mm, aaaa] = m
  const iso = `${aaaa}-${mm}-${dd}`
  const d = new Date(iso + 'T12:00:00')
  if (Number.isNaN(d.getTime()) || d.getDate() !== Number(dd) || d.getMonth() + 1 !== Number(mm)) return 'invalida'
  return iso
}
export const dataParaTela = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '')

export function mascaraTelefone(t: string) {
  const d = t.replace(/\D/g, '').slice(0, 13)
  if (d.length > 11) return '+' + d // com DDI: deixa como veio
  if (d.length <= 2) return d.length ? `(${d}` : ''
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}


// ── Etiquetas das radiografias ───────────────────────────────────────────

export const ETIQUETAS_IMAGEM = ['Pré-op', 'Pós-op', 'Retorno', 'Controle'] as const

/** "PO 9 dias" até 2 semanas; depois "PO 6 sem"; depois de ~3 meses, "PO 5 meses". */
export function poEntre(cirurgia: string, data: string): string {
  const d = Math.round((new Date(data + 'T12:00:00').getTime() - new Date(cirurgia + 'T12:00:00').getTime()) / 86_400_000)
  if (d <= 0) return 'PO 0'
  if (d < 14) return `PO ${d} ${d === 1 ? 'dia' : 'dias'}`
  if (d < 91) return `PO ${Math.floor(d / 7)} sem`
  return `PO ${Math.floor(d / 30.44)} meses`
}

/**
 * Etiqueta automática de retorno: "2º retorno · PO 6 sem". O número conta os retornos depois da
 * cirurgia mais recente anterior à data; as semanas vão da cirurgia até a data do retorno.
 */
export function rotuloRetorno(
  evolucoes: { id: string; tipo: string; data: string }[],
  data: string,
  excetoId?: string,
): string {
  const cirurgia = evolucoes
    .filter((e) => e.tipo === 'cirurgia' && e.data <= data)
    .map((e) => e.data)
    .sort()
    .at(-1)
  if (!cirurgia || cirurgia === data) return 'Retorno'
  const n =
    evolucoes.filter((e) => e.tipo === 'retorno' && e.id !== excetoId && e.data > cirurgia && e.data < data).length + 1
  return `${n}º retorno · ${poEntre(cirurgia, data)}`
}

/** A etiqueta guardada é de retorno? ("Retorno" ou "3º retorno · PO 8 sem") */
export const ehEtiquetaRetorno = (t: string | null | undefined) => Boolean(t && /retorno/i.test(t))
