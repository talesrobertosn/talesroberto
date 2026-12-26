import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './estilo/base.css'
import './ui/interface.css'
import './ui/treino.css'
import { App } from './app/App'
import { aplicarTema, temaSalvo } from './app/tema'
import { ProvedorTorrada } from './ui/componentes'

aplicarTema(temaSalvo())
// Pede ao navegador para não descartar os treinos quando faltar espaço.
void navigator.storage?.persist?.().catch(() => {})

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <ProvedorTorrada>
      <App />
    </ProvedorTorrada>
  </StrictMode>,
)
