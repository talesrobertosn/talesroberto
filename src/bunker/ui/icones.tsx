// Ícones de traço fino desenhados para o bunker (24×24, currentColor).
import type { SVGProps } from 'react'

const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const

type P = SVGProps<SVGSVGElement>

export const IconeInicio = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />
  </svg>
)
export const IconeTreino = (p: P) => (
  <svg {...base} {...p}>
    <path d="M6.5 8v8M17.5 8v8M3.5 10v4M20.5 10v4M6.5 12h11" />
  </svg>
)
export const IconeCorpo = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 19h16M6 19l2-9h8l2 9M9.5 10V8a2.5 2.5 0 0 1 5 0v2" />
    <path d="M12 13v3" />
  </svg>
)
export const IconeDiario = (p: P) => (
  <svg {...base} {...p}>
    <path d="M6 4h10.5A1.5 1.5 0 0 1 18 5.5V20H7.5A1.5 1.5 0 0 1 6 18.5z" />
    <path d="M6 17.5A1.5 1.5 0 0 1 7.5 16H18M9.5 8h5M9.5 11h3.5" />
  </svg>
)
export const IconeAjustes = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="2.6" />
    <path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 0 0-2.1-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2.1 1.2l-2.3-.9-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-.9a7 7 0 0 0 2.1 1.2L10 21h4l.5-2.6a7 7 0 0 0 2.1-1.2l2.3.9 2-3.4-2-1.5c.07-.4.1-.8.1-1.2z" />
  </svg>
)
export const IconeCheck = (p: P) => (
  <svg {...base} strokeWidth={2.2} {...p}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
)
export const IconeSeta = (p: P) => (
  <svg {...base} width={18} height={18} {...p}>
    <path d="m9 6 6 6-6 6" />
  </svg>
)
export const IconeVoltar = (p: P) => (
  <svg {...base} width={18} height={18} {...p}>
    <path d="m15 6-6 6 6 6" />
  </svg>
)
export const IconeMais = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)
export const IconeCadeado = (p: P) => (
  <svg {...base} {...p}>
    <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
  </svg>
)
export const IconeDownload = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" />
  </svg>
)
export const IconeGrafico = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 19h16M6.5 15l3.5-4 3 2.5L18 8" />
  </svg>
)
export const IconeRelogio = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 8v4.5l3 1.5" />
  </svg>
)
export const IconeLixo = (p: P) => (
  <svg {...base} {...p}>
    <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" />
  </svg>
)
export const IconeBusca = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="11" cy="11" r="6" />
    <path d="m20 20-4.5-4.5" />
  </svg>
)
export const IconeLua = (p: P) => (
  <svg {...base} {...p}>
    <path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z" />
  </svg>
)
export const IconeSair = (p: P) => (
  <svg {...base} {...p}>
    <path d="M14 5h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h9" />
  </svg>
)
export const IconeCopiar = (p: P) => (
  <svg {...base} {...p}>
    <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
    <path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" />
  </svg>
)
export const IconeReticencias = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="6" cy="12" r="1.2" fill="currentColor" />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    <circle cx="18" cy="12" r="1.2" fill="currentColor" />
  </svg>
)
export const IconeNotas = (p: P) => (
  <svg {...base} {...p}>
    <path d="M5 4.5h14v15H5z" />
    <path d="M8.5 9h7M8.5 12.5h7M8.5 16h4" />
  </svg>
)
export const IconePacientes = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="8" r="3.2" />
    <path d="M5.5 19.5c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5" />
  </svg>
)
export const IconeCamera = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.5-2h5.6l1.5 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" />
    <circle cx="12" cy="12.8" r="3.3" />
  </svg>
)
export const IconeAparelho = (p: P) => (
  <svg {...base} {...p}>
    <rect x="7" y="3.5" width="10" height="17" rx="2.2" />
    <path d="M11 17.5h2" />
  </svg>
)
export const IconeTelefone = (p: P) => (
  <svg {...base} {...p}>
    <path d="M6.5 4.5h3l1.5 4-2 1.3a10 10 0 0 0 5.2 5.2l1.3-2 4 1.5v3a1.5 1.5 0 0 1-1.6 1.5C11.6 18.6 5.4 12.4 5 6.1A1.5 1.5 0 0 1 6.5 4.5z" />
  </svg>
)
export const IconeAgenda = (p: P) => (
  <svg {...base} {...p}>
    <rect x="4" y="5.5" width="16" height="14.5" rx="2" />
    <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
  </svg>
)
export const IconeProjetos = (p: P) => (
  <svg {...base} {...p}>
    <rect x="3.5" y="4" width="6" height="4.5" rx="1.2" />
    <rect x="14.5" y="10" width="6" height="4.5" rx="1.2" />
    <rect x="14.5" y="16" width="6" height="4.5" rx="1.2" />
    <path d="M6.5 8.5v9.7h8M6.5 12.2h8" />
  </svg>
)
