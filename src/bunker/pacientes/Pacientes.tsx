import { useMemo, useState } from 'react'
import { repo } from '../dados/repo'
import { rota } from '../app/rota'
import { Carregando, Falha, useDados, Vazio } from '../ui/componentes'
import { IconeBusca, IconeMais, IconePacientes, IconeSeta } from '../ui/icones'
import { quando } from '../ui/formato'
import { diasParaAniversario, idade, normalizar, posOperatorio, quandoAniversario, soDigitos } from './util'
import { CartaoAniversarios } from './Parabens'
import type { PacienteResumo } from '../dados/tipos'

type Ordem = 'recentes' | 'nome'

export function Pacientes() {
  const { dados, erro, carregando, recarregar } = useDados(() => repo.pacientes())
  const [busca, setBusca] = useState('')
  const [ordem, setOrdem] = useState<Ordem>('recentes')

  const lista = useMemo(() => {
    if (!dados) return []
    const termo = normalizar(busca.trim())
    const digitos = soDigitos(busca)
    const achados = termo
      ? dados.filter(
          (p) =>
            normalizar(p.nome).includes(termo) ||
            normalizar(p.diagnostico).includes(termo) ||
            normalizar(p.atendimentos).includes(termo) ||
            (digitos.length >= 3 && (soDigitos(p.telefone).includes(digitos) || soDigitos(p.documento).includes(digitos))) ||
            normalizar(p.documento).includes(termo),
        )
      : dados
    return [...achados].sort((a, b) =>
      ordem === 'nome'
        ? a.nome.localeCompare(b.nome, 'pt-BR')
        : (b.ultima_data ?? b.criado_em).localeCompare(a.ultima_data ?? a.criado_em),
    )
  }, [dados, busca, ordem])

  return (
    <div className="pagina">
      <header className="cabecalho-linha">
        <div className="cabecalho">
          <p className="sobrescrito">{dados ? `${dados.length} ${dados.length === 1 ? 'paciente' : 'pacientes'}` : 'Consultório'}</p>
          <h1 className="titulo">Pacientes</h1>
        </div>
        <div className="acoes">
          <a className="botao botao-secundario" href={rota('/rascunho')}>
            Rascunho
          </a>
          <a className="botao botao-secundario" href={rota('/cirurgias')}>
            Cirurgias
          </a>
          <a className="botao botao-primario" href={rota('/pacientes/novo')}>
            <IconeMais /> Novo
          </a>
        </div>
      </header>

      <div className="busca">
        <IconeBusca />
        <input
          className="entrada"
          type="search"
          inputMode="search"
          enterKeyHint="search"
          placeholder="Nome, telefone, documento, código ou hospital"
          aria-label="Buscar paciente"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>

      {dados && !busca && <CartaoAniversarios pacientes={dados} />}

      {erro != null && <Falha erro={erro} tentar={recarregar} />}
      {carregando && !dados && <Carregando linhas={4} />}

      {dados && dados.length > 0 && (
        <div className="linha">
          <span className="discreto espaco">{busca ? `${lista.length} encontrado${lista.length === 1 ? '' : 's'}` : ''}</span>
          <div className="segmentado" role="group" aria-label="Ordenar">
            <button aria-pressed={ordem === 'recentes'} onClick={() => setOrdem('recentes')}>
              Recentes
            </button>
            <button aria-pressed={ordem === 'nome'} onClick={() => setOrdem('nome')}>
              A–Z
            </button>
          </div>
        </div>
      )}

      {dados && dados.length === 0 && (
        <Vazio icone={<IconePacientes />} titulo="Nenhum paciente ainda">
          <p className="subtitulo">Cadastre o primeiro: nome, nascimento, documento e telefone. As evoluções e os raio-x entram na ficha.</p>
          <a className="botao botao-primario" href={rota('/pacientes/novo')}>
            <IconeMais /> Cadastrar paciente
          </a>
        </Vazio>
      )}

      {lista.length > 0 && (
        <div className="painel lista">
          {lista.map((p) => (
            <LinhaPaciente key={p.id} p={p} />
          ))}
        </div>
      )}

      {dados && dados.length > 0 && lista.length === 0 && (
        <p className="painel painel-corpo discreto">
          Ninguém com “{busca}”.{' '}
          <a href={rota(`/pacientes/novo?nome=${encodeURIComponent(busca.trim())}`)}>Cadastrar com esse nome</a>
        </p>
      )}
    </div>
  )
}

function LinhaPaciente({ p }: { p: PacienteResumo }) {
  const anos = idade(p.nascimento)
  const po = posOperatorio(p.cirurgia_data)
  const detalhes = [anos != null ? `${anos} anos` : null, p.diagnostico].filter(Boolean).join(' · ')
  return (
    <a className="linha-lista" href={rota(`/pacientes/${p.id}`)}>
      <span className="avatar" aria-hidden="true">
        {iniciais(p.nome)}
      </span>
      <span className="linha-principal">
        <strong>{p.nome}</strong>
        {detalhes && <span className="linha-quebra">{detalhes}</span>}
      </span>
      <span className="linha-valor">
        {(diasParaAniversario(p.nascimento) ?? 99) <= 7 && (
          <span className="etiqueta etiqueta-aniversario">🎂 {quandoAniversario(p.nascimento)}</span>
        )}
        {po && <span className="etiqueta etiqueta-verde">{po}</span>}
        {p.ultima_data && <small>{quando(p.ultima_data)}</small>}
      </span>
      <IconeSeta className="seta" />
    </a>
  )
}

export function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  if (partes.length === 0) return '?'
  const primeira = partes[0][0]
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : ''
  return (primeira + ultima).toUpperCase()
}
