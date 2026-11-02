import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '../estilo/base.css'
import './ui/bunker.css'
import { useAcesso } from './auth/sessao'
import { Porta } from './auth/Porta'
import { aplicarTema, temaSalvo } from './app/tema'
import { ProvedorTorrada, Carregando } from './ui/componentes'

aplicarTema(temaSalvo())

// O interior do bunker só é baixado depois do login com o segundo fator.
const Interior = lazy(() => import('./app/Interior'))

function Bunker() {
  const { estado, reavaliar } = useAcesso()
  if (estado.etapa !== 'dentro') return <Porta estado={estado} reavaliar={reavaliar} />
  return (
    <ProvedorTorrada>
      <Suspense
        fallback={
          <div style={{ padding: 24 }}>
            <Carregando />
          </div>
        }
      >
        <Interior email={estado.email} />
      </Suspense>
    </ProvedorTorrada>
  )
}

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <Bunker />
  </StrictMode>,
)
