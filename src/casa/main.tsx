import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../estilo/base.css'
import './casa.css'

// A casa: por enquanto só a fachada. Nenhum link para o quarto escondido.
function Casa() {
  return (
    <main className="casa">
      <div className="casa-centro">
        <p className="casa-sobrescrito">Ortopedia e Traumatologia</p>
        <h1 className="casa-nome">
          Dr. Tales <em>Roberto</em>
        </h1>
        <span className="casa-fio" aria-hidden="true" />
        <p className="casa-breve">Em breve.</p>
      </div>
      <footer className="casa-rodape">© {new Date().getFullYear()} Tales Roberto</footer>
    </main>
  )
}

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <Casa />
  </StrictMode>,
)
