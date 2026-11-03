import { useEffect, useRef, useState } from 'react'

// Ditado por voz em português (reconhecimento de fala do próprio navegador: Safari no iPhone,
// Chrome no computador). Cada frase reconhecida é entregue a quem usa o botão.

type Reconhecimento = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start: () => void
  stop: () => void
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
}

const Construtor = (() => {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: new () => Reconhecimento; webkitSpeechRecognition?: new () => Reconhecimento }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
})()

export const ditadoDisponivel = Boolean(Construtor)

export function BotaoDitado({ aoTexto, rotulo = 'Ditar' }: { aoTexto: (trecho: string) => void; rotulo?: string }) {
  const [ouvindo, setOuvindo] = useState(false)
  const [parcial, setParcial] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const rec = useRef<Reconhecimento | null>(null)
  const entregar = useRef(aoTexto)
  entregar.current = aoTexto

  // Saiu da tela (outro paciente, outro dia): para de ouvir e descarta o que ainda chegar.
  const encerrado = useRef(false)
  useEffect(() => {
    encerrado.current = false
    return () => {
      encerrado.current = true
      rec.current?.stop()
    }
  }, [])

  if (!Construtor)
    return <span className="discreto ditado-dica">Para ditar, toque no 🎤 do teclado do iPhone.</span>

  const alternar = () => {
    if (ouvindo) return rec.current?.stop()
    setErro(null)
    const r = new Construtor()
    r.lang = 'pt-BR'
    r.continuous = true
    r.interimResults = true
    r.onresult = (e) => {
      if (encerrado.current) return
      let provisorio = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript
        if (e.results[i].isFinal) entregar.current(t.trim())
        else provisorio += t
      }
      setParcial(provisorio)
    }
    r.onerror = (e) =>
      setErro(e.error === 'not-allowed' ? 'Permita o microfone para este site nos ajustes do Safari.' : 'O ditado parou. Toque de novo.')
    r.onend = () => {
      setOuvindo(false)
      setParcial('')
    }
    rec.current = r
    r.start()
    setOuvindo(true)
  }

  return (
    <span className="ditado">
      <button type="button" className="botao botao-secundario botao-pequeno ditado-botao" data-ouvindo={ouvindo} onClick={alternar}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <rect x="9" y="3.5" width="6" height="11" rx="3" />
          <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v3" />
        </svg>
        {ouvindo ? 'Parar' : rotulo}
      </button>
      {ouvindo && <span className="ditado-parcial">{parcial || 'Ouvindo…'}</span>}
      {erro && <span className="ditado-erro">{erro}</span>}
    </span>
  )
}

/** Junta um trecho ditado ao texto existente, com espaço e maiúscula no começo de frase. */
export function juntarDitado(texto: string, trecho: string) {
  if (!trecho) return texto
  const fimDeFrase = !texto.trim() || /[.!?\n]\s*$/.test(texto)
  const t = fimDeFrase ? trecho.charAt(0).toUpperCase() + trecho.slice(1) : trecho
  return texto ? `${texto.replace(/\s+$/, '')}${/\n$/.test(texto) ? '' : ' '}${t}` : t
}
