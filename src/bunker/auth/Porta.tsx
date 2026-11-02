import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { IconeCadeado } from '../ui/icones'
import { confirmarCodigo, entrar, iniciarCadastroMfa, sair, type EstadoAcesso } from './sessao'

function Moldura({ titulo, subtitulo, children }: { titulo: string; subtitulo: ReactNode; children: ReactNode }) {
  return (
    <main className="porta">
      <div className="porta-caixa">
        <div className="porta-topo">
          <span className="monograma" aria-hidden="true">
            TR
          </span>
          <h1 className="porta-titulo">{titulo}</h1>
          <p className="subtitulo">{subtitulo}</p>
        </div>
        {children}
        <p className="porta-rodape">
          <IconeCadeado /> Acesso privado · senha e autenticador
        </p>
      </div>
    </main>
  )
}

export function Porta({ estado, reavaliar }: { estado: EstadoAcesso; reavaliar: () => Promise<void> }) {
  if (estado.etapa === 'sem-config') return <SemConfiguracao />
  if (estado.etapa === 'cadastrar-mfa') return <CadastrarMfa email={estado.email} aoConcluir={reavaliar} />
  if (estado.etapa === 'verificar-mfa') return <VerificarMfa fatorId={estado.fatorId} aoConcluir={reavaliar} />
  if (estado.etapa === 'carregando')
    return (
      <Moldura titulo="Tales Roberto" subtitulo="Abrindo…">
        <div className="esqueleto" style={{ height: 46 }} />
      </Moldura>
    )
  return <Entrar />
}

function Entrar() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setErro(null)
    setEnviando(true)
    try {
      await entrar(email, senha)
    } catch (err) {
      setErro((err as Error).message)
      setSenha('')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Moldura titulo="Tales Roberto" subtitulo="Entre para continuar.">
      <form className="porta-form" onSubmit={enviar}>
        <label className="campo">
          <span className="campo-rotulo">E-mail</span>
          <input
            className="entrada"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="campo">
          <span className="campo-rotulo">Senha</span>
          <input
            className="entrada"
            type="password"
            autoComplete="current-password"
            required
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
        </label>
        {erro && (
          <p className="erro" role="alert">
            {erro}
          </p>
        )}
        <button className="botao botao-primario botao-grande botao-bloco" disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </Moldura>
  )
}

function CampoCodigo({ valor, aoMudar }: { valor: string; aoMudar: (v: string) => void }) {
  return (
    <label className="campo">
      <span className="campo-rotulo">Código de 6 dígitos</span>
      <input
        className="entrada codigo"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="\d{6}"
        maxLength={6}
        required
        autoFocus
        value={valor}
        onChange={(e) => aoMudar(e.target.value.replace(/\D/g, '').slice(0, 6))}
      />
    </label>
  )
}

function VerificarMfa({ fatorId, aoConcluir }: { fatorId: string; aoConcluir: () => Promise<void> }) {
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const enviar = async (e?: FormEvent) => {
    e?.preventDefault()
    setErro(null)
    setEnviando(true)
    try {
      await confirmarCodigo(fatorId, codigo)
      await aoConcluir()
    } catch (err) {
      setErro((err as Error).message)
      setCodigo('')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Moldura titulo="Segunda chave" subtitulo="Abra o autenticador do celular e digite o código atual.">
      <form className="porta-form" onSubmit={enviar}>
        <CampoCodigo valor={codigo} aoMudar={setCodigo} />
        {erro && (
          <p className="erro" role="alert">
            {erro}
          </p>
        )}
        <button className="botao botao-primario botao-grande botao-bloco" disabled={enviando || codigo.length !== 6}>
          {enviando ? 'Verificando…' : 'Confirmar'}
        </button>
        <button type="button" className="botao botao-fantasma" onClick={() => void sair()}>
          Usar outra conta
        </button>
      </form>
    </Moldura>
  )
}

function CadastrarMfa({ email, aoConcluir }: { email: string; aoConcluir: () => Promise<void> }) {
  const [dados, setDados] = useState<{ fatorId: string; qr: string; segredo: string } | null>(null)
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    iniciarCadastroMfa().then(setDados, (e) => setErro((e as Error).message))
  }, [])

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!dados) return
    setErro(null)
    setEnviando(true)
    try {
      await confirmarCodigo(dados.fatorId, codigo)
      await aoConcluir()
    } catch (err) {
      setErro((err as Error).message)
      setCodigo('')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Moldura
      titulo="Proteja o bunker"
      subtitulo={
        <>
          Primeiro acesso de <b>{email}</b>. Escaneie o código com um app autenticador (Google Authenticator, 1Password,
          Authy…). Sem ele, ninguém entra — nem com a sua senha.
        </>
      }
    >
      <form className="porta-form" onSubmit={enviar}>
        {dados ? (
          <>
            <div className="qr">
              <img src={dados.qr} alt="QR code para o autenticador" />
            </div>
            <details>
              <summary className="discreto" style={{ cursor: 'pointer' }}>
                Não consegue escanear? Mostrar o segredo
              </summary>
              <p className="segredo" style={{ marginTop: 8 }}>
                {dados.segredo}
              </p>
            </details>
            <p className="aviso">Guarde esse segredo no seu gerenciador de senhas: ele recupera o acesso se você perder o celular.</p>
            <CampoCodigo valor={codigo} aoMudar={setCodigo} />
          </>
        ) : (
          !erro && <div className="qr esqueleto" />
        )}
        {erro && (
          <p className="erro" role="alert">
            {erro}
          </p>
        )}
        <button className="botao botao-primario botao-grande botao-bloco" disabled={!dados || enviando || codigo.length !== 6}>
          {enviando ? 'Verificando…' : 'Ativar e entrar'}
        </button>
        <button type="button" className="botao botao-fantasma" onClick={() => void sair()}>
          Sair
        </button>
      </form>
    </Moldura>
  )
}

function SemConfiguracao() {
  return (
    <Moldura titulo="Quase lá" subtitulo="O bunker ainda não está ligado ao banco de dados.">
      <div className="aviso">
        Faltam as variáveis <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>. Siga o passo 10 de{' '}
        <code>docs/PASSO-A-PASSO.md</code> e publique de novo.
      </div>
    </Moldura>
  )
}
