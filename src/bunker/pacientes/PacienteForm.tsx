import { useState, type FormEvent } from 'react'
import { repo } from '../dados/repo'
import { ir, rota } from '../app/rota'
import { Carregando, Falha, Folha, useAviso, useDados, Voltar } from '../ui/componentes'
import { IconeLixo } from '../ui/icones'
import { hojeLocal } from '../ui/formato'
import type { NovoPaciente, Paciente, SubareaCirurgia } from '../dados/tipos'
import { SUBAREAS, lembrarResidencia, residenciaPadrao } from '../cirurgias/Cirurgias'

/** dd/mm/aaaa enquanto digita (teclado numérico) ↔ AAAA-MM-DD no banco. */
function mascaraData(t: string) {
  const d = t.replace(/\D/g, '').slice(0, 8)
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/')
}
function dataParaBanco(t: string): string | null | 'invalida' {
  if (!t.trim()) return null
  const m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!m) return 'invalida'
  const [, dd, mm, aaaa] = m
  const iso = `${aaaa}-${mm}-${dd}`
  const d = new Date(iso + 'T12:00:00')
  if (Number.isNaN(d.getTime()) || d.getDate() !== Number(dd) || d.getMonth() + 1 !== Number(mm)) return 'invalida'
  return iso
}
const dataParaTela = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '')

function mascaraTelefone(t: string) {
  const d = t.replace(/\D/g, '').slice(0, 13)
  if (d.length > 11) return '+' + d // com DDI: deixa como veio
  if (d.length <= 2) return d.length ? `(${d}` : ''
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

export function PacienteNovo() {
  const nome = new URLSearchParams(location.hash.split('?')[1] ?? '').get('nome') ?? ''
  return <Formulario inicial={{ nome }} />
}

export function PacienteEditar({ id }: { id: string }) {
  const { dados, erro, recarregar } = useDados(() => repo.paciente(id), [id])
  if (erro != null)
    return (
      <div className="pagina">
        <Falha erro={erro} tentar={recarregar} />
      </div>
    )
  if (dados === undefined)
    return (
      <div className="pagina">
        <Carregando />
      </div>
    )
  if (dados === null) return <div className="pagina">Paciente não encontrado.</div>
  return <Formulario inicial={dados} id={id} />
}

function Formulario({ inicial, id }: { inicial: Partial<Paciente>; id?: string }) {
  const [nome, setNome] = useState(inicial.nome ?? '')
  const [nascimento, setNascimento] = useState(dataParaTela(inicial.nascimento ?? null))
  const [documento, setDocumento] = useState(inicial.documento ?? '')
  const [telefone, setTelefone] = useState(inicial.telefone ?? '')
  const [diagnostico, setDiagnostico] = useState(inicial.diagnostico ?? '')
  const [observacoes, setObservacoes] = useState(inicial.observacoes ?? '')
  const [cirurgia, setCirurgia] = useState('')
  const [subarea, setSubarea] = useState<SubareaCirurgia>('trauma')
  const [residencia, setResidencia] = useState(residenciaPadrao())
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [apagar, setApagar] = useState(false)
  const avisar = useAviso()

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setErro(null)
    const nasc = dataParaBanco(nascimento)
    if (nasc === 'invalida') return setErro('Data de nascimento inválida. Use dd/mm/aaaa.')
    const dataCirurgia = dataParaBanco(cirurgia)
    if (dataCirurgia === 'invalida') return setErro('Data da cirurgia inválida. Use dd/mm/aaaa.')
    const campos: NovoPaciente = {
      nome: nome.trim().replace(/\s+/g, ' '),
      nascimento: nasc,
      documento: documento.trim() || null,
      telefone: telefone.trim() || null,
      diagnostico: diagnostico.trim() || null,
      observacoes: observacoes.trim() || null,
    }
    setSalvando(true)
    try {
      const p = await repo.salvarPaciente(campos, id)
      if (!id && dataCirurgia) {
        const ev = await repo.salvarEvolucao({ paciente_id: p.id, data: dataCirurgia, tipo: 'cirurgia', texto: campos.diagnostico ?? '' })
        await repo.salvarCirurgiaDaEvolucao({
          evolucao_id: ev.id,
          paciente_id: p.id,
          data: dataCirurgia,
          subarea,
          residencia,
          descricao: campos.diagnostico,
        })
        lembrarResidencia(residencia)
      }
      avisar(id ? 'Ficha atualizada' : 'Paciente cadastrado')
      ir(`/pacientes/${p.id}`)
    } catch (err) {
      setErro((err as Error).message)
    } finally {
      setSalvando(false)
    }
  }

  const confirmarApagar = async () => {
    if (!id) return
    try {
      await repo.apagarPaciente(id)
      avisar('Paciente apagado')
      ir('/pacientes')
    } catch (err) {
      avisar((err as Error).message, 'erro')
    }
  }

  return (
    <div className="pagina">
      <Voltar para={rota(id ? `/pacientes/${id}` : '/pacientes')}>{id ? 'Ficha' : 'Pacientes'}</Voltar>
      <header className="cabecalho">
        <h1 className="titulo">{id ? 'Editar ficha' : 'Novo paciente'}</h1>
      </header>

      <form className="painel painel-corpo pilha-4" onSubmit={enviar}>
        <label className="campo">
          <span className="campo-rotulo">Nome completo</span>
          <input
            className="entrada"
            required
            autoFocus={!id}
            autoCapitalize="words"
            autoComplete="off"
            maxLength={160}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
          />
        </label>
        <div className="grade-campos">
          <label className="campo">
            <span className="campo-rotulo">Nascimento</span>
            <input
              className="entrada"
              inputMode="numeric"
              placeholder="dd/mm/aaaa"
              autoComplete="off"
              value={nascimento}
              onChange={(e) => setNascimento(mascaraData(e.target.value))}
            />
          </label>
          <label className="campo">
            <span className="campo-rotulo">Telefone</span>
            <input
              className="entrada"
              type="tel"
              inputMode="tel"
              placeholder="(41) 99999-0000"
              autoComplete="off"
              value={telefone}
              onChange={(e) => setTelefone(mascaraTelefone(e.target.value))}
            />
          </label>
        </div>
        <label className="campo">
          <span className="campo-rotulo">Documento</span>
          <input
            className="entrada"
            placeholder="CPF, RG, prontuário ou convênio"
            autoComplete="off"
            maxLength={60}
            value={documento}
            onChange={(e) => setDocumento(e.target.value)}
          />
        </label>
        <label className="campo">
          <span className="campo-rotulo">Diagnóstico ou procedimento</span>
          <input
            className="entrada"
            placeholder="Ex.: fratura do rádio distal D · placa volar"
            autoComplete="off"
            maxLength={300}
            value={diagnostico}
            onChange={(e) => setDiagnostico(e.target.value)}
          />
        </label>
        {!id && (
          <label className="campo">
            <span className="campo-rotulo">Data da cirurgia (opcional)</span>
            <span className="linha">
              <input
                className="entrada"
                inputMode="numeric"
                placeholder="dd/mm/aaaa"
                autoComplete="off"
                value={cirurgia}
                onChange={(e) => setCirurgia(mascaraData(e.target.value))}
              />
              <button type="button" className="botao botao-secundario" onClick={() => setCirurgia(dataParaTela(hojeLocal()))}>
                Hoje
              </button>
            </span>
            <span className="discreto">Com a data, a ficha mostra o pós-operatório (PO 9 dias, PO 6 sem…) e a cirurgia entra no livro.</span>
          </label>
        )}
        {!id && cirurgia.length === 10 && (
          <div className="pilha" style={{ gap: 8 }}>
            <div className="fichas-opcao" role="group" aria-label="Subárea">
              {SUBAREAS.map((x) => (
                <button key={x.valor} type="button" className="pilula" aria-pressed={subarea === x.valor} onClick={() => setSubarea(x.valor)}>
                  {x.rotulo}
                </button>
              ))}
            </div>
            <label className="caixa-marcar">
              <input type="checkbox" checked={residencia} onChange={(e) => setResidencia(e.target.checked)} />
              <span>
                <strong>Cirurgia da residência médica</strong>
                <small>Conta no livro de cirurgias da residência</small>
              </span>
            </label>
          </div>
        )}
        <label className="campo">
          <span className="campo-rotulo">Observações</span>
          <textarea
            className="area"
            placeholder="Alergias, comorbidades, contato da família…"
            value={observacoes}
            onChange={(e) => setObservacoes(e.target.value)}
          />
        </label>
        {erro && (
          <p className="erro" role="alert">
            {erro}
          </p>
        )}
        <button className="botao botao-primario botao-grande botao-bloco" disabled={salvando || !nome.trim()}>
          {salvando ? 'Salvando…' : id ? 'Salvar ficha' : 'Cadastrar'}
        </button>
      </form>

      {id && (
        <button className="botao botao-fantasma notas-apagar" onClick={() => setApagar(true)}>
          <IconeLixo /> Apagar paciente
        </button>
      )}

      <Folha aberta={apagar} aoFechar={() => setApagar(false)} titulo="Apagar paciente?">
        <p className="subtitulo">
          Some a ficha de <b>{nome}</b> com todas as evoluções e imagens. Não dá para desfazer.
        </p>
        <div className="acoes">
          <button className="botao botao-perigo" onClick={() => void confirmarApagar()}>
            <IconeLixo /> Apagar de vez
          </button>
          <button className="botao botao-secundario" onClick={() => setApagar(false)}>
            Cancelar
          </button>
        </div>
      </Folha>
    </div>
  )
}
