import type { PacotePlano } from '../treino/importacao'
import type { Banco } from './tipos'

/** Banco novo: o plano pronto e nenhum treino feito. */
export function bancoComPlano(pacote: PacotePlano): Banco {
  const id = () => crypto.randomUUID()
  const exercicios = pacote.exercicios.map((e) => ({
    id: id(),
    nome: e.nome,
    grupo: e.grupo as string,
    unilateral: Boolean(e.unilateral),
    soma_peso_corporal: Boolean(e.somaPesoCorporal),
    arquivado: false,
  }))
  const plano = { id: id(), ...pacote.plano, versao: 1, ativo: true }
  const b: Banco = { exercicios, planos: [plano], fichas: [], itens: [], sessoes: [], series: [] }
  pacote.fichas.forEach((f, i) => {
    const fichaId = id()
    b.fichas.push({ id: fichaId, plano_id: plano.id, nome: f.nome, tipo: f.tipo, minutos: f.minutos, conteudo: f.conteudo, ordem: i + 1 })
    f.itens.forEach((it, j) =>
      b.itens.push({
        id: id(),
        ficha_id: fichaId,
        exercicio_id: exercicios.find((e) => e.nome === it.exercicio)!.id,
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
  return b
}
