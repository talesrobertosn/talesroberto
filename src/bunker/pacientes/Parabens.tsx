import { useState } from 'react'
import { rota } from '../app/rota'
import type { Paciente, PacienteResumo } from '../dados/tipos'
import { Folha, useAviso } from '../ui/componentes'
import { idade, linkWhatsapp, mensagemParabens, quandoAniversario, diasParaAniversario } from './util'

/** Janela com a mensagem de parabéns pronta (dá para editar) e o botão que abre o WhatsApp já escrito. */
export function Parabens({ paciente, aoFechar }: { paciente: Paciente; aoFechar: () => void }) {
  const [texto, setTexto] = useState(mensagemParabens(paciente.nome))
  const avisar = useAviso()
  const link = linkWhatsapp(paciente.telefone, texto)
  const anos = idade(paciente.nascimento)
  const fazAgora = diasParaAniversario(paciente.nascimento) === 0
  return (
    <Folha aberta aoFechar={aoFechar} titulo={`Parabéns a ${paciente.nome.split(' ')[0]}`}>
      <div className="pilha">
        <p className="subtitulo">
          {fazAgora ? `Faz ${anos} anos hoje.` : `Aniversário ${quandoAniversario(paciente.nascimento)} (vai fazer ${(anos ?? 0) + 1}).`} Ajuste a
          mensagem se quiser.
        </p>
        <textarea className="area" rows={9} value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Mensagem" />
        <div className="acoes-grandes">
          {link ? (
            <a className="botao botao-primario botao-grande" href={link} target="_blank" rel="noreferrer">
              Abrir no WhatsApp
            </a>
          ) : (
            <a className="botao botao-secundario botao-grande" href={rota(`/pacientes/${paciente.id}/editar`)}>
              Cadastrar telefone
            </a>
          )}
          <button
            className="botao botao-secundario botao-grande"
            onClick={async () => {
              await navigator.clipboard.writeText(texto).catch(() => {})
              avisar('Mensagem copiada')
            }}
          >
            Copiar
          </button>
        </div>
      </div>
    </Folha>
  )
}

/** Aniversariantes de hoje até daqui a `dias` dias, do mais próximo ao mais distante. */
export function aniversariantes<T extends Pick<PacienteResumo, 'nascimento'>>(lista: T[], dias = 7): T[] {
  return lista
    .filter((p) => {
      const d = diasParaAniversario(p.nascimento)
      return d != null && d <= dias
    })
    .sort((a, b) => diasParaAniversario(a.nascimento)! - diasParaAniversario(b.nascimento)!)
}

/** Cartão "Aniversários" para a lista de pacientes e o Início. */
export function CartaoAniversarios({ pacientes }: { pacientes: Paciente[] }) {
  const [alvo, setAlvo] = useState<Paciente | null>(null)
  const lista = aniversariantes(pacientes)
  if (lista.length === 0) return null
  return (
    <section className="aniversarios">
      <p className="lembranca-rotulo">🎂 Aniversários desta semana</p>
      <div className="aniversarios-lista">
        {lista.map((p) => {
          const hoje = diasParaAniversario(p.nascimento) === 0
          return (
            <div key={p.id} className="aniversario" data-hoje={hoje}>
              <a className="linha-principal" href={rota(`/pacientes/${p.id}`)} style={{ textDecoration: 'none', color: 'inherit' }}>
                <strong>{p.nome}</strong>
                <span>
                  {hoje ? `Hoje · ${idade(p.nascimento)} anos` : `${quandoAniversario(p.nascimento)} · vai fazer ${(idade(p.nascimento) ?? 0) + 1}`}
                </span>
              </a>
              <button className={`botao botao-pequeno ${hoje ? 'botao-primario' : 'botao-secundario'}`} onClick={() => setAlvo(p)}>
                Parabéns
              </button>
            </div>
          )
        })}
      </div>
      {alvo && <Parabens paciente={alvo} aoFechar={() => setAlvo(null)} />}
    </section>
  )
}
