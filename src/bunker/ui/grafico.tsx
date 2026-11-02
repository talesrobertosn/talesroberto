import { useEffect, useId, useMemo, useRef, useState } from 'react'

export type Ponto = { x: string; y: number; rotulo?: string }

/** Gráfico de linha em SVG: leve, nítido e no idioma visual do bunker. */
export function GraficoLinha({
  pontos,
  unidade,
  altura = 180,
  faixa,
  formatar = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 }),
}: {
  pontos: Ponto[]
  unidade: string
  altura?: number
  /** Faixa-alvo sombreada (ex.: ritmo de ganho de peso). Um par de valores por ponto. */
  faixa?: { min: number; max: number }[]
  formatar?: (n: number) => string
}) {
  const id = useId().replace(/:/g, '')
  const [ativo, setAtivo] = useState<number | null>(null)
  // A largura do viewBox acompanha a do contêiner: os textos dos eixos ficam sempre em 11 px reais.
  const caixa = useRef<HTMLDivElement>(null)
  const [L, setL] = useState(640)
  useEffect(() => {
    const el = caixa.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setL(Math.max(240, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const M = { t: 12, r: 12, b: 26, l: 44 }

  const g = useMemo(() => {
    if (pontos.length === 0) return null
    const ys = pontos.map((p) => p.y).concat(faixa?.flatMap((f) => [f.min, f.max]) ?? [])
    let min = Math.min(...ys)
    let max = Math.max(...ys)
    if (min === max) {
      min -= 1
      max += 1
    }
    const folga = (max - min) * 0.12
    min -= folga
    max += folga
    const w = L - M.l - M.r
    const h = altura - M.t - M.b
    const x = (i: number) => M.l + (pontos.length === 1 ? w / 2 : (i / (pontos.length - 1)) * w)
    const y = (v: number) => M.t + h - ((v - min) / (max - min)) * h
    const linha = pontos.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join('')
    const area = `${linha}L${x(pontos.length - 1).toFixed(1)},${M.t + h}L${x(0).toFixed(1)},${M.t + h}Z`
    const marcas = [0, 0.5, 1].map((t) => min + folga + t * (max - min - 2 * folga))
    const faixaPath = faixa
      ? faixa.map((f, i) => `${i ? 'L' : 'M'}${x(i)},${y(f.max)}`).join('') +
        [...faixa].reverse().map((f, j) => `L${x(faixa.length - 1 - j)},${y(f.min)}`).join('') +
        'Z'
      : null
    return { x, y, linha, area, marcas, faixaPath, h }
  }, [pontos, faixa, altura, L])

  if (!g) return null
  const rotulosX = pontos.length <= 6 ? pontos.map((_, i) => i) : [0, Math.floor((pontos.length - 1) / 2), pontos.length - 1]
  const atual = ativo != null ? pontos[ativo] : pontos[pontos.length - 1]

  return (
    <div className="pilha" ref={caixa}>
      <p className="grafico-dica" aria-live="polite">
        <strong>
          {formatar(atual.y)} {unidade}
        </strong>{' '}
        · {atual.rotulo ?? atual.x}
      </p>
      <svg
        className="grafico"
        viewBox={`0 0 ${L} ${altura}`}
        role="img"
        aria-label={`Gráfico de ${unidade}: de ${formatar(pontos[0].y)} a ${formatar(pontos[pontos.length - 1].y)}`}
        onPointerLeave={() => setAtivo(null)}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const px = ((e.clientX - r.left) / r.width) * L
          let melhor = 0
          pontos.forEach((_, i) => {
            if (Math.abs(g.x(i) - px) < Math.abs(g.x(melhor) - px)) melhor = i
          })
          setAtivo(melhor)
        }}
      >
        <defs>
          <linearGradient id={`grad-${id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--verde)" stopOpacity="0.18" />
            <stop offset="100%" stopColor="var(--verde)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {g.marcas.map((v) => (
          <g key={v}>
            <line className="eixo" x1={M.l} x2={L - M.r} y1={g.y(v)} y2={g.y(v)} strokeDasharray="2 4" />
            <text className="eixo-texto" x={M.l - 8} y={g.y(v) + 4} textAnchor="end">
              {formatar(v)}
            </text>
          </g>
        ))}
        {g.faixaPath && <path className="faixa-meta" d={g.faixaPath} />}
        <path d={g.area} fill={`url(#grad-${id})`} />
        <path className="linha-serie" d={g.linha} />
        {pontos.map((p, i) => (
          <circle
            key={p.x + i}
            className="ponto"
            cx={g.x(i)}
            cy={g.y(p.y)}
            r={ativo === i ? 5.5 : pontos.length > 24 ? 0 : 3.5}
          />
        ))}
        {ativo != null && <line className="eixo" x1={g.x(ativo)} x2={g.x(ativo)} y1={M.t} y2={M.t + g.h} />}
        {rotulosX.map((i) => (
          <text
            key={i}
            className="eixo-texto"
            x={g.x(i)}
            y={altura - 6}
            textAnchor={i === 0 && pontos.length > 1 ? 'start' : i === pontos.length - 1 && pontos.length > 1 ? 'end' : 'middle'}
          >
            {pontos[i].x}
          </text>
        ))}
      </svg>
    </div>
  )
}
