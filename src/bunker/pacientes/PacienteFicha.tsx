import { useCallback, useEffect, useRef, useState } from 'react'
import { repo } from '../dados/repo'
import { rota } from '../app/rota'
import { Carregando, Falha, Flutuante, Folha, useAviso, useDados, Voltar } from '../ui/componentes'
import { IconeCamera, IconeCopiar, IconeDownload, IconeLixo, IconeMais, IconeReticencias, IconeTelefone } from '../ui/icones'
import { dataLonga, hojeLocal, quando } from '../ui/formato'
import type { Arquivo, Evolucao, Paciente, TipoEvolucao } from '../dados/tipos'
import { iniciais } from './Pacientes'
import { SUBAREAS, lembrarResidencia, residenciaPadrao } from '../cirurgias/Cirurgias'
import type { SubareaCirurgia } from '../dados/tipos'
import {
  CIDADE_PADRAO,
  cidadeDoHospital,
  hospitaisConhecidos,
  lembrarHospital,
  linhaAtendimento,
  TIPOS,
  dataBr,
  diasDesde,
  diasParaAniversario,
  idade,
  linkWhatsapp,
  posOperatorio,
  prepararArquivo,
  quandoAniversario,
  rotuloTipo,
  ETIQUETAS_IMAGEM,
  ehEtiquetaRetorno,
  rotuloRetorno,
  soDigitos,
  tamanhoLegivel,
} from './util'
import { Parabens } from './Parabens'
import { BotaoDitado, juntarDitado } from '../ui/Ditado'
import { CaixaArquivos, arquivosDoColar } from '../ui/CaixaArquivos'

async function carregar(id: string) {
  const [paciente, evolucoes] = await Promise.all([repo.paciente(id), repo.evolucoes(id)])
  return { paciente, evolucoes }
}

export function PacienteFicha({ id }: { id: string }) {
  const { dados, erro, carregando, recarregar } = useDados(() => carregar(id), [id])
  const [links, setLinks] = useState<Record<string, string>>({})
  const [compor, setCompor] = useState<{ evolucao?: Evolucao; tipo?: TipoEvolucao; arquivos?: File[] } | null>(null)
  const [visor, setVisor] = useState<{ lista: Arquivo[]; indice: number } | null>(null)
  const [detalhe, setDetalhe] = useState<Evolucao | null>(null)
  const [parabens, setParabens] = useState(false)
  const entradaFoto = useRef<HTMLInputElement>(null)
  const avisar = useAviso()

  // Colar (Ctrl+V) ou arrastar uma imagem em qualquer lugar da ficha: abre a evolução já com ela.
  const abrirComArquivos = useRef<(fs: File[]) => void>(() => {})
  useEffect(() => {
    const colar = (e: ClipboardEvent) => {
      if (compor || visor) return
      const fs = arquivosDoColar(e)
      if (fs.length) {
        e.preventDefault()
        abrirComArquivos.current(fs)
      }
    }
    const sobre = (e: DragEvent) => !compor && e.dataTransfer?.types.includes('Files') && e.preventDefault()
    const soltar = (e: DragEvent) => {
      if (compor || !e.dataTransfer?.files.length) return
      e.preventDefault()
      abrirComArquivos.current([...e.dataTransfer.files])
    }
    document.addEventListener('paste', colar)
    document.addEventListener('dragover', sobre)
    document.addEventListener('drop', soltar)
    return () => {
      document.removeEventListener('paste', colar)
      document.removeEventListener('dragover', sobre)
      document.removeEventListener('drop', soltar)
    }
  }, [compor, visor])

  // Links temporários das imagens (o bucket é privado).
  useEffect(() => {
    if (!dados) return
    const caminhos = dados.evolucoes.flatMap((e) => e.arquivos.flatMap((a) => [a.miniatura ?? a.caminho, a.caminho]))
    const faltam = caminhos.filter((c) => c && !links[c])
    if (faltam.length === 0) return
    repo.links(faltam).then(
      (novos) => setLinks((l) => ({ ...l, ...novos })),
      () => {},
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dados])

  if (erro != null)
    return (
      <div className="pagina">
        <Falha erro={erro} tentar={recarregar} />
      </div>
    )
  if (carregando && !dados)
    return (
      <div className="pagina">
        <Carregando linhas={4} />
      </div>
    )
  if (!dados?.paciente)
    return (
      <div className="pagina">
        <Voltar para={rota('/pacientes')}>Pacientes</Voltar>
        <p>Paciente não encontrado.</p>
      </div>
    )

  const { paciente: p, evolucoes } = dados
  const cirurgia = evolucoes.filter((e) => e.tipo === 'cirurgia').map((e) => e.data).sort().at(-1) ?? null
  // Já operado: o raio-x novo é de retorno (numerado e com o PO); antes da cirurgia, raio-x simples.
  abrirComArquivos.current = (arquivos) => setCompor({ tipo: cirurgia && cirurgia < hojeLocal() ? 'retorno' : 'raio-x', arquivos })
  const imagens = evolucoes.flatMap((e) => e.arquivos)

  const copiarDados = async () => {
    const anos = idade(p.nascimento)
    const texto = [
      p.nome,
      p.nascimento && `Nascimento: ${dataBr(p.nascimento)}${anos != null ? ` (${anos} anos)` : ''}`,
      p.documento && `Documento: ${p.documento}`,
      p.telefone && `Telefone: ${p.telefone}`,
      p.diagnostico && `Diagnóstico: ${p.diagnostico}`,
    ]
      .filter(Boolean)
      .join('\n')
    await navigator.clipboard.writeText(texto).catch(() => {})
    avisar('Dados copiados')
  }

  return (
    <div className="pagina">
      <Voltar para={rota('/pacientes')}>Pacientes</Voltar>

      <header className="ficha-topo">
        <span className="avatar avatar-grande" aria-hidden="true">
          {iniciais(p.nome)}
        </span>
        <div className="ficha-nome">
          <h1 className="titulo titulo-medio">{p.nome}</h1>
          <p className="subtitulo">
            {[idade(p.nascimento) != null && `${idade(p.nascimento)} anos`, p.nascimento && dataBr(p.nascimento)]
              .filter(Boolean)
              .join(' · ') || 'Sem data de nascimento'}
          </p>
          {(diasParaAniversario(p.nascimento) ?? 99) <= 7 && (
            <button className="etiqueta etiqueta-aniversario ficha-aniversario" onClick={() => setParabens(true)}>
              🎂 Aniversário {quandoAniversario(p.nascimento)} · mandar parabéns
            </button>
          )}
        </div>
        <a className="botao botao-secundario botao-pequeno" href={rota(`/pacientes/${p.id}/editar`)}>
          Editar
        </a>
      </header>

      <Dados
        p={p}
        po={posOperatorio(cirurgia)}
        cirurgia={cirurgia}
        aoCopiar={() => void copiarDados()}
        aoParabens={() => setParabens(true)}
      />

      <div className="acoes-grandes">
        <button className="botao botao-primario botao-grande" onClick={() => setCompor({ tipo: 'evolucao' })}>
          <IconeMais /> Evolução
        </button>
        <button className="botao botao-secundario botao-grande" onClick={() => entradaFoto.current?.click()}>
          <IconeCamera /> Raio-x / foto
        </button>
        <input
          ref={entradaFoto}
          type="file"
          accept="image/*,application/pdf"
          multiple
          hidden
          onChange={(e) => {
            const arquivos = [...(e.target.files ?? [])]
            e.target.value = ''
            // Já operado: o raio-x novo é de retorno (numerado e com o PO); antes da cirurgia, raio-x simples.
            if (arquivos.length) setCompor({ tipo: cirurgia && cirurgia < hojeLocal() ? 'retorno' : 'raio-x', arquivos })
          }}
        />
      </div>

      {imagens.length > 0 && (
        <section className="secao">
          <div className="secao-cabecalho">
            <h2 className="secao-titulo">Imagens</h2>
            <span className="discreto">{imagens.length}</span>
          </div>
          <div className="galeria-faixa">
            {imagens.map((a, i) => (
              <Miniatura key={a.id} a={a} url={links[a.miniatura ?? a.caminho]} aoAbrir={() => setVisor({ lista: imagens, indice: i })} />
            ))}
          </div>
        </section>
      )}

      <section className="secao">
        <h2 className="secao-titulo">Linha do tempo</h2>
        {evolucoes.length === 0 ? (
          <p className="painel painel-corpo discreto">Nenhuma evolução ainda. Use “Evolução” ou “Raio-x / foto” acima.</p>
        ) : (
          <div className="linha-tempo-meses">
            {porMes(evolucoes).map(([mes, lista]) => (
              <div key={mes} className="linha-tempo-mes">
                <h3 className="dia-rotulo">{mes}</h3>
                <ol className="linha-tempo">
                  {lista.map((e) => (
                    <ItemEvolucao
                      key={e.id}
                      e={e}
                      todas={evolucoes}
                      cirurgia={cirurgia}
                      links={links}
                      aoDetalhar={() => setDetalhe(e)}
                      aoEditar={() => setCompor({ evolucao: e })}
                      aoAbrir={(i) => setVisor({ lista: e.arquivos, indice: i })}
                    />
                  ))}
                </ol>
              </div>
            ))}
          </div>
        )}
      </section>

      {compor && (
        <Compor
          paciente={p}
          evolucoes={evolucoes}
          inicial={compor}
          aoFechar={() => setCompor(null)}
          aoSalvar={() => {
            setCompor(null)
            recarregar()
          }}
        />
      )}

      {detalhe && (
        <DetalheEvolucao
          e={detalhe}
          paciente={p}
          cirurgia={cirurgia}
          links={links}
          aoFechar={() => setDetalhe(null)}
          aoEditar={() => {
            setCompor({ evolucao: detalhe })
            setDetalhe(null)
          }}
          aoAbrir={(i) => setVisor({ lista: detalhe.arquivos, indice: i })}
        />
      )}

      {parabens && <Parabens paciente={p} aoFechar={() => setParabens(false)} />}

      {visor && (
        <Visor
          lista={visor.lista}
          indice={visor.indice}
          links={links}
          aoMudar={(i) => setVisor({ ...visor, indice: i })}
          aoFechar={() => setVisor(null)}
          aoApagar={async (a) => {
            try {
              await repo.apagarArquivo(a)
              avisar('Imagem apagada')
              setVisor(null)
              recarregar()
            } catch (err) {
              avisar((err as Error).message, 'erro')
            }
          }}
        />
      )}
    </div>
  )
}

const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** Evoluções agrupadas por mês ("Novembro de 2026"), da mais nova para a mais antiga. */
function porMes(evolucoes: Evolucao[]): [string, Evolucao[]][] {
  const m = new Map<string, Evolucao[]>()
  for (const e of evolucoes) {
    const [a, mm] = e.data.split('-')
    const chave = `${MESES_LONGOS[Number(mm) - 1].replace(/^./, (c) => c.toUpperCase())} de ${a}`
    m.set(chave, [...(m.get(chave) ?? []), e])
  }
  return [...m.entries()]
}

/** PO na data de uma evolução (não hoje): "PO 6 sem". */
function poNaData(cirurgia: string | null, e: Evolucao) {
  if (!cirurgia || e.tipo === 'cirurgia' || e.data <= cirurgia) return null
  const d = diasDesde(cirurgia) - diasDesde(e.data)
  return d < 14 ? `PO ${d}d` : d < 91 ? `PO ${Math.floor(d / 7)} sem` : `PO ${Math.floor(d / 30.44)} meses`
}

function Dados({
  p,
  po,
  cirurgia,
  aoCopiar,
  aoParabens,
}: {
  p: Paciente
  po: string | null
  cirurgia: string | null
  aoCopiar: () => void
  aoParabens: () => void
}) {
  const whats = linkWhatsapp(p.telefone)
  return (
    <section className="painel lista">
      {p.nascimento && (
        <div className="linha-lista">
          <span className="linha-principal">
            <span>Nascimento</span>
            <strong>
              {dataBr(p.nascimento)} · {idade(p.nascimento)} anos
            </strong>
            <span>Próximo aniversário: {quandoAniversario(p.nascimento)}</span>
          </span>
          <button className="botao botao-secundario botao-pequeno" onClick={aoParabens}>
            🎂 Parabéns
          </button>
        </div>
      )}
      {(p.diagnostico || po) && (
        <div className="linha-lista">
          <span className="linha-principal">
            <span>Diagnóstico</span>
            <strong className="linha-quebra">{p.diagnostico || '—'}</strong>
          </span>
          {po && (
            <span className="linha-valor">
              <span className="etiqueta etiqueta-verde">{po}</span>
              {cirurgia && <small>{dataBr(cirurgia)}</small>}
            </span>
          )}
        </div>
      )}
      {p.telefone && (
        <div className="linha-lista">
          <span className="linha-principal">
            <span>Telefone</span>
            <strong>{p.telefone}</strong>
          </span>
          <a className="botao botao-secundario botao-icone" href={`tel:${soDigitos(p.telefone)}`} aria-label="Ligar">
            <IconeTelefone />
          </a>
          {whats && (
            <a className="botao botao-secundario botao-pequeno" href={whats} target="_blank" rel="noreferrer">
              WhatsApp
            </a>
          )}
        </div>
      )}
      {p.documento && (
        <div className="linha-lista">
          <span className="linha-principal">
            <span>Documento</span>
            <strong className="linha-quebra">{p.documento}</strong>
          </span>
        </div>
      )}
      {p.observacoes && (
        <div className="linha-lista">
          <span className="linha-principal">
            <span>Observações</span>
            <span className="texto-livre">{p.observacoes}</span>
          </span>
        </div>
      )}
      <button className="linha-lista" onClick={aoCopiar}>
        <IconeCopiar className="seta" />
        <span className="linha-principal">
          <strong>Copiar dados do paciente</strong>
          <span>Nome, nascimento, documento e telefone, para colar em outro sistema</span>
        </span>
      </button>
    </section>
  )
}

function Miniatura({ a, url, aoAbrir }: { a: Arquivo; url?: string; aoAbrir: () => void }) {
  const pdf = a.tipo === 'application/pdf'
  return (
    <button className="miniatura" onClick={aoAbrir} aria-label={`${pdf ? 'Abrir PDF' : 'Abrir imagem'}${a.legenda ? ` (${a.legenda})` : ''}`}>
      {pdf ? <span className="miniatura-pdf">PDF</span> : url ? <img src={url} alt="" loading="lazy" /> : <span className="esqueleto" />}
      {a.legenda && <span className="miniatura-etiqueta">{a.legenda}</span>}
    </button>
  )
}

function ItemEvolucao({
  e,
  todas,
  cirurgia,
  links,
  aoDetalhar,
  aoEditar,
  aoAbrir,
}: {
  e: Evolucao
  todas: Evolucao[]
  cirurgia: string | null
  links: Record<string, string>
  aoDetalhar: () => void
  aoEditar: () => void
  aoAbrir: (i: number) => void
}) {
  const po = poNaData(cirurgia, e)
  const numeroRetorno = e.tipo === 'retorno' ? rotuloRetorno(todas, e.data, e.id).match(/^(\d+º retorno)/)?.[1] : null
  return (
    <li className="evolucao" data-tipo={e.tipo}>
      <button className="evolucao-abrir" onClick={aoDetalhar} aria-label={`Abrir ${rotuloTipo(e.tipo)} de ${dataBr(e.data)}`} />
      <div className="evolucao-topo">
        <span className="evolucao-tipo">{numeroRetorno ?? rotuloTipo(e.tipo)}</span>
        {po && <span className="etiqueta">{po}</span>}
        <span className="espaco" />
        <time className="discreto" dateTime={e.data}>
          {diasDesde(e.data) < 7 ? quando(e.data) : dataBr(e.data)}
        </time>
        <button className="botao botao-fantasma botao-icone botao-icone-pequeno evolucao-acima" onClick={aoEditar} aria-label="Editar evolução">
          <IconeReticencias />
        </button>
      </div>
      {linhaAtendimento(e) && <p className="evolucao-local">{linhaAtendimento(e)}</p>}
      {e.texto && <p className="texto-livre evolucao-texto">{e.texto}</p>}
      {e.arquivos.length > 0 && (
        <div className="galeria evolucao-acima">
          {e.arquivos.map((a, i) => (
            <Miniatura key={a.id} a={a} url={links[a.miniatura ?? a.caminho]} aoAbrir={() => aoAbrir(i)} />
          ))}
        </div>
      )}
    </li>
  )
}

function DetalheEvolucao({
  e,
  paciente,
  cirurgia,
  links,
  aoFechar,
  aoEditar,
  aoAbrir,
}: {
  e: Evolucao
  paciente: Paciente
  cirurgia: string | null
  links: Record<string, string>
  aoFechar: () => void
  aoEditar: () => void
  aoAbrir: (i: number) => void
}) {
  const po = e.tipo === 'cirurgia' ? null : poNaData(cirurgia, e)
  const avisar = useAviso()
  return (
    <Folha aberta aoFechar={aoFechar} titulo={rotuloTipo(e.tipo)}>
      <div className="pilha">
        <div className="detalhe-cabecalho" data-tipo={e.tipo}>
          <strong>{paciente.nome}</strong>
          <span>
            {dataLonga(e.data)} de {e.data.slice(0, 4)}
            {po ? ` · ${po}` : ''}
          </span>
          {linhaAtendimento(e) && <span>{linhaAtendimento(e)}</span>}
        </div>
        {e.texto ? <p className="texto-livre detalhe-texto">{e.texto}</p> : <p className="discreto">Sem texto.</p>}
        {e.arquivos.length > 0 && (
          <div className="galeria galeria-grande">
            {e.arquivos.map((a, i) => (
              <Miniatura key={a.id} a={a} url={links[a.miniatura ?? a.caminho]} aoAbrir={() => aoAbrir(i)} />
            ))}
          </div>
        )}
        <div className="acoes-grandes">
          <button className="botao botao-primario botao-grande" onClick={aoEditar}>
            Editar
          </button>
          <button
            className="botao botao-secundario botao-grande"
            onClick={async () => {
              const texto = [
                `${rotuloTipo(e.tipo)} · ${dataBr(e.data)}`,
                paciente.nome,
                linhaAtendimento(e),
                '',
                e.texto,
              ]
                .filter((x) => x !== null && x !== undefined)
                .join('\n')
              await navigator.clipboard.writeText(texto).catch(() => {})
              avisar('Evolução copiada')
            }}
          >
            <IconeCopiar /> Copiar
          </button>
        </div>
      </div>
    </Folha>
  )
}

function Compor({
  paciente,
  evolucoes,
  inicial,
  aoFechar,
  aoSalvar,
}: {
  paciente: Paciente
  evolucoes: Evolucao[]
  inicial: { evolucao?: Evolucao; tipo?: TipoEvolucao; arquivos?: File[] }
  aoFechar: () => void
  aoSalvar: () => void
}) {
  const ev = inicial.evolucao
  const [tipo, setTipo] = useState<TipoEvolucao>(ev?.tipo ?? inicial.tipo ?? 'evolucao')
  const [data, setData] = useState(ev?.data ?? hojeLocal())
  const [texto, setTexto] = useState(ev?.texto ?? '')
  const [hospital, setHospital] = useState(ev?.hospital ?? '')
  const [cidade, setCidade] = useState(ev?.cidade ?? CIDADE_PADRAO)
  const [codigo, setCodigo] = useState(ev?.codigo_atendimento ?? '')
  const [cidadeTocada, setCidadeTocada] = useState(Boolean(ev?.cidade))
  const hospitais = Object.keys(hospitaisConhecidos())
  const [subarea, setSubarea] = useState<SubareaCirurgia>('trauma')
  const [residencia, setResidencia] = useState(residenciaPadrao())
  // Evolução de cirurgia já salva: traz a subárea e a marca de residência do livro de cirurgias.
  useEffect(() => {
    if (!ev || ev.tipo !== 'cirurgia') return
    repo.cirurgiaDaEvolucao(ev.id).then(
      (c) => {
        if (!c) return
        setSubarea(c.subarea)
        setResidencia(c.residencia)
      },
      () => {},
    )
  }, [ev])
  const [arquivos, setArquivos] = useState<File[]>(inicial.arquivos ?? [])
  const [etiquetas, setEtiquetas] = useState<(string | null)[]>(() => (inicial.arquivos ?? []).map(() => null))
  const retorno = rotuloRetorno(evolucoes, data, ev?.id)
  /** Etiqueta que uma imagem nova recebe, pelo tipo da evolução. */
  const etiquetaPadrao = (): string | null =>
    tipo === 'retorno' ? retorno : tipo === 'cirurgia' ? 'Pós-op' : null
  /** Clicou num chip: "Retorno" vira o rótulo completo calculado ("2º retorno · PO 6 sem"). */
  const valorEtiqueta = (t: string) => (t === 'Retorno' ? retorno : t)
  const [previas, setPrevias] = useState<string[]>([])
  const [progresso, setProgresso] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [apagar, setApagar] = useState(false)
  const avisar = useAviso()

  // Mudou o tipo ou a data: imagens sem etiqueta (ou com a de retorno) acompanham o novo rótulo.
  useEffect(() => {
    setEtiquetas((l) => l.map((x) => (x == null || ehEtiquetaRetorno(x) ? etiquetaPadrao() : x)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipo, data])

  useEffect(() => {
    const urls = arquivos.map((f) => (f.type.startsWith('image/') ? URL.createObjectURL(f) : ''))
    setPrevias(urls)
    return () => urls.forEach((u) => u && URL.revokeObjectURL(u))
  }, [arquivos])

  const salvar = useCallback(async () => {
    if (!texto.trim() && arquivos.length === 0 && !ev) return setErro('Escreva algo ou anexe uma imagem.')
    setErro(null)
    try {
      setProgresso('Salvando…')
      const campos = {
        paciente_id: paciente.id,
        tipo,
        data,
        texto: texto.trim(),
        hospital: hospital.trim() || null,
        cidade: hospital.trim() || codigo.trim() ? cidade.trim() || CIDADE_PADRAO : null,
        codigo_atendimento: codigo.trim() || null,
      }
      const salva = await repo.salvarEvolucao(campos, ev?.id)
      lembrarHospital(campos.hospital, campos.cidade)
      // Cirurgia entra (ou se atualiza) no livro de cirurgias; se deixou de ser cirurgia, sai dele.
      if (tipo === 'cirurgia') {
        await repo.salvarCirurgiaDaEvolucao({
          evolucao_id: salva.id,
          paciente_id: paciente.id,
          data,
          subarea,
          residencia,
          hospital: campos.hospital,
          descricao: texto.trim().split('\n')[0].slice(0, 300) || paciente.diagnostico,
        })
        lembrarResidencia(residencia)
      } else if (ev?.tipo === 'cirurgia') {
        const antiga = await repo.cirurgiaDaEvolucao(salva.id)
        if (antiga) await repo.apagarCirurgia(antiga.id)
      }
      const falhas: string[] = []
      for (let i = 0; i < arquivos.length; i++) {
        setProgresso(`Enviando ${i + 1} de ${arquivos.length} (${tamanhoLegivel(arquivos[i].size)}, original)…`)
        try {
          await repo.enviarArquivo(paciente.id, salva.id, { ...(await prepararArquivo(arquivos[i])), legenda: etiquetas[i] ?? null })
        } catch (err) {
          falhas.push((err as Error).message)
        }
      }
      if (falhas.length) avisar(`Não subiu: ${falhas[0]}${falhas.length > 1 ? ` (+${falhas.length - 1})` : ''}`, 'erro')
      else avisar(ev ? 'Evolução atualizada' : 'Evolução salva')
      aoSalvar()
    } catch (err) {
      setErro((err as Error).message)
      setProgresso(null)
    }
  }, [arquivos, etiquetas, avisar, aoSalvar, data, ev, paciente, texto, tipo, hospital, cidade, codigo, subarea, residencia])

  const confirmarApagar = async () => {
    if (!ev) return
    try {
      await repo.apagarEvolucao(ev)
      avisar('Evolução apagada')
      aoSalvar()
    } catch (err) {
      setErro((err as Error).message)
    }
  }

  return (
    <Folha aberta aoFechar={() => !progresso && aoFechar()} titulo={ev ? 'Editar evolução' : paciente.nome}>
      <div className="pilha">
        <div className="fichas-opcao" role="group" aria-label="Tipo">
          {TIPOS.map((t) => (
            <button key={t.valor} type="button" className="pilula" aria-pressed={tipo === t.valor} onClick={() => setTipo(t.valor)}>
              {t.rotulo}
            </button>
          ))}
        </div>
        {tipo === 'cirurgia' && (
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
        <div className="grade-campos">
          <label className="campo">
            <span className="campo-rotulo">{tipo === 'cirurgia' ? 'Data da cirurgia' : 'Data'}</span>
            <input className="entrada" type="date" value={data} max="2100-12-31" onChange={(e) => setData(e.target.value || hojeLocal())} />
          </label>
          <label className="campo">
            <span className="campo-rotulo">Código de atendimento</span>
            <input
              className="entrada"
              autoComplete="off"
              autoCapitalize="characters"
              maxLength={60}
              placeholder="Ex.: 1234567"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
            />
          </label>
        </div>
        <div className="grade-campos">
          <label className="campo">
            <span className="campo-rotulo">Hospital</span>
            <input
              className="entrada"
              list="hospitais-usados"
              autoComplete="off"
              autoCapitalize="words"
              maxLength={160}
              placeholder="Onde foi atendido"
              value={hospital}
              onChange={(e) => {
                setHospital(e.target.value)
                const c = cidadeDoHospital(e.target.value)
                if (c && !cidadeTocada) setCidade(c)
              }}
            />
            <datalist id="hospitais-usados">
              {hospitais.map((h) => (
                <option key={h} value={h} />
              ))}
            </datalist>
          </label>
          <label className="campo">
            <span className="campo-rotulo">Cidade</span>
            <input
              className="entrada"
              autoComplete="off"
              autoCapitalize="words"
              maxLength={80}
              value={cidade}
              onChange={(e) => {
                setCidade(e.target.value)
                setCidadeTocada(true)
              }}
            />
          </label>
        </div>
        <label className="campo">
          <span className="campo-rotulo">Texto</span>
          <textarea
            className="area"
            rows={5}
            autoFocus={!inicial.arquivos?.length}
            placeholder={tipo === 'cirurgia' ? 'Procedimento, implante, intercorrências…' : 'Queixa, exame, conduta…'}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
        </label>
        <BotaoDitado rotulo="Ditar evolução" aoTexto={(t) => setTexto((atual) => juntarDitado(atual, t))} />

        <div className="galeria">
          {arquivos.map((_, i) => (
            <div key={i} className="anexo">
              <div className="miniatura">
                {previas[i] ? <img src={previas[i]} alt="" /> : <span className="miniatura-pdf">PDF</span>}
                <button
                  type="button"
                  className="miniatura-tirar"
                  aria-label="Tirar"
                  onClick={() => {
                    setArquivos((l) => l.filter((_, j) => j !== i))
                    setEtiquetas((l) => l.filter((_, j) => j !== i))
                  }}
                >
                  ×
                </button>
              </div>
              <div className="anexo-etiquetas" role="group" aria-label="Etiqueta da imagem">
                {ETIQUETAS_IMAGEM.map((t) => {
                  const ativo = t === 'Retorno' ? ehEtiquetaRetorno(etiquetas[i]) : etiquetas[i] === t
                  return (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={ativo}
                      onClick={() => setEtiquetas((l) => l.map((x, j) => (j === i ? (ativo ? null : valorEtiqueta(t)) : x)))}
                    >
                      {t}
                    </button>
                  )
                })}
              </div>
              {etiquetas[i] && etiquetas[i] !== 'Pré-op' && etiquetas[i] !== 'Pós-op' && etiquetas[i] !== 'Controle' && (
                <span className="anexo-rotulo">{etiquetas[i]}</span>
              )}
            </div>
          ))}
        </div>
        <CaixaArquivos
          compacta={arquivos.length > 0}
          titulo={arquivos.length ? 'Anexar mais' : 'Raio-x, foto ou PDF'}
          icone={<IconeCamera />}
          aoArquivos={(novos) => {
            setArquivos((l) => [...l, ...novos])
            setEtiquetas((l) => [...l, ...novos.map(() => etiquetaPadrao())])
          }}
        />
        {ev && ev.arquivos.length > 0 && <p className="discreto">Imagens já salvas: apague pelo visor (toque na imagem).</p>}

        {erro && (
          <p className="erro" role="alert">
            {erro}
          </p>
        )}
        <button className="botao botao-primario botao-grande botao-bloco" disabled={progresso != null} onClick={() => void salvar()}>
          {progresso ?? (ev ? 'Salvar alterações' : 'Salvar evolução')}
        </button>
        {ev &&
          (apagar ? (
            <div className="acoes">
              <button className="botao botao-perigo" onClick={() => void confirmarApagar()}>
                <IconeLixo /> Apagar evolução e imagens
              </button>
              <button className="botao botao-secundario" onClick={() => setApagar(false)}>
                Cancelar
              </button>
            </div>
          ) : (
            <button className="botao botao-fantasma notas-apagar" onClick={() => setApagar(true)}>
              <IconeLixo /> Apagar evolução
            </button>
          ))}
      </div>
    </Folha>
  )
}

function Visor({
  lista,
  indice,
  links,
  aoMudar,
  aoFechar,
  aoApagar,
}: {
  lista: Arquivo[]
  indice: number
  links: Record<string, string>
  aoMudar: (i: number) => void
  aoFechar: () => void
  aoApagar: (a: Arquivo) => Promise<void>
}) {
  const a = lista[indice]
  const [confirmar, setConfirmar] = useState(false)
  const avisar = useAviso()
  const gesto = useGestoZoom(indice, (d) => {
    if (d > 0 && indice < lista.length - 1) aoMudar(indice + 1)
    if (d < 0 && indice > 0) aoMudar(indice - 1)
  })
  const url = links[a.caminho]

  useEffect(() => {
    setConfirmar(false)
  }, [indice])

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') aoFechar()
      if (e.key === 'ArrowRight' && indice < lista.length - 1) aoMudar(indice + 1)
      if (e.key === 'ArrowLeft' && indice > 0) aoMudar(indice - 1)
    }
    document.addEventListener('keydown', tecla)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', tecla)
      document.body.style.overflow = ''
    }
  }, [aoFechar, aoMudar, indice, lista.length])

  const nomeArquivo = `raio-x-${a.criado_em.slice(0, 10)}-${a.id.slice(0, 6)}.${a.caminho.split('.').pop() ?? 'jpg'}`
  const baixar = async () => {
    try {
      const link = await repo.linkParaBaixar('pacientes', a.caminho, nomeArquivo)
      const el = document.createElement('a')
      el.href = link
      el.download = nomeArquivo
      el.rel = 'noreferrer'
      document.body.appendChild(el)
      el.click()
      el.remove()
    } catch (e) {
      avisar((e as Error).message, 'erro')
    }
  }

  return (
    <Flutuante>
      <div className="visor" role="dialog" aria-modal="true" aria-label="Imagem" onClick={(e) => e.target === e.currentTarget && aoFechar()}>
        <div className="visor-janela">
          <div className="visor-barra">
            <span className="visor-contagem">
              {a.legenda ? `${a.legenda} · ` : ''}
              {indice + 1} de {lista.length}
              <small>
                Original
                {a.largura && a.altura ? ` · ${a.largura}×${a.altura}` : ''}
                {a.bytes ? ` · ${tamanhoLegivel(a.bytes)}` : ''}
              </small>
            </span>
            <span className="espaco" />
            <button className="botao botao-fantasma botao-pequeno visor-botao" onClick={aoFechar}>
              Fechar
            </button>
          </div>
          <div className="visor-corpo">
            <div className="visor-imagem" {...gesto.eventos}>
              {a.tipo === 'application/pdf' ? (
                <span className="miniatura-pdf">PDF</span>
              ) : url ? (
                <img src={url} alt="" draggable={false} style={gesto.estilo} />
              ) : (
                <span className="discreto">Carregando…</span>
              )}
            </div>
            <div className="visor-lado">
              <button className="botao botao-primario visor-baixar" onClick={() => void baixar()}>
                <IconeDownload /> Baixar
              </button>
              {url && (
                <a className="botao botao-secundario visor-acao" href={url} target="_blank" rel="noreferrer">
                  Abrir em nova aba
                </a>
              )}
              {confirmar ? (
                <button className="botao botao-perigo visor-acao" onClick={() => void aoApagar(a)}>
                  <IconeLixo /> Confirmar
                </button>
              ) : (
                <button className="botao botao-fantasma visor-acao visor-apagar" onClick={() => setConfirmar(true)}>
                  <IconeLixo /> Apagar
                </button>
              )}
            </div>
          </div>
          <p className="visor-dica">
            {gesto.ampliado ? 'Arraste para percorrer · dois toques para voltar' : 'Pinça ou dois toques para ampliar · deslize para trocar'}
          </p>
          {lista.length > 1 && (
            <div className="visor-navegar">
              <button className="botao botao-fantasma visor-botao" disabled={indice === 0} onClick={() => aoMudar(indice - 1)}>
                ← Anterior
              </button>
              <button className="botao botao-fantasma visor-botao" disabled={indice === lista.length - 1} onClick={() => aoMudar(indice + 1)}>
                Próxima →
              </button>
            </div>
          )}
        </div>
      </div>
    </Flutuante>
  )
}

/**
 * Zoom do visor no jeito da Fotos do iPhone: pinça amplia (até 8×), um dedo arrasta a imagem
 * ampliada, dois toques alternam 1× ↔ 2,5× no ponto tocado, e deslizar para o lado (sem zoom)
 * troca de imagem. No computador, a roda do mouse amplia.
 */
function useGestoZoom(chave: unknown, aoDeslizar: (direcao: 1 | -1) => void) {
  const [t, setT] = useState({ s: 1, x: 0, y: 0 })
  const dedos = useRef(new Map<number, { x: number; y: number }>())
  const inicio = useRef<{ s: number; x: number; y: number; dist: number; cx: number; cy: number; px: number; py: number } | null>(null)
  const ultimoToque = useRef({ quando: 0, x: 0, y: 0 })
  const moveu = useRef(false)

  useEffect(() => setT({ s: 1, x: 0, y: 0 }), [chave])

  const limitar = (s: number) => Math.min(8, Math.max(1, s))

  const recomecar = () => {
    const pts = [...dedos.current.values()]
    if (pts.length === 0) return (inicio.current = null)
    const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length
    const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length
    const dist = pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0
    setT((atual) => {
      inicio.current = { ...atual, dist, cx, cy, px: cx, py: cy }
      return atual
    })
  }

  const eventos = {
    onPointerDown: (e: React.PointerEvent) => {
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      moveu.current = false
      recomecar()
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!dedos.current.has(e.pointerId) || !inicio.current) return
      dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const pts = [...dedos.current.values()]
      const i = inicio.current
      const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length
      const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length
      if (Math.hypot(cx - i.px, cy - i.py) > 6) moveu.current = true
      if (pts.length > 1 && i.dist > 0) {
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
        const s = limitar(i.s * (dist / i.dist))
        setT({ s, x: i.x + (cx - i.cx), y: i.y + (cy - i.cy) })
      } else if (i.s > 1) {
        setT({ s: i.s, x: i.x + (cx - i.cx), y: i.y + (cy - i.cy) })
      }
    },
    onPointerUp: (e: React.PointerEvent) => {
      const i = inicio.current
      const ponto = dedos.current.get(e.pointerId)
      dedos.current.delete(e.pointerId)
      if (dedos.current.size > 0) return recomecar()
      inicio.current = null
      if (!i || !ponto) return
      // Deslizar para o lado sem zoom: troca de imagem.
      if (i.s <= 1.01 && dedos.current.size === 0) {
        const dx = ponto.x - i.px
        if (Math.abs(dx) > 60 && Math.abs(ponto.y - i.py) < 80) return aoDeslizar(dx < 0 ? 1 : -1)
      }
      if (t.s <= 1.01) setT({ s: 1, x: 0, y: 0 })
      // Dois toques rápidos: amplia no ponto (ou volta ao normal).
      if (!moveu.current) {
        const agora = Date.now()
        const u = ultimoToque.current
        if (agora - u.quando < 300 && Math.hypot(ponto.x - u.x, ponto.y - u.y) < 30) {
          ultimoToque.current = { quando: 0, x: 0, y: 0 }
          const caixa = (e.currentTarget as HTMLElement).getBoundingClientRect()
          const ox = ponto.x - (caixa.left + caixa.width / 2)
          const oy = ponto.y - (caixa.top + caixa.height / 2)
          setT((atual) => (atual.s > 1.01 ? { s: 1, x: 0, y: 0 } : { s: 2.5, x: -ox * 1.5, y: -oy * 1.5 }))
        } else ultimoToque.current = { quando: agora, x: ponto.x, y: ponto.y }
      }
    },
    onPointerCancel: (e: React.PointerEvent) => {
      dedos.current.delete(e.pointerId)
      recomecar()
    },
    onWheel: (e: React.WheelEvent) => {
      setT((atual) => {
        const s = limitar(atual.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15))
        return s <= 1.01 ? { s: 1, x: 0, y: 0 } : { ...atual, s }
      })
    },
  }

  return {
    eventos,
    ampliado: t.s > 1.01,
    estilo: {
      transform: `translate3d(${t.x}px, ${t.y}px, 0) scale(${t.s})`,
      transition: inicio.current ? 'none' : 'transform 180ms ease-out',
    } as React.CSSProperties,
  }
}
