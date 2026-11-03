import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { extensaoDoTipo } from '../pacientes/util'
import type {
  Academia,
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
  Evolucao,
  MetasCorpo,
  Paciente,
  PacienteResumo,
  Nota,
  PesoCorporal,
  Plano,
  RegistroDiario,
  Repositorio,
  Serie,
  SerieComContexto,
  Sessao,
} from './tipos'

// Aceita a URL colada com sobras (".../rest/v1/", barra no fim): o cliente precisa só da raiz do projeto.
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)
  ?.trim()
  .replace(/\/(rest|auth)\/v1\/?$/, '')
  .replace(/\/+$/, '')
const chave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const supabaseConfigurado = Boolean(url && chave)

let cliente: SupabaseClient | null = null

export function supabase(): SupabaseClient {
  if (!url || !chave) throw new Error('Supabase não configurado.')
  // Chaves secretas são recusadas já no build (vite.config.ts).
  cliente ??= createClient(url, chave, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: 'bunker-sessao',
    },
  })
  return cliente
}

/** Lança o erro do Supabase com uma mensagem legível; devolve os dados quando deu certo. */
function ok<T>(r: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (r.error) {
    const e = new Error(r.error.message) as Error & { code?: string }
    e.code = r.error.code
    throw e
  }
  return r.data as T
}

const n = (v: unknown) => (v == null ? null : Number(v))

function serie(r: Record<string, unknown>): Serie {
  return {
    ...(r as unknown as Serie),
    kg: Number(r.kg),
    reps: Number(r.reps),
    rir: n(r.rir),
    rpe: n(r.rpe),
  }
}

function serieComContexto(r: Record<string, unknown>): SerieComContexto {
  const s = r.treino_sessoes as { rodada: number | null; ficha_nome: string | null; plano_id: string | null } | null
  const { treino_sessoes: _ignorado, ...resto } = r
  return { ...serie(resto), rodada: s?.rodada ?? null, ficha_nome: s?.ficha_nome ?? null, plano_id: s?.plano_id ?? null }
}

async function removerDoStorage(arquivos: Pick<Arquivo, 'caminho' | 'miniatura'>[]) {
  const caminhos = arquivos.flatMap((a) => [a.caminho, a.miniatura]).filter((c): c is string => Boolean(c))
  if (caminhos.length === 0) return
  const { error } = await supabase().storage.from('pacientes').remove(caminhos)
  if (error) throw new Error('Não foi possível apagar os arquivos: ' + error.message)
}

export function repositorioSupabase(): Repositorio {
  const db = () => supabase()

  return {
    async academia(): Promise<Academia> {
      const plano = ok(await db().from('treino_planos').select('*').eq('ativo', true).maybeSingle()) as Plano | null
      const exercicios = ok(await db().from('treino_exercicios').select('*').order('nome')) as Exercicio[]
      if (!plano) return { plano: null, fichas: [], itens: [], exercicios }
      const fichas = ok(await db().from('treino_fichas').select('*').eq('plano_id', plano.id).order('ordem')) as Ficha[]
      const itens = ok(
        await db()
          .from('treino_itens')
          .select('*')
          .in(
            'ficha_id',
            fichas.map((f) => f.id),
          )
          .order('ordem'),
      ) as Item[]
      return {
        plano,
        fichas,
        itens: itens.map((i) => ({ ...i, referencia_kg: n(i.referencia_kg) })),
        exercicios,
      }
    },

    async importarPlano(pacote) {
      ok(await db().rpc('treino_importar_plano', { dados: pacote }))
    },

    async ultimaSessaoDoPlano(planoId) {
      return ok(
        await db()
          .from('treino_sessoes')
          .select('*')
          .eq('plano_id', planoId)
          .not('concluida_em', 'is', null)
          .order('iniciada_em', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ) as Sessao | null
    },

    async sessaoAberta() {
      // Sessão iniciada nas últimas 12 h e não concluída: o treino em andamento.
      const desde = new Date(Date.now() - 12 * 3600_000).toISOString()
      return ok(
        await db()
          .from('treino_sessoes')
          .select('*')
          .is('concluida_em', null)
          .gte('iniciada_em', desde)
          .order('iniciada_em', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ) as Sessao | null
    },

    async sessao(id) {
      return ok(await db().from('treino_sessoes').select('*').eq('id', id).maybeSingle()) as Sessao | null
    },

    async sessoesRecentes(limite) {
      const linhas = ok(
        await db()
          .from('treino_sessoes')
          .select('*, treino_series(kg, reps)')
          .order('iniciada_em', { ascending: false })
          .limit(limite),
      ) as (Sessao & { treino_series: { kg: number; reps: number }[] })[]
      return linhas.map(({ treino_series, ...s }) => ({
        ...s,
        series: treino_series.length,
        volume: treino_series.reduce((t, x) => t + Number(x.kg) * Number(x.reps), 0),
      }))
    },

    async abrirSessao(s) {
      return ok(await db().from('treino_sessoes').insert(s).select().single()) as Sessao
    },

    async concluirSessao(id, observacoes, concluidaEm) {
      ok(await db().from('treino_sessoes').update({ concluida_em: concluidaEm, observacoes }).eq('id', id))
    },

    async apagarSessao(id) {
      ok(await db().from('treino_sessoes').delete().eq('id', id))
    },

    async seriesDaSessao(sessaoId) {
      const r = ok(await db().from('treino_series').select('*').eq('sessao_id', sessaoId).order('feita_em'))
      return (r as Record<string, unknown>[]).map(serie)
    },

    async salvarSerie(s) {
      return serie(ok(await db().from('treino_series').insert(s).select().single()) as Record<string, unknown>)
    },

    async atualizarSerie(id, campos) {
      return serie(
        ok(await db().from('treino_series').update(campos).eq('id', id).select().single()) as Record<string, unknown>,
      )
    },

    async apagarSerie(id) {
      ok(await db().from('treino_series').delete().eq('id', id))
    },

    async ultimasSeries(exercicioIds, excetoSessao) {
      if (exercicioIds.length === 0) return {}
      // As 400 séries mais recentes desses exercícios bastam para achar a última sessão de cada um.
      let q = db()
        .from('treino_series')
        .select('*')
        .in('exercicio_id', exercicioIds)
        .order('feita_em', { ascending: false })
        .limit(400)
      if (excetoSessao) q = q.neq('sessao_id', excetoSessao)
      const linhas = (ok(await q) as Record<string, unknown>[]).map(serie)
      const resultado: Record<string, Serie[]> = {}
      for (const id of exercicioIds) {
        const doEx = linhas.filter((s) => s.exercicio_id === id)
        if (doEx.length === 0) continue
        const sessao = doEx[0].sessao_id
        resultado[id] = doEx.filter((s) => s.sessao_id === sessao).sort((a, b) => a.numero - b.numero)
      }
      return resultado
    },

    async seriesDoExercicio(exercicioId) {
      const r = ok(
        await db()
          .from('treino_series')
          .select('*, treino_sessoes(rodada, ficha_nome, plano_id)')
          .eq('exercicio_id', exercicioId)
          .order('feita_em'),
      )
      return (r as Record<string, unknown>[]).map(serieComContexto)
    },

    async todasAsSeries(desde, ate) {
      // Paginado: o PostgREST devolve no máximo 1000 linhas por requisição.
      const todas: SerieComContexto[] = []
      for (let de = 0; ; de += 1000) {
        let q = db()
          .from('treino_series')
          .select('*, treino_sessoes(rodada, ficha_nome, plano_id)')
          .order('feita_em')
          .range(de, de + 999)
        if (desde) q = q.gte('feita_em', desde)
        if (ate) q = q.lte('feita_em', ate)
        const lote = (ok(await q) as Record<string, unknown>[]).map(serieComContexto)
        todas.push(...lote)
        if (lote.length < 1000) return todas
      }
    },

    async metas() {
      const m = ok(await db().from('corpo_metas').select('*').maybeSingle()) as Record<string, unknown> | null
      if (!m) return null
      const out: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(m)) out[k] = typeof v === 'string' && k !== 'objetivo' ? Number(v) : v
      return out as MetasCorpo
    },

    async salvarMetas(m) {
      ok(await db().from('corpo_metas').upsert(m, { onConflict: 'user_id' }))
    },

    async pesos() {
      const r = ok(await db().from('corpo_pesos').select('*').order('medido_em')) as PesoCorporal[]
      return r.map((p) => ({ ...p, kg: Number(p.kg) }))
    },

    async salvarPeso(medidoEm, kg) {
      ok(await db().from('corpo_pesos').upsert({ medido_em: medidoEm, kg }, { onConflict: 'user_id,medido_em' }))
    },

    async apagarPeso(id) {
      ok(await db().from('corpo_pesos').delete().eq('id', id))
    },

    async categorias() {
      return ok(await db().from('diario_categorias').select('*').order('ordem')) as CategoriaDiario[]
    },

    async criarCategoria(nome, tom) {
      return ok(await db().from('diario_categorias').insert({ nome, tom }).select().single()) as CategoriaDiario
    },

    async registros({ busca, categoria, limite = 200 }) {
      let q = db()
        .from('diario_registros')
        .select('id, escrito_em, titulo, texto, humor, categoria, etiquetas')
        .order('escrito_em', { ascending: false })
        .limit(limite)
      if (busca?.trim()) q = q.textSearch('busca', busca.trim(), { config: 'portuguese', type: 'websearch' })
      if (categoria) q = q.eq('categoria', categoria)
      return ok(await q) as RegistroDiario[]
    },

    async salvarRegistro(r, id) {
      const q = id
        ? db().from('diario_registros').update(r).eq('id', id)
        : db().from('diario_registros').insert(r)
      return ok(await q.select('id, escrito_em, titulo, texto, humor, categoria, etiquetas').single()) as RegistroDiario
    },

    async apagarRegistro(id) {
      ok(await db().from('diario_registros').delete().eq('id', id))
    },

    async notas() {
      return ok(await db().from('notas').select('id, titulo, tipo, conteudo, ordem, atualizado_em').order('ordem').order('criado_em')) as Nota[]
    },

    async criarNota(titulo, ordem, tipo = 'texto') {
      return ok(
        await db().from('notas').insert({ titulo, ordem, tipo }).select('id, titulo, tipo, conteudo, ordem, atualizado_em').single(),
      ) as Nota
    },

    async salvarNota(id, campos) {
      return ok(
        await db().from('notas').update(campos).eq('id', id).select('id, titulo, tipo, conteudo, ordem, atualizado_em').single(),
      ) as Nota
    },

    async apagarNota(id) {
      ok(await db().from('notas').delete().eq('id', id))
    },

    async pacientes() {
      const linhas = ok(
        await db()
          .from('pacientes')
          .select('*, paciente_evolucoes(data, tipo, hospital, codigo_atendimento)')
          .eq('arquivado', false)
          .order('nome'),
      ) as (Paciente & { paciente_evolucoes: { data: string; tipo: string; hospital: string | null; codigo_atendimento: string | null }[] })[]
      return linhas.map(({ paciente_evolucoes: ev, ...p }): PacienteResumo => {
        const datas = ev.map((e) => e.data).sort()
        const cirurgias = ev.filter((e) => e.tipo === 'cirurgia').map((e) => e.data).sort()
        return {
          ...p,
          ultima_data: datas.at(-1) ?? null,
          cirurgia_data: cirurgias.at(-1) ?? null,
          registros: ev.length,
          atendimentos: ev.map((e) => `${e.codigo_atendimento ?? ''} ${e.hospital ?? ''}`).join(' '),
        }
      })
    },

    async paciente(id) {
      return ok(await db().from('pacientes').select('*').eq('id', id).maybeSingle()) as Paciente | null
    },

    async salvarPaciente(p, id) {
      const q = id ? db().from('pacientes').update(p).eq('id', id) : db().from('pacientes').insert(p)
      return ok(await q.select('*').single()) as Paciente
    },

    async apagarPaciente(id) {
      const arquivos = ok(await db().from('paciente_arquivos').select('caminho, miniatura').eq('paciente_id', id)) as Arquivo[]
      await removerDoStorage(arquivos)
      ok(await db().from('pacientes').delete().eq('id', id))
    },

    async evolucoes(pacienteId) {
      return ok(
        await db()
          .from('paciente_evolucoes')
          .select('*, arquivos:paciente_arquivos(*)')
          .eq('paciente_id', pacienteId)
          .order('data', { ascending: false })
          .order('criado_em', { ascending: false }),
      ) as Evolucao[]
    },

    async salvarEvolucao(e, id) {
      const q = id ? db().from('paciente_evolucoes').update(e).eq('id', id) : db().from('paciente_evolucoes').insert(e)
      return ok(await q.select('*, arquivos:paciente_arquivos(*)').single()) as Evolucao
    },

    async apagarEvolucao(e) {
      await removerDoStorage(e.arquivos)
      ok(await db().from('paciente_evolucoes').delete().eq('id', e.id))
    },

    async enviarArquivo(pacienteId, evolucaoId, envio) {
      const { data: s } = await db().auth.getSession()
      const dono = s.session?.user.id
      if (!dono) throw new Error('Sessão expirada. Entre de novo.')
      const base = `${dono}/${pacienteId}/${crypto.randomUUID()}`
      const caminho = `${base}.${extensaoDoTipo(envio.tipo)}`
      const balde = db().storage.from('pacientes')
      const up = await balde.upload(caminho, envio.principal, { contentType: envio.tipo, upsert: false, cacheControl: '31536000' })
      if (up.error) throw new Error('Não foi possível enviar o arquivo: ' + up.error.message)
      let miniatura: string | null = null
      if (envio.miniatura) {
        const m = await balde.upload(`${base}_mini.jpg`, envio.miniatura, { contentType: 'image/jpeg', upsert: false })
        if (!m.error) miniatura = `${base}_mini.jpg`
      }
      return ok(
        await db()
          .from('paciente_arquivos')
          .insert({
            paciente_id: pacienteId,
            evolucao_id: evolucaoId,
            caminho,
            miniatura,
            tipo: envio.tipo,
            bytes: envio.principal.size,
            largura: envio.largura,
            altura: envio.altura,
            legenda: envio.legenda ?? null,
          })
          .select('*')
          .single(),
      ) as Arquivo
    },

    async apagarArquivo(a) {
      await removerDoStorage([a])
      ok(await db().from('paciente_arquivos').delete().eq('id', a.id))
    },

    async cirurgias() {
      // Paginado: um ano de residência passa fácil de mil cirurgias somadas.
      const todas: Cirurgia[] = []
      for (let de = 0; ; de += 1000) {
        const lote = ok(
          await db().from('cirurgias').select('*').order('data', { ascending: false }).range(de, de + 999),
        ) as Cirurgia[]
        todas.push(...lote)
        if (lote.length < 1000) return todas
      }
    },

    async cirurgiaDaEvolucao(evolucaoId) {
      return ok(await db().from('cirurgias').select('*').eq('evolucao_id', evolucaoId).maybeSingle()) as Cirurgia | null
    },

    async salvarCirurgia(c, id) {
      const q = id ? db().from('cirurgias').update(c).eq('id', id) : db().from('cirurgias').insert(c)
      return ok(await q.select('*').single()) as Cirurgia
    },

    async salvarCirurgiaDaEvolucao(c) {
      return ok(await db().from('cirurgias').upsert(c, { onConflict: 'evolucao_id' }).select('*').single()) as Cirurgia
    },

    async apagarCirurgia(id) {
      ok(await db().from('cirurgias').delete().eq('id', id))
    },

    async compromissos(desde, ate) {
      return ok(
        await db().from('compromissos').select('*').gte('inicio', desde).lt('inicio', ate).order('inicio'),
      ) as Compromisso[]
    },

    async salvarCompromisso(c, id) {
      // Mudou a hora ou o aviso: o lembrete por e-mail precisa ser mandado de novo.
      const campos = 'inicio' in c || 'lembrete_min' in c ? { ...c, lembrete_enviado_em: null } : c
      const q = id ? db().from('compromissos').update(campos).eq('id', id) : db().from('compromissos').insert(campos)
      return ok(await q.select('*').single()) as Compromisso
    },

    async apagarCompromisso(id) {
      ok(await db().from('compromissos').delete().eq('id', id))
    },

    async nos() {
      const r = await db().from('projeto_nos').select('id, pai_id, titulo, nota, estado, ordem, prioridade, ranking').order('ordem').order('criado_em')
      // SQL da prioridade ainda não rodado: lê sem as colunas novas, para a tela não quebrar.
      if (r.error && /prioridade|ranking/.test(r.error.message)) {
        const antigo = ok(await db().from('projeto_nos').select('id, pai_id, titulo, nota, estado, ordem').order('ordem').order('criado_em')) as NoProjeto[]
        return antigo.map((n) => ({ ...n, prioridade: null, ranking: 0 }))
      }
      return ok(r) as NoProjeto[]
    },

    async salvarNo(n, id) {
      const gravar = (campos: typeof n, colunas: string) => {
        const q = id ? db().from('projeto_nos').update(campos).eq('id', id) : db().from('projeto_nos').insert(campos)
        return q.select(colunas).single()
      }
      const r = await gravar(n, 'id, pai_id, titulo, nota, estado, ordem, prioridade, ranking')
      // SQL da prioridade ainda não rodado: grava o resto sem as colunas novas.
      if (r.error && /prioridade|ranking/.test(r.error.message)) {
        const { prioridade: _p, ranking: _r, ...semNovas } = n
        if (Object.keys(semNovas).length === 0) throw new Error('Para usar prioridade, rode no Supabase o SQL 20261103000600_prioridade_projetos.sql.')
        const antigo = ok(await gravar(semNovas, 'id, pai_id, titulo, nota, estado, ordem')) as unknown as NoProjeto
        return { ...antigo, prioridade: null, ranking: 0 }
      }
      return ok(r) as unknown as NoProjeto
    },

    async apagarNo(id) {
      ok(await db().from('projeto_nos').delete().eq('id', id))
    },

    async arquivosPessoais() {
      return (ok(await db().from('arquivos_pessoais').select('*').order('criado_em', { ascending: false })) as ArquivoPessoal[]).map(
        (a) => ({ ...a, bytes: Number(a.bytes) }),
      )
    },

    async enviarArquivoPessoal(arquivo, pasta) {
      const { data: s } = await db().auth.getSession()
      const dono = s.session?.user.id
      if (!dono) throw new Error('Sessão expirada. Entre de novo.')
      // Nome no armazenamento sem acentos/espaços; o nome original fica na tabela.
      const limpo = arquivo.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '_').slice(-120)
      const caminho = `${dono}/${crypto.randomUUID()}-${limpo}`
      const up = await db().storage.from('arquivos').upload(caminho, arquivo, {
        contentType: arquivo.type || 'application/octet-stream',
        upsert: false,
      })
      if (up.error) {
        const grande = /exceeded|too large|maximum/i.test(up.error.message)
        throw new Error(grande ? `${arquivo.name} passa do limite de 50 MB por arquivo.` : `Não subiu ${arquivo.name}: ${up.error.message}`)
      }
      const linha = ok(
        await db()
          .from('arquivos_pessoais')
          .insert({ nome: arquivo.name, caminho, tipo: arquivo.type || 'application/octet-stream', bytes: arquivo.size, pasta: pasta ?? null })
          .select('*')
          .single(),
      ) as ArquivoPessoal
      return { ...linha, bytes: Number(linha.bytes) }
    },

    async apagarArquivoPessoal(a) {
      const { error } = await db().storage.from('arquivos').remove([a.caminho])
      if (error) throw new Error('Não foi possível apagar o arquivo: ' + error.message)
      ok(await db().from('arquivos_pessoais').delete().eq('id', a.id))
    },

    async linkParaBaixar(balde, caminho, nome) {
      const { data, error } = await db().storage.from(balde).createSignedUrl(caminho, 3600, { download: nome })
      if (error || !data) throw new Error(error?.message ?? 'Link indisponível.')
      return data.signedUrl
    },

    async espacoUsado() {
      const [a, p] = await Promise.all([
        db().from('arquivos_pessoais').select('bytes'),
        db().from('paciente_arquivos').select('bytes'),
      ])
      const soma = (r: { data: { bytes: number | null }[] | null }) => (r.data ?? []).reduce((t, x) => t + Number(x.bytes ?? 0), 0)
      return { arquivos: soma(a), imagens: soma(p) }
    },

    async rascunhoPacientes() {
      return ok(await db().from('rascunho_pacientes').select('*').is('alta_em', null).order('ordem').order('criado_em')) as RascunhoPaciente[]
    },

    async salvarRascunhoPaciente(p, id) {
      const q = id ? db().from('rascunho_pacientes').update(p).eq('id', id) : db().from('rascunho_pacientes').insert(p)
      return ok(await q.select('*').single()) as RascunhoPaciente
    },

    async apagarRascunhoPaciente(id) {
      ok(await db().from('rascunho_pacientes').delete().eq('id', id))
    },

    async rascunhoEvolucoes(dia) {
      const [doDia, antes] = await Promise.all([
        db().from('rascunho_evolucoes').select('*').eq('dia', dia),
        db().from('rascunho_evolucoes').select('*').lt('dia', dia).neq('texto', '').order('dia', { ascending: false }).limit(500),
      ])
      const vistos = new Set<string>()
      const anteriores = (ok(antes) as RascunhoEvolucao[]).filter((e) =>
        vistos.has(e.rascunho_paciente_id) ? false : (vistos.add(e.rascunho_paciente_id), true),
      )
      return { doDia: ok(doDia) as RascunhoEvolucao[], anteriores }
    },

    async salvarRascunhoEvolucao(pacienteId, dia, campos) {
      return ok(
        await db()
          .from('rascunho_evolucoes')
          .upsert({ rascunho_paciente_id: pacienteId, dia, ...campos }, { onConflict: 'rascunho_paciente_id,dia' })
          .select('*')
          .single(),
      ) as RascunhoEvolucao
    },

    async links(caminhos) {
      const unicos = [...new Set(caminhos.filter(Boolean))]
      if (unicos.length === 0) return {}
      const { data, error } = await db().storage.from('pacientes').createSignedUrls(unicos, 3600)
      if (error) throw new Error(error.message)
      const out: Record<string, string> = {}
      for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl
      return out
    },
  }
}
