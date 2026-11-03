// Repositório em memória — SOMENTE para `npm run demo` (revisar o design sem Supabase).
// O vite.config.ts recusa build de produção com VITE_DEMO ligado. Os dados de exemplo
// são fictícios, gerados a partir das referências da planilha, e somem ao recarregar.

import { FICHAS } from '../treino/bloco1'
import { pacoteBloco1, type PacotePlano } from '../treino/importacao'
import type {
  CategoriaDiario,
  Exercicio,
  Ficha,
  Item,
  Arquivo,
  RascunhoEvolucao,
  RascunhoPaciente,
  ArquivoPessoal,
  Compromisso,
  NoProjeto,
  Cirurgia,
  Pendencia,
  Evolucao,
  MetasCorpo,
  Paciente,
  Nota,
  PesoCorporal,
  Plano,
  RegistroDiario,
  Repositorio,
  Serie,
  SerieComContexto,
  Sessao,
} from './tipos'

const id = () => crypto.randomUUID()
const espera = () => new Promise((r) => setTimeout(r, 120))

type Banco = {
  exercicios: Exercicio[]
  planos: Plano[]
  fichas: Ficha[]
  itens: Item[]
  sessoes: Sessao[]
  series: Serie[]
  pesos: PesoCorporal[]
  metas: MetasCorpo | null
  categorias: CategoriaDiario[]
  registros: RegistroDiario[]
  notas: Nota[]
  pacientes: Paciente[]
  evolucoes: Omit<Evolucao, 'arquivos'>[]
  arquivos: Arquivo[]
  blobs: Record<string, string>
  cirurgias: Cirurgia[]
  compromissos: Compromisso[]
  nos: NoProjeto[]
  pessoais: ArquivoPessoal[]
  rascunhoPac: RascunhoPaciente[]
  rascunhoEv: RascunhoEvolucao[]
}

function vazio(): Banco {
  return {
    exercicios: [],
    planos: [],
    fichas: [],
    itens: [],
    sessoes: [],
    series: [],
    pesos: [],
    metas: null,
    categorias: [],
    registros: [],
    notas: [],
    pacientes: [],
    evolucoes: [],
    arquivos: [],
    blobs: {},
    cirurgias: [],
    compromissos: [],
    nos: [],
    pessoais: [],
    rascunhoPac: [],
    rascunhoEv: [],
  }
}

function importar(b: Banco, pacote: PacotePlano) {
  for (const e of pacote.exercicios) {
    if (b.exercicios.some((x) => x.nome === e.nome)) continue
    b.exercicios.push({
      id: id(),
      nome: e.nome,
      grupo: e.grupo,
      unilateral: Boolean(e.unilateral),
      soma_peso_corporal: Boolean(e.somaPesoCorporal),
      arquivado: false,
    })
  }
  b.planos.forEach((p) => (p.ativo = false))
  const plano: Plano = {
    id: id(),
    nome: pacote.plano.nome,
    descricao: pacote.plano.descricao,
    regras: pacote.plano.regras,
    rodadas: pacote.plano.rodadas,
    versao: 1,
    ativo: true,
  }
  b.planos.push(plano)
  pacote.fichas.forEach((f, i) => {
    const ficha: Ficha = { id: id(), plano_id: plano.id, nome: f.nome, tipo: f.tipo, minutos: f.minutos, conteudo: f.conteudo, ordem: i + 1 }
    b.fichas.push(ficha)
    f.itens.forEach((it, j) =>
      b.itens.push({
        id: id(),
        ficha_id: ficha.id,
        exercicio_id: b.exercicios.find((e) => e.nome === it.exercicio)!.id,
        par: it.par,
        ordem: j + 1,
        prescricao_texto: it.prescricao,
        principal_series: it.principalSeries,
        principal_min: it.principalMin,
        principal_max: it.principalMax,
        apoio_series: it.apoioSeries,
        apoio_min: it.apoioMin,
        apoio_max: it.apoioMax,
        por_lado: it.porLado,
        descanso_s: it.descansoS,
        referencia_texto: it.referencia,
        referencia_kg: it.referenciaKg,
        referencia_reps: it.referenciaReps,
        referencia_carga_adicional: it.referenciaCargaAdicional,
      }),
    )
  })
  const m = pacote.metas
  b.metas ??= {
    peso_inicial_kg: m.pesoInicialKg,
    altura_cm: m.alturaCm,
    idade: m.idade,
    fator_atividade: m.fatorAtividade,
    gasto_repouso_kcal: m.gastoRepousoKcal,
    manutencao_kcal: m.manutencaoKcal,
    kcal: m.kcal,
    proteina_g: m.proteinaG,
    gordura_g: m.gorduraG,
    carboidrato_g: m.carboidratoG,
    creatina_g: m.creatinaG,
    objetivo: m.objetivo,
    ritmo_min_pct: m.ritmoMinPct,
    ritmo_max_pct: m.ritmoMaxPct,
  }
}

/** Seis treinos fictícios (rodada 1 e metade da 2) para o design ter algo a mostrar. */
function semearHistoricoFicticio(b: Banco) {
  importar(b, pacoteBloco1())
  const fichas = [...b.fichas].sort((a, c) => a.ordem - c.ordem)
  const hoje = new Date()
  const dias = [16, 14, 11, 9, 6, 4]
  dias.forEach((diasAtras, k) => {
    const ficha = fichas[k % 4]
    const rodada = k < 4 ? 1 : 2
    const inicio = new Date(hoje)
    inicio.setDate(hoje.getDate() - diasAtras)
    inicio.setHours(18, 30, 0, 0)
    const sessao: Sessao = {
      id: id(),
      plano_id: ficha.plano_id,
      ficha_id: ficha.id,
      ficha_nome: ficha.nome,
      rodada,
      iniciada_em: inicio.toISOString(),
      concluida_em: new Date(inicio.getTime() + 52 * 60_000).toISOString(),
      observacoes: null,
    }
    b.sessoes.push(sessao)
    let minuto = 0
    for (const item of b.itens.filter((i) => i.ficha_id === ficha.id)) {
      const base = item.referencia_kg ?? 20
      const total = (item.principal_series ?? 0) + item.apoio_series
      for (let s = 0; s < total; s++) {
        const principal = s < (item.principal_series ?? 0)
        const kg = principal ? base + rodada * 2.5 : Math.round((base * 0.9 + rodada * 2.5) / 2.5) * 2.5
        const reps = principal ? (item.principal_max ?? 6) - (rodada === 1 ? 1 : 0) : item.apoio_max - s
        minuto += 2
        b.series.push({
          id: id(),
          sessao_id: sessao.id,
          exercicio_id: item.exercicio_id,
          item_id: item.id,
          numero: s + 1,
          tipo: item.principal_series ? (principal ? 'principal' : 'apoio') : 'normal',
          kg,
          reps: Math.max(reps, item.apoio_min),
          rir: rodada === 1 ? 3 : 2,
          rpe: null,
          descanso_s: item.descanso_s,
          lado: null,
          observacao: null,
          feita_em: new Date(inicio.getTime() + minuto * 60_000).toISOString(),
        })
      }
    }
  })
  const pesos = [69, 69.2, 69.1, 69.5, 69.6]
  pesos.forEach((kg, i) => {
    const d = new Date(hoje)
    d.setDate(hoje.getDate() - (pesos.length - 1 - i) * 7)
    b.pesos.push({ id: id(), medido_em: d.toISOString().slice(0, 10), kg, observacao: null })
  })
  const r = (dias: number, titulo: string | null, texto: string, categoria: string, humor: number, etiquetas: string[]) => {
    const d = new Date(hoje)
    d.setDate(hoje.getDate() - dias)
    d.setHours(22, 10)
    b.registros.push({ id: id(), escrito_em: d.toISOString(), titulo, texto, categoria, humor, etiquetas })
  }
  r(0, 'Exemplo de registro', 'Texto fictício do modo demonstração. Nada aqui é real nem é salvo.', 'Reflexão', 4, ['demo'])
  r(2, null, 'Outro registro fictício, curto, como um pensamento rápido.', 'Ideia', 3, [])
  r(5, 'Aprendizado de exemplo', 'Registros longos também cabem aqui, com quantos parágrafos forem necessários.\n\nSegundo parágrafo.', 'Aprendizado', 5, ['estudo'])
  r(30, null, 'Exemplo fictício: lembrança de um mês atrás, para ver o cartão "Há cerca de um mês".', 'Neutro', 2, ['exemplo'])
  // Pacientes fictícios (nomes inventados).
  const diaIso = (dias: number) => {
    const d = new Date(hoje)
    d.setDate(hoje.getDate() - dias)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const pac = (nome: string, nasc: string, diag: string, eventos: [number, Evolucao['tipo'], string][]) => {
    const pid = id()
    const agora = new Date().toISOString()
    b.pacientes.push({
      id: pid,
      nome,
      nascimento: nasc,
      documento: '000.000.000-00',
      telefone: '(41) 99999-0000',
      diagnostico: diag,
      observacoes: null,
      arquivado: false,
      criado_em: agora,
      atualizado_em: agora,
    })
    for (const [dias, tipo, texto] of eventos)
      b.evolucoes.push({
        id: id(),
        paciente_id: pid,
        data: diaIso(dias),
        tipo,
        texto,
        hospital: 'Hospital Exemplo',
        cidade: 'Curitiba',
        codigo_atendimento: '000000',
        criado_em: agora,
      })
  }
  pac('Paciente Exemplo Um', '1978-03-14', 'Fratura do rádio distal D · placa volar', [
    [23, 'cirurgia', 'Exemplo fictício de descrição cirúrgica.'],
    [9, 'retorno', 'Exemplo fictício: ferida limpa, retirada de pontos.'],
  ])
  pac('Paciente Exemplo Dois', '1991-11-02', 'Lesão do LCA E', [[2, 'consulta', 'Exemplo fictício de consulta.']])
  const em = (dias: number, h: number, m = 0) => {
    const d = new Date(hoje)
    d.setDate(hoje.getDate() + dias)
    d.setHours(h, m, 0, 0)
    return d.toISOString()
  }
  for (const [dias, h, titulo, local] of [
    [0, 14, 'Exemplo: reunião do serviço', 'Sala de reuniões'],
    [0, 19, 'Exemplo: academia', null],
    [1, 8, 'Exemplo: centro cirúrgico', 'Hospital Exemplo'],
    [3, 10, 'Exemplo: aula da residência', null],
  ] as [number, number, string, string | null][])
    b.compromissos.push({ id: id(), titulo, inicio: em(dias, h), dia_inteiro: false, duracao_min: 60, local, notas: null, lembrete_min: 60, feito: false })
  const raiz = id()
  const site = id()
  b.nos.push(
    { id: raiz, pai_id: null, titulo: 'Exemplo: site pessoal', nota: null, estado: 'fazendo', ordem: 0, prioridade: 2, ranking: 0 },
    { id: site, pai_id: raiz, titulo: 'Exemplo: agenda com aviso por e-mail', nota: null, estado: 'fazendo', ordem: 0, prioridade: 2, ranking: 0 },
    { id: id(), pai_id: site, titulo: 'Exemplo: escolher serviço de e-mail', nota: null, estado: 'ideia', ordem: 0, prioridade: 1, ranking: 0 },
    { id: id(), pai_id: raiz, titulo: 'Exemplo: notas no estilo do iPhone', nota: null, estado: 'feito', ordem: 1, prioridade: null, ranking: 0 },
    { id: id(), pai_id: null, titulo: 'Exemplo: receitas para testar', nota: null, estado: 'ideia', ordem: 1, prioridade: 3, ranking: 0 },
  )
  const leitos: [string, number, string, string, Pendencia[]][] = [
    ['Exemplo Internado Um', 72, '111111', '201A', [{ texto: 'Raio-x de controle', feito: true }, { texto: 'Liberar fisioterapia', feito: false }]],
    ['Exemplo Internado Dois', 45, '222222', '203B', [{ texto: 'Aguardar hemograma', feito: false }]],
    ['Exemplo Internado Três', 30, '333333', '205', []],
  ]
  leitos.forEach(([nome, idade, codigo, leito, pendencias], k) => {
    const rid = id()
    b.rascunhoPac.push({ id: rid, nome, idade, codigo_atendimento: codigo, leito, diagnostico: null, pendencias, ordem: k, alta_em: null })
    b.rascunhoEv.push({
      id: id(),
      rascunho_paciente_id: rid,
      dia: diaIso(1),
      texto: 'Exemplo fictício de evolução de ontem.\nSem queixas. Ferida limpa.',
      feito: true,
      copiado_em: null,
    })
  })
  const areas: Cirurgia['subarea'][] = ['trauma', 'joelho', 'quadril', 'trauma', 'pe-tornozelo', 'mao', 'coluna', 'trauma', 'pediatrica', 'ombro-cotovelo']
  for (let k = 0; k < 64; k++) {
    b.cirurgias.push({
      id: id(),
      data: diaIso(Math.floor((k * 97) % 330)),
      subarea: areas[k % areas.length],
      residencia: k % 5 !== 0,
      descricao: null,
      hospital: null,
      paciente_id: null,
      evolucao_id: null,
    })
  }
}

export function repositorioMemoria(): Repositorio {
  const b = vazio()
  if (FICHAS.length) semearHistoricoFicticio(b)

  const ctx = (s: Serie): SerieComContexto => {
    const sessao = b.sessoes.find((x) => x.id === s.sessao_id)
    return { ...s, rodada: sessao?.rodada ?? null, ficha_nome: sessao?.ficha_nome ?? null, plano_id: sessao?.plano_id ?? null }
  }

  return {
    async academia() {
      await espera()
      const plano = b.planos.find((p) => p.ativo) ?? null
      const fichas = plano ? b.fichas.filter((f) => f.plano_id === plano.id).sort((a, c) => a.ordem - c.ordem) : []
      const ids = new Set(fichas.map((f) => f.id))
      return {
        plano,
        fichas,
        itens: b.itens.filter((i) => ids.has(i.ficha_id)).sort((a, c) => a.ordem - c.ordem),
        exercicios: [...b.exercicios].sort((a, c) => a.nome.localeCompare(c.nome)),
      }
    },
    async importarPlano(p) {
      await espera()
      importar(b, p)
    },
    async ultimaSessaoDoPlano(planoId) {
      return (
        b.sessoes
          .filter((s) => s.plano_id === planoId && s.concluida_em)
          .sort((a, c) => c.iniciada_em.localeCompare(a.iniciada_em))[0] ?? null
      )
    },
    async sessaoAberta() {
      const desde = Date.now() - 12 * 3600_000
      return b.sessoes.find((s) => !s.concluida_em && new Date(s.iniciada_em).getTime() >= desde) ?? null
    },
    async sessao(sid) {
      await espera()
      return b.sessoes.find((s) => s.id === sid) ?? null
    },
    async sessoesRecentes(limite) {
      return [...b.sessoes]
        .sort((a, c) => c.iniciada_em.localeCompare(a.iniciada_em))
        .slice(0, limite)
        .map((s) => {
          const ss = b.series.filter((x) => x.sessao_id === s.id)
          return { ...s, series: ss.length, volume: ss.reduce((t, x) => t + x.kg * x.reps, 0) }
        })
    },
    async abrirSessao(s) {
      const nova: Sessao = { id: id(), iniciada_em: new Date().toISOString(), concluida_em: null, observacoes: null, ...s }
      b.sessoes.push(nova)
      return nova
    },
    async concluirSessao(sid, observacoes, concluidaEm) {
      const s = b.sessoes.find((x) => x.id === sid)
      if (s) Object.assign(s, { concluida_em: concluidaEm, observacoes })
    },
    async apagarSessao(sid) {
      b.sessoes = b.sessoes.filter((x) => x.id !== sid)
      b.series = b.series.filter((x) => x.sessao_id !== sid)
    },
    async seriesDaSessao(sid) {
      return b.series.filter((s) => s.sessao_id === sid).sort((a, c) => a.feita_em.localeCompare(c.feita_em))
    },
    async salvarSerie(s) {
      await espera()
      const nova: Serie = { id: id(), feita_em: new Date().toISOString(), ...s }
      b.series.push(nova)
      return nova
    },
    async atualizarSerie(sid, campos) {
      const s = b.series.find((x) => x.id === sid)!
      Object.assign(s, campos)
      return s
    },
    async apagarSerie(sid) {
      b.series = b.series.filter((x) => x.id !== sid)
    },
    async ultimasSeries(exIds, exceto) {
      const out: Record<string, Serie[]> = {}
      for (const eid of exIds) {
        const doEx = b.series
          .filter((s) => s.exercicio_id === eid && s.sessao_id !== exceto)
          .sort((a, c) => c.feita_em.localeCompare(a.feita_em))
        if (!doEx.length) continue
        out[eid] = doEx.filter((s) => s.sessao_id === doEx[0].sessao_id).sort((a, c) => a.numero - c.numero)
      }
      return out
    },
    async seriesDoExercicio(eid) {
      return b.series
        .filter((s) => s.exercicio_id === eid)
        .sort((a, c) => a.feita_em.localeCompare(c.feita_em))
        .map(ctx)
    },
    async todasAsSeries(desde, ate) {
      return b.series
        .filter((s) => (!desde || s.feita_em >= desde) && (!ate || s.feita_em <= ate))
        .sort((a, c) => a.feita_em.localeCompare(c.feita_em))
        .map(ctx)
    },
    async metas() {
      return b.metas
    },
    async salvarMetas(m) {
      b.metas = { ...(b.metas as MetasCorpo), ...m }
    },
    async pesos() {
      return [...b.pesos].sort((a, c) => a.medido_em.localeCompare(c.medido_em))
    },
    async salvarPeso(medidoEm, kg) {
      const p = b.pesos.find((x) => x.medido_em === medidoEm)
      if (p) p.kg = kg
      else b.pesos.push({ id: id(), medido_em: medidoEm, kg, observacao: null })
    },
    async apagarPeso(pid) {
      b.pesos = b.pesos.filter((x) => x.id !== pid)
    },
    async categorias() {
      return b.categorias
    },
    async criarCategoria(nome, tom) {
      const c = { id: id(), nome, tom, ordem: b.categorias.length }
      b.categorias.push(c)
      return c
    },
    async registros({ busca, categoria, limite = 200 }) {
      const termo = busca?.trim().toLowerCase()
      return b.registros
        .filter((r) => !categoria || r.categoria === categoria)
        .filter((r) => !termo || `${r.titulo ?? ''} ${r.texto}`.toLowerCase().includes(termo))
        .sort((a, c) => c.escrito_em.localeCompare(a.escrito_em))
        .slice(0, limite)
    },
    async salvarRegistro(r, rid) {
      await espera()
      if (rid) {
        const atual = b.registros.find((x) => x.id === rid)!
        Object.assign(atual, r)
        return atual
      }
      const novo: RegistroDiario = { id: id(), escrito_em: new Date().toISOString(), ...r }
      b.registros.push(novo)
      return novo
    },
    async apagarRegistro(rid) {
      b.registros = b.registros.filter((x) => x.id !== rid)
    },
    async notas() {
      return [...b.notas].sort((a, c) => a.ordem - c.ordem).map((x) => ({ ...x }))
    },
    async criarNota(titulo, ordem, tipo = 'texto') {
      const nova: Nota = { id: id(), titulo, tipo, conteudo: '', ordem, atualizado_em: new Date().toISOString() }
      b.notas.push(nova)
      return { ...nova }
    },
    async salvarNota(nid, campos) {
      await espera()
      const n = b.notas.find((x) => x.id === nid)!
      Object.assign(n, campos, { atualizado_em: new Date().toISOString() })
      return { ...n }
    },
    async apagarNota(nid) {
      b.notas = b.notas.filter((x) => x.id !== nid)
    },
    async pacientes() {
      return b.pacientes
        .filter((p) => !p.arquivado)
        .sort((a, c) => a.nome.localeCompare(c.nome))
        .map((p) => {
          const ev = b.evolucoes.filter((e) => e.paciente_id === p.id)
          const datas = ev.map((e) => e.data).sort()
          const cir = ev.filter((e) => e.tipo === 'cirurgia').map((e) => e.data).sort()
          return {
            ...p,
            ultima_data: datas.at(-1) ?? null,
            cirurgia_data: cir.at(-1) ?? null,
            registros: ev.length,
            atendimentos: ev.map((e) => `${e.codigo_atendimento ?? ''} ${e.hospital ?? ''}`).join(' '),
          }
        })
    },
    async paciente(pid) {
      return b.pacientes.find((p) => p.id === pid) ?? null
    },
    async salvarPaciente(campos, pid) {
      await espera()
      const agora = new Date().toISOString()
      if (pid) {
        const p = b.pacientes.find((x) => x.id === pid)!
        Object.assign(p, campos, { atualizado_em: agora })
        return { ...p }
      }
      const novo: Paciente = {
        id: id(),
        nome: '',
        nascimento: null,
        documento: null,
        telefone: null,
        diagnostico: null,
        observacoes: null,
        arquivado: false,
        criado_em: agora,
        atualizado_em: agora,
        ...campos,
      }
      b.pacientes.push(novo)
      return { ...novo }
    },
    async apagarPaciente(pid) {
      b.pacientes = b.pacientes.filter((p) => p.id !== pid)
      b.evolucoes = b.evolucoes.filter((e) => e.paciente_id !== pid)
      b.arquivos = b.arquivos.filter((a) => a.paciente_id !== pid)
    },
    async evolucoes(pid) {
      return b.evolucoes
        .filter((e) => e.paciente_id === pid)
        .sort((a, c) => c.data.localeCompare(a.data) || c.criado_em.localeCompare(a.criado_em))
        .map((e) => ({ ...e, arquivos: b.arquivos.filter((a) => a.evolucao_id === e.id) }))
    },
    async salvarEvolucao(campos, eid) {
      await espera()
      if (eid) {
        const e = b.evolucoes.find((x) => x.id === eid)!
        Object.assign(e, campos)
        return { ...e, arquivos: b.arquivos.filter((a) => a.evolucao_id === e.id) }
      }
      const nova = {
        id: id(),
        paciente_id: '',
        data: new Date().toISOString().slice(0, 10),
        tipo: 'evolucao' as const,
        texto: '',
        hospital: null,
        cidade: null,
        codigo_atendimento: null,
        criado_em: new Date().toISOString(),
        ...campos,
      }
      b.evolucoes.push(nova)
      return { ...nova, arquivos: [] }
    },
    async apagarEvolucao(e) {
      b.cirurgias = b.cirurgias.filter((c) => c.evolucao_id !== e.id)
      b.evolucoes = b.evolucoes.filter((x) => x.id !== e.id)
      b.arquivos = b.arquivos.filter((a) => a.evolucao_id !== e.id)
    },
    async enviarArquivo(pid, eid, envio) {
      await espera()
      const caminho = `demo/${pid}/${id()}`
      b.blobs[caminho] = URL.createObjectURL(envio.principal)
      let miniatura: string | null = null
      if (envio.miniatura) {
        miniatura = caminho + '_mini'
        b.blobs[miniatura] = URL.createObjectURL(envio.miniatura)
      }
      const a: Arquivo = {
        id: id(),
        paciente_id: pid,
        evolucao_id: eid,
        caminho,
        miniatura,
        tipo: envio.tipo,
        bytes: envio.principal.size,
        largura: envio.largura,
        altura: envio.altura,
        legenda: envio.legenda ?? null,
        criado_em: new Date().toISOString(),
      }
      b.arquivos.push(a)
      return a
    },
    async apagarArquivo(a) {
      b.arquivos = b.arquivos.filter((x) => x.id !== a.id)
    },
    async cirurgias() {
      return [...b.cirurgias].sort((a, c) => c.data.localeCompare(a.data))
    },
    async cirurgiaDaEvolucao(eid) {
      return b.cirurgias.find((c) => c.evolucao_id === eid) ?? null
    },
    async salvarCirurgia(campos, cid) {
      if (cid) {
        const c = b.cirurgias.find((x) => x.id === cid)!
        Object.assign(c, campos)
        return { ...c }
      }
      const nova: Cirurgia = {
        id: id(),
        data: new Date().toISOString().slice(0, 10),
        subarea: 'trauma',
        residencia: false,
        descricao: null,
        hospital: null,
        paciente_id: null,
        evolucao_id: null,
        ...campos,
      }
      b.cirurgias.push(nova)
      return { ...nova }
    },
    async salvarCirurgiaDaEvolucao(campos) {
      const atual = b.cirurgias.find((c) => c.evolucao_id === campos.evolucao_id)
      return this.salvarCirurgia(campos, atual?.id)
    },
    async apagarCirurgia(cid) {
      b.cirurgias = b.cirurgias.filter((c) => c.id !== cid)
    },
    async compromissos(desde, ate) {
      return b.compromissos.filter((c) => c.inicio >= desde && c.inicio < ate).sort((a, c) => a.inicio.localeCompare(c.inicio))
    },
    async salvarCompromisso(campos, cid) {
      if (cid) {
        const c = b.compromissos.find((x) => x.id === cid)!
        Object.assign(c, campos)
        return { ...c }
      }
      const novo: Compromisso = {
        id: id(),
        titulo: '',
        inicio: new Date().toISOString(),
        dia_inteiro: false,
        duracao_min: 60,
        local: null,
        notas: null,
        lembrete_min: 60,
        feito: false,
        ...campos,
      }
      b.compromissos.push(novo)
      return { ...novo }
    },
    async apagarCompromisso(cid) {
      b.compromissos = b.compromissos.filter((c) => c.id !== cid)
    },
    async nos() {
      return [...b.nos].sort((a, c) => a.ordem - c.ordem)
    },
    async salvarNo(campos, nid) {
      if (nid) {
        const n = b.nos.find((x) => x.id === nid)!
        Object.assign(n, campos)
        return { ...n }
      }
      const novo: NoProjeto = { id: id(), pai_id: null, titulo: '', nota: null, estado: 'ideia', ordem: 0, prioridade: null, ranking: 0, ...campos }
      b.nos.push(novo)
      return { ...novo }
    },
    async apagarNo(nid) {
      const tirar = new Set([nid])
      let mudou = true
      while (mudou) {
        mudou = false
        for (const n of b.nos) if (n.pai_id && tirar.has(n.pai_id) && !tirar.has(n.id)) (tirar.add(n.id), (mudou = true))
      }
      b.nos = b.nos.filter((n) => !tirar.has(n.id))
    },
    async arquivosPessoais() {
      return [...b.pessoais].sort((a, c) => c.criado_em.localeCompare(a.criado_em))
    },
    async enviarArquivoPessoal(arquivo, pasta) {
      await espera()
      const caminho = `demo/${id()}-${arquivo.name}`
      b.blobs[caminho] = URL.createObjectURL(arquivo)
      const a: ArquivoPessoal = {
        id: id(),
        nome: arquivo.name,
        caminho,
        tipo: arquivo.type || 'application/octet-stream',
        bytes: arquivo.size,
        pasta: pasta ?? null,
        criado_em: new Date().toISOString(),
      }
      b.pessoais.push(a)
      return a
    },
    async apagarArquivoPessoal(a) {
      b.pessoais = b.pessoais.filter((x) => x.id !== a.id)
    },
    async linkParaBaixar(_balde, caminho) {
      return b.blobs[caminho] ?? ''
    },
    async espacoUsado() {
      return { arquivos: b.pessoais.reduce((t, a) => t + a.bytes, 0), imagens: b.arquivos.reduce((t, a) => t + (a.bytes ?? 0), 0) }
    },
    async rascunhoPacientes() {
      return b.rascunhoPac.filter((p) => !p.alta_em).sort((a, c) => a.ordem - c.ordem).map((p) => ({ ...p }))
    },
    async salvarRascunhoPaciente(campos, pid) {
      if (pid) {
        const p = b.rascunhoPac.find((x) => x.id === pid)!
        Object.assign(p, campos)
        return { ...p }
      }
      const novo: RascunhoPaciente = {
        id: id(),
        nome: '',
        idade: null,
        codigo_atendimento: null,
        leito: null,
        diagnostico: null,
        pendencias: [],
        ordem: b.rascunhoPac.length,
        alta_em: null,
        ...campos,
      }
      b.rascunhoPac.push(novo)
      return { ...novo }
    },
    async apagarRascunhoPaciente(pid) {
      b.rascunhoPac = b.rascunhoPac.filter((p) => p.id !== pid)
      b.rascunhoEv = b.rascunhoEv.filter((e) => e.rascunho_paciente_id !== pid)
    },
    async rascunhoEvolucoes(dia) {
      const antes = [...b.rascunhoEv].filter((e) => e.dia < dia && e.texto).sort((a, c) => c.dia.localeCompare(a.dia))
      const vistos = new Set<string>()
      return {
        doDia: b.rascunhoEv.filter((e) => e.dia === dia).map((e) => ({ ...e })),
        anteriores: antes.filter((e) => (vistos.has(e.rascunho_paciente_id) ? false : (vistos.add(e.rascunho_paciente_id), true))),
      }
    },
    async salvarRascunhoEvolucao(pid, dia, campos) {
      let e = b.rascunhoEv.find((x) => x.rascunho_paciente_id === pid && x.dia === dia)
      if (!e) {
        e = { id: id(), rascunho_paciente_id: pid, dia, texto: '', feito: false, copiado_em: null }
        b.rascunhoEv.push(e)
      }
      Object.assign(e, campos)
      return { ...e }
    },
    async links(caminhos) {
      const out: Record<string, string> = {}
      for (const c of caminhos) if (b.blobs[c]) out[c] = b.blobs[c]
      return out
    },
  }
}
