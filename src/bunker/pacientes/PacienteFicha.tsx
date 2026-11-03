import { useCallback, useEffect, useRef, useState } from 'react'
import { repo } from '../dados/repo'
import { rota } from '../app/rota'
import { Carregando, Falha, Flutuante, Folha, useAviso, useDados, Voltar } from '../ui/componentes'
import { IconeCamera, IconeCopiar, IconeLixo, IconeMais, IconeReticencias, IconeTelefone } from '../ui/icones'
import { hojeLocal, quando } from '../ui/formato'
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
  dataBr, diasDesde, idade, linkWhatsapp, posOperatorio, prepararArquivo, rotuloTipo, soDigitos, tamanhoLegivel } from './util'

async function carregar(id: string) {
  const [paciente, evolucoes] = await Promise.all([repo.paciente(id), repo.evolucoes(id)])
  return { paciente, evolucoes }
}

export function PacienteFicha({ id }: { id: string }) {
  const { dados, erro, carregando, recarregar } = useDados(() => carregar(id), [id])
  const [links, setLinks] = useState<Record<string, string>>({})
  const [compor, setCompor] = useState<{ evolucao?: Evolucao; tipo?: TipoEvolucao; arquivos?: File[] } | null>(null)
  const [visor, setVisor] = useState<{ lista: Arquivo[]; indice: number } | null>(null)
  const entradaFoto = useRef<HTMLInputElement>(null)
  const avisar = useAviso()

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
        </div>
        <a className="botao botao-secundario botao-pequeno" href={rota(`/pacientes/${p.id}/editar`)}>
          Editar
        </a>
      </header>

      <Dados p={p} po={posOperatorio(cirurgia)} cirurgia={cirurgia} aoCopiar={() => void copiarDados()} />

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
            if (arquivos.length) setCompor({ tipo: 'raio-x', arquivos })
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
          <ol className="linha-tempo">
            {evolucoes.map((e) => (
              <ItemEvolucao
                key={e.id}
                e={e}
                cirurgia={cirurgia}
                links={links}
                aoEditar={() => setCompor({ evolucao: e })}
                aoAbrir={(i) => setVisor({ lista: e.arquivos, indice: i })}
              />
            ))}
          </ol>
        )}
      </section>

      {compor && (
        <Compor
          paciente={p}
          inicial={compor}
          aoFechar={() => setCompor(null)}
          aoSalvar={() => {
            setCompor(null)
            recarregar()
          }}
        />
      )}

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

function Dados({ p, po, cirurgia, aoCopiar }: { p: Paciente; po: string | null; cirurgia: string | null; aoCopiar: () => void }) {
  const whats = linkWhatsapp(p.telefone)
  return (
    <section className="painel lista">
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
    <button className="miniatura" onClick={aoAbrir} aria-label={pdf ? 'Abrir PDF' : 'Abrir imagem'}>
      {pdf ? <span className="miniatura-pdf">PDF</span> : url ? <img src={url} alt="" loading="lazy" /> : <span className="esqueleto" />}
    </button>
  )
}

function ItemEvolucao({
  e,
  cirurgia,
  links,
  aoEditar,
  aoAbrir,
}: {
  e: Evolucao
  cirurgia: string | null
  links: Record<string, string>
  aoEditar: () => void
  aoAbrir: (i: number) => void
}) {
  // PO na data desta evolução (não hoje): "retorno PO 6 sem".
  const po =
    cirurgia && e.tipo !== 'cirurgia' && e.data > cirurgia
      ? (() => {
          const d = diasDesde(cirurgia) - diasDesde(e.data)
          return d < 14 ? `PO ${d}d` : d < 91 ? `PO ${Math.floor(d / 7)} sem` : `PO ${Math.floor(d / 30.44)} meses`
        })()
      : null
  return (
    <li className="evolucao" data-tipo={e.tipo}>
      <div className="evolucao-topo">
        <span className="evolucao-tipo">{rotuloTipo(e.tipo)}</span>
        {po && <span className="etiqueta">{po}</span>}
        <span className="espaco" />
        <time className="discreto" dateTime={e.data}>
          {diasDesde(e.data) < 7 ? quando(e.data) : dataBr(e.data)}
        </time>
        <button className="botao botao-fantasma botao-icone botao-icone-pequeno" onClick={aoEditar} aria-label="Editar evolução">
          <IconeReticencias />
        </button>
      </div>
      {linhaAtendimento(e) && <p className="evolucao-local">{linhaAtendimento(e)}</p>}
      {e.texto && <p className="texto-livre">{e.texto}</p>}
      {e.arquivos.length > 0 && (
        <div className="galeria">
          {e.arquivos.map((a, i) => (
            <Miniatura key={a.id} a={a} url={links[a.miniatura ?? a.caminho]} aoAbrir={() => aoAbrir(i)} />
          ))}
        </div>
      )}
    </li>
  )
}

function Compor({
  paciente,
  inicial,
  aoFechar,
  aoSalvar,
}: {
  paciente: Paciente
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
  const [previas, setPrevias] = useState<string[]>([])
  const [progresso, setProgresso] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [apagar, setApagar] = useState(false)
  const entrada = useRef<HTMLInputElement>(null)
  const avisar = useAviso()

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
          await repo.enviarArquivo(paciente.id, salva.id, await prepararArquivo(arquivos[i]))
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
  }, [arquivos, avisar, aoSalvar, data, ev, paciente, texto, tipo, hospital, cidade, codigo, subarea, residencia])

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

        <div className="galeria">
          {arquivos.map((_, i) => (
            <div key={i} className="miniatura">
              {previas[i] ? <img src={previas[i]} alt="" /> : <span className="miniatura-pdf">PDF</span>}
              <button
                type="button"
                className="miniatura-tirar"
                aria-label="Tirar"
                onClick={() => setArquivos((l) => l.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </div>
          ))}
          <button type="button" className="miniatura miniatura-adicionar" onClick={() => entrada.current?.click()}>
            <IconeCamera />
            <span>Anexar</span>
          </button>
          <input
            ref={entrada}
            type="file"
            accept="image/*,application/pdf"
            multiple
            hidden
            onChange={(e) => {
              const novos = [...(e.target.files ?? [])]
              e.target.value = ''
              setArquivos((l) => [...l, ...novos])
            }}
          />
        </div>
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
  const [zoom, setZoom] = useState(false)
  const toque = useRef<number | null>(null)
  const url = links[a.caminho]

  useEffect(() => {
    setConfirmar(false)
    setZoom(false)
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

  return (
    <Flutuante>
      <div className="visor" role="dialog" aria-modal="true" aria-label="Imagem">
        <div className="visor-barra">
          <span className="visor-contagem">
            {indice + 1} de {lista.length}
            <small>
              Original
              {a.largura && a.altura ? ` · ${a.largura}×${a.altura}` : ''}
              {a.bytes ? ` · ${tamanhoLegivel(a.bytes)}` : ''}
            </small>
          </span>
          <span className="espaco" />
          {url && (
            <a className="botao botao-fantasma botao-pequeno visor-botao" href={url} target="_blank" rel="noreferrer">
              Abrir original
            </a>
          )}
          {confirmar ? (
            <button className="botao botao-perigo botao-pequeno visor-botao" onClick={() => void aoApagar(a)}>
              Confirmar
            </button>
          ) : (
            <button className="botao botao-fantasma botao-icone visor-botao" aria-label="Apagar imagem" onClick={() => setConfirmar(true)}>
              <IconeLixo />
            </button>
          )}
          <button className="botao botao-fantasma botao-pequeno visor-botao" onClick={aoFechar}>
            Fechar
          </button>
        </div>
        <div
          className="visor-imagem"
          data-zoom={zoom}
          onTouchStart={(e) => (toque.current = !zoom && e.touches.length === 1 ? e.touches[0].clientX : null)}
          onTouchEnd={(e) => {
            if (toque.current == null) return
            const dx = e.changedTouches[0].clientX - toque.current
            toque.current = null
            if (dx < -60 && indice < lista.length - 1) aoMudar(indice + 1)
            if (dx > 60 && indice > 0) aoMudar(indice - 1)
          }}
        >
          {a.tipo === 'application/pdf' ? (
            <a className="botao botao-secundario" href={url} target="_blank" rel="noreferrer">
              Abrir PDF
            </a>
          ) : url ? (
            <img
              src={url}
              alt=""
              onClick={() => setZoom((z) => !z)}
              title={zoom ? 'Toque para caber na tela' : 'Toque para ver no tamanho real'}
            />
          ) : (
            <span className="discreto">Carregando…</span>
          )}
        </div>
        <p className="visor-dica">{zoom ? 'Tamanho real · arraste para percorrer · toque para voltar' : 'Toque na imagem para ver no tamanho real'}</p>
        {lista.length > 1 && (
          <div className="visor-navegar">
            <button className="botao botao-fantasma visor-botao" disabled={indice === 0} onClick={() => aoMudar(indice - 1)}>
              ← Anterior
            </button>
            <button
              className="botao botao-fantasma visor-botao"
              disabled={indice === lista.length - 1}
              onClick={() => aoMudar(indice + 1)}
            >
              Próxima →
            </button>
          </div>
        )}
      </div>
    </Flutuante>
  )
}
