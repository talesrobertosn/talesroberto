import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '../estilo/base.css'
import './ui/bunker.css'
import './ui/hub.css'
import { useAcesso } from './auth/sessao'
import { Porta } from './auth/Porta'
import { TelaBloqueio, useBloqueio } from './auth/Bloqueio'
import { aplicarTema, temaSalvo } from './app/tema'
import { ProvedorTorrada, Carregando } from './ui/componentes'

aplicarTema(temaSalvo())

// O interior do bunker só é baixado depois do login.
const Interior = lazy(() => import('./app/Interior'))

function Bunker() {
  const { estado } = useAcesso()
  const { bloqueado, desbloquear, montarInterior } = useBloqueio(estado.etapa === 'dentro')
  if (estado.etapa !== 'dentro') return <Porta estado={estado} />
  // Chegou com o site já trancado (recarregou, abriu de novo): nada do conteúdo é carregado antes da senha.
  if (bloqueado && !montarInterior) return <TelaBloqueio aoDesbloquear={desbloquear} />
  return (
    <ProvedorTorrada>
      {/* Bloqueado: o conteúdo continua montado (nada se perde), mas inerte e coberto. */}
      <div inert={bloqueado} aria-hidden={bloqueado}>
        <Suspense
          fallback={
            <div style={{ padding: 24 }}>
              <Carregando />
            </div>
          }
        >
          <Interior email={estado.email} />
        </Suspense>
      </div>
      {bloqueado && <TelaBloqueio aoDesbloquear={desbloquear} />}
    </ProvedorTorrada>
  )
}

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <Bunker />
  </StrictMode>,
)
