import { useState } from 'react'
import { encerrarModoAcademia, estenderModoAcademia, minutosBloqueio, useModoAcademia } from '../auth/Bloqueio'
import { Folha } from '../ui/componentes'
import { IconeTreino } from '../ui/icones'
import { hora } from '../ui/formato'

/**
 * Contador do modo academia, no topo de todas as telas enquanto estiver ligado.
 * Faltando 5 min, fica em destaque com "+15" à mão para não cortar o treino.
 */
export function PilulaAcademia() {
  const ate = useModoAcademia()
  const [aberta, setAberta] = useState(false)
  if (!ate) return null
  const restante = Math.max(1, Math.ceil((ate - Date.now()) / 60_000))
  const acabando = restante <= 5
  const bloqueio = minutosBloqueio()
  return (
    <>
      <span className="academia" data-acabando={acabando}>
        <button className="academia-pilula" onClick={() => setAberta(true)} aria-label={`Modo academia: ${restante} minutos sem pedir senha. Toque para ajustar.`}>
          <IconeTreino />
          <span>
            Modo academia · <b className="num">{restante} min</b>
          </span>
        </button>
        {acabando && (
          <button className="academia-mais" onClick={() => estenderModoAcademia(15)} aria-label="Mais 15 minutos">
            +15
          </button>
        )}
      </span>
      <Folha aberta={aberta} aoFechar={() => setAberta(false)} titulo="Modo academia">
        <div className="pilha">
          <p className="subtitulo">
            Até as <b>{hora(new Date(ate).toISOString())}</b> o site não pede senha, mesmo parado. Depois volta o bloqueio normal
            {bloqueio > 0 ? ` (${bloqueio} min sem uso)` : ''}.
          </p>
          <div className="acoes-grandes">
            <button
              className="botao botao-secundario botao-grande"
              onClick={() => {
                estenderModoAcademia(15)
                setAberta(false)
              }}
            >
              +15 min
            </button>
            <button
              className="botao botao-secundario botao-grande"
              onClick={() => {
                estenderModoAcademia(30)
                setAberta(false)
              }}
            >
              +30 min
            </button>
          </div>
          <button
            className="botao botao-fantasma notas-apagar"
            onClick={() => {
              encerrarModoAcademia()
              setAberta(false)
            }}
          >
            Encerrar agora (volta a pedir senha)
          </button>
          <p className="discreto">Liga sozinho ao começar um treino e desliga ao concluir. Nunca passa de 2 horas seguidas.</p>
        </div>
      </Folha>
    </>
  )
}
