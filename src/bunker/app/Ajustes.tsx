import { useState, type FormEvent } from 'react'
import { aparelhos, desconectar, nomeDoAparelho, sair, trocarSenha, type Aparelho } from '../auth/sessao'
import { modoDemo } from '../dados/repo'
import { Carregando, Falha, Folha, useAviso, useDados } from '../ui/componentes'
import { IconeAparelho, IconeCadeado, IconeSair } from '../ui/icones'
import { quando } from '../ui/formato'
import { aplicarTema, temaSalvo, type Tema } from './tema'
import { OPCOES_BLOQUEIO, definirMinutosBloqueio, minutosBloqueio, trancarAgora } from '../auth/Bloqueio'

export function Ajustes({ email }: { email: string }) {
  const [tema, setTema] = useState<Tema>(temaSalvo())
  const [bloqueio, setBloqueio] = useState(minutosBloqueio())

  return (
    <div className="pagina">
      <header className="cabecalho">
        <p className="sobrescrito">Ajustes</p>
        <h1 className="titulo">Bunker</h1>
        {modoDemo && <p className="aviso">Modo demonstração: dados fictícios, só na memória deste navegador. Nada é salvo.</p>}
      </header>

      <section className="painel lista sessao-botoes" aria-label="Sessão">
        <button className="linha-lista" onClick={() => void sair('local').catch(() => location.reload())}>
          <span className="linha-icone sessao-sair">
            <IconeSair />
          </span>
          <span className="linha-principal">
            <strong>Sair</strong>
            <span>Desconecta este aparelho; para voltar, é preciso a senha</span>
          </span>
        </button>
        <button className="linha-lista" onClick={trancarAgora}>
          <span className="linha-icone">
            <IconeCadeado />
          </span>
          <span className="linha-principal">
            <strong>Trancar agora</strong>
            <span>Esconde tudo e pede a senha, sem sair da conta</span>
          </span>
        </button>
      </section>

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
        <h2 className="secao-titulo">Bloqueio automático</h2>
        <div className="painel painel-corpo pilha">
          <p className="discreto">
            Sem uso por esse tempo, o site pede a senha de novo (como o bloqueio do WhatsApp). Ao começar um treino, entra o{' '}
            <b>modo academia</b>: 1 hora sem pedir senha, em qualquer tela, com um contador no topo (dá para estender ou encerrar).
          </p>
          <div className="segmentado segmentado-largo" role="group" aria-label="Bloquear depois de">
            {OPCOES_BLOQUEIO.map((m) => (
              <button
                key={m}
                aria-pressed={bloqueio === m}
                onClick={() => {
                  definirMinutosBloqueio(m)
                  setBloqueio(m)
                }}
              >
                {m === 0 ? 'Nunca' : `${m} min`}
              </button>
            ))}
          </div>
        </div>
      </section>

      <Aparelhos />

      <Senha email={email} />
    </div>
  )
}

function Aparelhos() {
  const { dados, erro, carregando, recarregar } = useDados(aparelhos)
  const [alvo, setAlvo] = useState<Aparelho | 'outros' | null>(null)
  const [trabalhando, setTrabalhando] = useState(false)
  const avisar = useAviso()
  const outros = dados?.filter((a) => !a.atual) ?? []

  const confirmar = async () => {
    if (!alvo) return
    setTrabalhando(true)
    try {
      if (alvo === 'outros') {
        await sair('others')
        avisar('Os outros aparelhos foram desconectados')
      } else {
        await desconectar(alvo.id)
        avisar('Aparelho desconectado')
      }
      setAlvo(null)
      recarregar()
    } catch (e) {
      avisar((e as Error).message, 'erro')
    } finally {
      setTrabalhando(false)
    }
  }

  return (
    <section className="secao">
      <div className="secao-cabecalho">
        <h2 className="secao-titulo">Aparelhos conectados</h2>
        {dados && <span className="discreto">{dados.length}</span>}
      </div>
      {erro != null && <Falha erro={erro} tentar={recarregar} />}
      {carregando && !dados && <Carregando linhas={2} />}
      {dados && (
        <div className="painel lista">
          {dados.map((a) => {
            const { aparelho, navegador } = nomeDoAparelho(a.navegador)
            return (
              <div key={a.id} className="linha-lista">
                <span className="linha-icone">
                  <IconeAparelho />
                </span>
                <span className="linha-principal">
                  <strong>
                    {aparelho}
                    {navegador && ` · ${navegador}`}
                  </strong>
                  <span>
                    {a.atual ? 'Usando agora' : `Último uso ${quando(a.ultimo_uso)}`}
                    {a.ip && ` · IP ${a.ip}`}
                  </span>
                  <span>Entrou {quando(a.criada_em)}</span>
                </span>
                {a.atual ? (
                  <span className="etiqueta etiqueta-verde">Este</span>
                ) : (
                  <button className="botao botao-fantasma botao-pequeno" onClick={() => setAlvo(a)}>
                    Desconectar
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}
      <div className="acoes">
        <button className="botao botao-secundario" disabled={outros.length === 0} onClick={() => setAlvo('outros')}>
          <IconeSair /> Desconectar os outros{outros.length > 0 && ` (${outros.length})`}
        </button>
      </div>
      <p className="discreto">
        Desconectar corta o acesso daquele aparelho: ele precisa da senha para voltar. Pode levar até uma hora para a aba já aberta
        lá perceber.
      </p>

      <Folha
        aberta={alvo != null}
        aoFechar={() => setAlvo(null)}
        titulo={alvo === 'outros' ? 'Desconectar os outros?' : 'Desconectar aparelho?'}
      >
        <p className="subtitulo">
          {alvo === 'outros'
            ? 'Só este aparelho continua conectado. Os demais vão pedir a senha de novo.'
            : alvo && `${nomeDoAparelho(alvo.navegador).aparelho} vai pedir a senha de novo.`}
        </p>
        <div className="acoes">
          <button className="botao botao-perigo" disabled={trabalhando} onClick={() => void confirmar()}>
            {trabalhando ? 'Desconectando…' : 'Desconectar'}
          </button>
          <button className="botao botao-secundario" onClick={() => setAlvo(null)}>
            Cancelar
          </button>
        </div>
      </Folha>
    </section>
  )
}

/** dd/mm/aaaa enquanto digita → AAAA-MM-DD */
function mascaraData(t: string) {
  const d = t.replace(/\D/g, '').slice(0, 8)
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/')
}

function Senha({ email }: { email: string }) {
  const [atual, setAtual] = useState('')
  const [nascimento, setNascimento] = useState('')
  const [nova, setNova] = useState('')
  const [repetir, setRepetir] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const avisar = useAviso()

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setErro(null)
    const m = nascimento.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
    if (!m) return setErro('Data de nascimento no formato dd/mm/aaaa.')
    if (nova !== repetir) return setErro('As duas senhas novas não são iguais.')
    if (nova.length < 8) return setErro('A senha nova precisa de pelo menos 8 caracteres.')
    if (nova === atual) return setErro('A senha nova é igual à atual.')
    setSalvando(true)
    try {
      await trocarSenha(atual, `${m[3]}-${m[2]}-${m[1]}`, nova)
      setAtual('')
      setNascimento('')
      setNova('')
      setRepetir('')
      avisar('Senha trocada. Atualize a senha salva no iPhone quando ele perguntar.')
    } catch (err) {
      setErro((err as Error).message)
    } finally {
      setSalvando(false)
    }
  }

  return (
    <section className="secao">
      <h2 className="secao-titulo">Trocar a senha</h2>
      <form className="painel painel-corpo pilha" onSubmit={enviar}>
        <p className="discreto">Por segurança, o banco confere a senha atual e a sua data de nascimento antes de trocar.</p>
        {/* O e-mail junto deixa o iPhone atualizar a senha salva nas Chaves. */}
        <input className="so-leitor" type="email" name="username" autoComplete="username" value={email} readOnly tabIndex={-1} />
        <label className="campo">
          <span className="campo-rotulo">Senha atual</span>
          <input
            className="entrada"
            type="password"
            name="current-password"
            autoComplete="current-password"
            required
            value={atual}
            onChange={(e) => setAtual(e.target.value)}
          />
        </label>
        <label className="campo">
          <span className="campo-rotulo">Sua data de nascimento</span>
          <input
            className="entrada"
            inputMode="numeric"
            placeholder="dd/mm/aaaa"
            autoComplete="off"
            required
            value={nascimento}
            onChange={(e) => setNascimento(mascaraData(e.target.value))}
          />
        </label>
        <label className="campo">
          <span className="campo-rotulo">Senha nova</span>
          <input
            className="entrada"
            type="password"
            name="new-password"
            autoComplete="new-password"
            minLength={8}
            required
            value={nova}
            onChange={(e) => setNova(e.target.value)}
          />
        </label>
        <label className="campo">
          <span className="campo-rotulo">Repita a senha nova</span>
          <input
            className="entrada"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={repetir}
            onChange={(e) => setRepetir(e.target.value)}
          />
        </label>
        {erro && (
          <p className="erro" role="alert">
            {erro}
          </p>
        )}
        <div className="acoes">
          <button className="botao botao-primario" disabled={salvando || !atual || !nova}>
            {salvando ? 'Conferindo…' : 'Trocar senha'}
          </button>
        </div>
      </form>
    </section>
  )
}
