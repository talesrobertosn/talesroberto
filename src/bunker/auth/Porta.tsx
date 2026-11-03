import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { IconeCadeado } from '../ui/icones'
import { EMAIL_DONO, emailLembrado, entrar, type EstadoAcesso } from './sessao'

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
          <IconeCadeado /> Acesso privado
        </p>
      </div>
    </main>
  )
}

export function Porta({ estado }: { estado: EstadoAcesso }) {
  if (estado.etapa === 'sem-config') return <SemConfiguracao />
  if (estado.etapa === 'carregando')
    return (
      <Moldura titulo="Tales Roberto" subtitulo="Abrindo…">
        <div className="esqueleto" style={{ height: 52 }} />
      </Moldura>
    )
  return <Entrar />
}

/**
 * Só a senha na tela. O e-mail continua no formulário (escondido) para o iPhone e os gerenciadores
 * de senha salvarem e preencherem o par; quando o preenchimento automático coloca a senha, já entra.
 */
function Entrar() {
  const [email, setEmail] = useState(emailLembrado)
  const [trocandoEmail, setTrocandoEmail] = useState(false)
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const enviandoRef = useRef(false)

  const enviar = async (senhaAgora = senha, e?: FormEvent) => {
    e?.preventDefault()
    if (enviandoRef.current || !senhaAgora) return
    enviandoRef.current = true
    setErro(null)
    setEnviando(true)
    try {
      await entrar(email, senhaAgora)
    } catch (err) {
      setErro((err as Error).message)
      setSenha('')
    } finally {
      enviandoRef.current = false
      setEnviando(false)
    }
  }

  return (
    <Moldura titulo="Tales Roberto" subtitulo="Digite a senha para entrar.">
      <form className="porta-form" onSubmit={(e) => void enviar(senha, e)}>
        <label className={trocandoEmail ? 'campo' : 'so-leitor'}>
          <span className="campo-rotulo">E-mail</span>
          <input
            className="entrada"
            type="email"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            tabIndex={trocandoEmail ? 0 : -1}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="campo">
          <span className="so-leitor">Senha</span>
          <input
            className="entrada entrada-senha"
            type="password"
            name="password"
            autoComplete="current-password"
            autoFocus
            required
            placeholder="Senha"
            value={senha}
            onChange={(e) => {
              const nova = e.target.value
              // Vários caracteres de uma vez = preenchimento automático (Chaves do iCloud, 1Password…): entra direto.
              const preenchida = nova.length - senha.length >= 4
              setSenha(nova)
              if (preenchida) void enviar(nova)
            }}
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
        {!trocandoEmail && email !== EMAIL_DONO && <p className="discreto porta-conta">Conta: {email}</p>}
        <button type="button" className="botao botao-fantasma botao-pequeno porta-trocar" onClick={() => setTrocandoEmail((v) => !v)}>
          {trocandoEmail ? 'Esconder o e-mail' : 'Usar outro e-mail'}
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
