import { lerDescanso, lerPrescricao, lerReferencia } from '../../dominio/prescricao'
import { EXERCICIOS, FICHAS, METAS_CORPO, PLANO } from './bloco1'

/** Monta o pacote que `treino_importar_plano` recebe, já com as prescrições estruturadas. */
export function pacoteBloco1() {
  return {
    exercicios: EXERCICIOS,
    plano: PLANO,
    metas: METAS_CORPO,
    fichas: FICHAS.map((f) => ({
      nome: f.nome,
      tipo: f.tipo,
      minutos: f.minutos,
      conteudo: f.conteudo,
      itens: f.itens.map((i) => {
        const p = lerPrescricao(i.prescricao)
        const r = lerReferencia(i.referencia)
        return {
          par: i.par,
          exercicio: i.exercicio,
          prescricao: i.prescricao,
          principalSeries: p.principal?.series ?? null,
          principalMin: p.principal?.min ?? null,
          principalMax: p.principal?.max ?? null,
          apoioSeries: p.apoio.series,
          apoioMin: p.apoio.min,
          apoioMax: p.apoio.max,
          porLado: p.porLado,
          descansoS: lerDescanso(i.descanso),
          referencia: i.referencia,
          referenciaKg: r?.kg ?? null,
          referenciaReps: r?.reps ?? null,
          referenciaCargaAdicional: r?.cargaAdicional ?? false,
        }
      }),
    })),
  }
}

export type PacotePlano = ReturnType<typeof pacoteBloco1>
