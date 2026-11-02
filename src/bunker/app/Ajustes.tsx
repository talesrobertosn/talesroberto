import { useState } from 'react'
import { sair } from '../auth/sessao'
import { modoDemo } from '../dados/repo'
import { Folha, useAviso } from '../ui/componentes'
import { IconeSair } from '../ui/icones'
import { aplicarTema, temaSalvo, type Tema } from './tema'

export function Ajustes({ email }: { email: string }) {
  const [tema, setTema] = useState<Tema>(temaSalvo())
  const [confirmarGlobal, setConfirmarGlobal] = useState(false)
  const avisar = useAviso()

  return (
    <div className="pagina">
      <header className="cabecalho">
        <p className="sobrescrito">Ajustes</p>
        <h1 className="titulo">Bunker</h1>
        {modoDemo && <p className="aviso">Modo demonstração: dados fictícios, só na memória deste navegador. Nada é salvo.</p>}
      </header>

      <section className="secao">
        <h2 className="secao-titulo">Aparência</h2>
        <div className="painel painel-corpo linha" style={{ flexWrap: 'wrap' }}>
          <span className="espaco">Tema</span>
          <div className="segmentado" role="group" aria-label="Tema">
            {(
              [
                ['auto', 'Automático'],
                ['claro', 'Claro'],
                ['escuro', 'Escuro'],
              ] as [Tema, string][]
            ).map(([v, r]) => (
              <button
                key={v}
                aria-pressed={tema === v}
                onClick={() => {
                  aplicarTema(v)
                  setTema(v)
                }}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="secao">
        <h2 className="secao-titulo">Sessão</h2>
        <div className="painel lista">
          <div className="linha-lista">
            <span className="linha-principal">
              <strong>{email}</strong>
              <span>Conectado com senha e autenticador</span>
            </span>
          </div>
          <button className="linha-lista" onClick={() => void sair('local')}>
            <IconeSair className="seta" />
            <span className="linha-principal">
              <strong>Sair deste aparelho</strong>
            </span>
          </button>
          <button className="linha-lista" onClick={() => setConfirmarGlobal(true)}>
            <IconeSair className="seta" />
            <span className="linha-principal">
              <strong>Sair de todos os aparelhos</strong>
              <span>Revoga todas as sessões abertas, inclusive esta</span>
            </span>
          </button>
        </div>
      </section>

      <section className="secao">
        <h2 className="secao-titulo">Como o bunker se protege</h2>
        <div className="painel painel-corpo pilha" style={{ color: 'var(--tinta-2)', fontSize: 14 }}>
          <p>
            <strong style={{ color: 'var(--tinta)' }}>O endereço escondido não é a proteção.</strong> Ele só evita atenção. Quem
            protege os dados é o banco: cada tabela só entrega linhas para a sua conta, e só depois do código do autenticador.
          </p>
          <p>
            Sem o segundo fator, o banco devolve zero registros — mesmo com a senha correta. Uma conta que não seja a sua também não
            lê nada, ainda que consiga ser criada.
          </p>
          <p>O site só carrega a chave pública do Supabase. Chaves administrativas nunca saem do painel.</p>
        </div>
      </section>

      <Folha aberta={confirmarGlobal} aoFechar={() => setConfirmarGlobal(false)} titulo="Sair de todos os aparelhos?">
        <p className="subtitulo">Todos os celulares e computadores conectados vão pedir senha e código de novo.</p>
        <div className="acoes">
          <button
            className="botao botao-perigo"
            onClick={async () => {
              try {
                await sair('global')
              } catch (e) {
                avisar((e as Error).message, 'erro')
              }
            }}
          >
            Sair de todos
          </button>
          <button className="botao botao-secundario" onClick={() => setConfirmarGlobal(false)}>
            Cancelar
          </button>
        </div>
      </Folha>
    </div>
  )
}
