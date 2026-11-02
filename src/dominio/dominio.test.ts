import { describe, expect, it } from 'vitest'
import { faixaDaSerie, lerDescanso, lerPrescricao, lerReferencia } from './prescricao'
import { compararRodadas, evolucaoDiaria, recordes, umRmEstimado, volume } from './forca'
import { proximoPasso } from './rodada'
import { COLUNAS, paraCsv, paraJson, paraPlanilha, type LinhaExportacao } from './exportacao'
import { EXERCICIOS, FICHAS, METAS_CORPO, PLANO } from '../bunker/treino/bloco1'

describe('prescrição da planilha', () => {
  it('separa série principal e séries de apoio', () => {
    const p = lerPrescricao('1 × 4-6  +  2 × 6-8')
    expect(p.principal).toEqual({ series: 1, min: 4, max: 6 })
    expect(p.apoio).toEqual({ series: 2, min: 6, max: 8 })
    expect(p.totalSeries).toBe(3)
    expect(faixaDaSerie(p, 0)).toEqual({ min: 4, max: 6, principal: true })
    expect(faixaDaSerie(p, 1)).toEqual({ min: 6, max: 8, principal: false })
  })

  it('reconhece "por perna" e "por lado"', () => {
    expect(lerPrescricao('4 × 8-10 por perna').porLado).toBe('perna')
    expect(lerPrescricao('3 × 10-12 por lado').porLado).toBe('lado')
    expect(lerPrescricao('3 × 8-10').porLado).toBeNull()
  })

  it('falha alto em prescrição desconhecida, em vez de inventar', () => {
    expect(() => lerPrescricao('até a falha')).toThrow()
  })

  it('lê referências, inclusive carga adicional e "novo"', () => {
    expect(lerReferencia('60 × 7')).toEqual({ kg: 60, reps: 7, cargaAdicional: false })
    expect(lerReferencia('+10 × 8')).toEqual({ kg: 10, reps: 8, cargaAdicional: true })
    expect(lerReferencia('novo')).toBeNull()
  })

  it('converte descansos', () => {
    expect(lerDescanso('90 s')).toBe(90)
    expect(lerDescanso('3 min')).toBe(180)
    expect(lerDescanso('2 min')).toBe(120)
  })
})

describe('força', () => {
  it('1RM de Epley', () => {
    expect(umRmEstimado(100, 1)).toBe(100)
    expect(umRmEstimado(80, 10)).toBe(106.7)
    expect(umRmEstimado(0, 10)).toBe(0)
  })

  it('soma o peso corporal quando a carga é adicional', () => {
    expect(umRmEstimado(10, 8, 69)).toBe(umRmEstimado(79, 8))
  })

  it('volume = soma de kg × reps', () => {
    expect(volume([{ kg: 80, reps: 10 }, { kg: 82.5, reps: 9 }])).toBe(800 + 742.5)
  })

  const series = [
    { exercicioId: 'e', kg: 80, reps: 10, feitaEm: '2026-11-01T10:00:00', rodada: 1 },
    { exercicioId: 'e', kg: 82.5, reps: 9, feitaEm: '2026-11-01T10:05:00', rodada: 1 },
    { exercicioId: 'e', kg: 85, reps: 8, feitaEm: '2026-11-08T10:00:00', rodada: 5 },
  ]

  it('recordes por critério', () => {
    const r = recordes(series)
    expect(r.maiorCarga?.kg).toBe(85)
    expect(r.maisReps?.reps).toBe(10)
    expect(r.melhor1Rm?.valor).toBe(umRmEstimado(85, 8))
  })

  it('evolução diária agrupa por dia e escolhe a melhor série', () => {
    const e = evolucaoDiaria(series)
    expect(e.map((d) => d.dia)).toEqual(['2026-11-01', '2026-11-08'])
    expect(e[0].series).toBe(2)
    expect(e[0].melhor.kg).toBe(82.5)
  })

  it('compara rodada 1 contra rodada 5', () => {
    const c = compararRodadas(series, 1, 5)
    expect(c.a).toBe(umRmEstimado(82.5, 9))
    expect(c.b).toBe(umRmEstimado(85, 8))
    expect(c.delta).not.toBeNull()
    expect(compararRodadas(series, 1, 4).delta).toBeNull()
  })
})

describe('rodadas', () => {
  const fichas = ['ua', 'la', 'ub', 'lb']
  it('começa pela primeira ficha da rodada 1', () => {
    expect(proximoPasso(fichas, null)).toEqual({ fichaId: 'ua', rodada: 1, blocoConcluido: false })
  })
  it('avança dentro da rodada e vira a rodada no fim', () => {
    expect(proximoPasso(fichas, { fichaId: 'la', rodada: 2 })).toEqual({ fichaId: 'ub', rodada: 2, blocoConcluido: false })
    expect(proximoPasso(fichas, { fichaId: 'lb', rodada: 2 })).toEqual({ fichaId: 'ua', rodada: 3, blocoConcluido: false })
  })
  it('marca o bloco como concluído depois do deload', () => {
    expect(proximoPasso(fichas, { fichaId: 'lb', rodada: 6 }).blocoConcluido).toBe(true)
  })
})

describe('exportação', () => {
  const linha: LinhaExportacao = {
    data: '2026-11-01',
    hora: '10:00',
    plano: 'Bloco 1',
    ficha: 'Upper A',
    rodada: 1,
    exercicio: 'Supino reto, com "pausa"',
    grupo_muscular: 'Peitoral',
    serie: 1,
    tipo: 'principal',
    carga_kg: 62.5,
    reps: 6,
    rir: 3,
    rpe: null,
    descanso_s: 90,
    lado: null,
    um_rm_estimado_kg: 75,
    volume_kg: 375,
    observacao: null,
  }

  it('CSV com cabeçalho fixo, ponto decimal e aspas escapadas', () => {
    const csv = paraCsv([linha])
    const [cab, l1] = csv.replace('﻿', '').trim().split('\r\n')
    expect(cab).toBe(COLUNAS.join(','))
    expect(l1).toContain('"Supino reto, com ""pausa"""')
    expect(l1).toContain(',62.5,')
  })

  it('JSON autodescrito com unidades', () => {
    const j = JSON.parse(paraJson([linha], { exercicio: 'todos' }))
    expect(j.formato).toBe('talesroberto.treino.v1')
    expect(j.unidades.carga).toBe('kg')
    expect(j.total).toBe(1)
  })

  it('planilha tem cabeçalho e uma linha por série', () => {
    const p = paraPlanilha([linha])
    expect(p).toHaveLength(2)
    expect(p[1][COLUNAS.indexOf('carga_kg')]).toBe(62.5)
  })
})

describe('Bloco 1 transcrito da planilha', () => {
  const nomes = new Set(EXERCICIOS.map((e) => e.nome))

  it('tem as quatro fichas na ordem da rodada', () => {
    expect(FICHAS.map((f) => f.nome)).toEqual(['Upper A', 'Lower A', 'Upper B', 'Lower B'])
    expect(PLANO.rodadas).toHaveLength(6)
  })

  it('bate com o total de séries de cada ficha na planilha', () => {
    const total = (nome: string) =>
      FICHAS.find((f) => f.nome === nome)!.itens.reduce((s, i) => s + lerPrescricao(i.prescricao).totalSeries, 0)
    expect(total('Upper A')).toBe(25)
    expect(total('Lower A')).toBe(21)
    expect(total('Upper B')).toBe(28)
    expect(total('Lower B')).toBe(21)
  })

  it('todo item aponta para um exercício cadastrado e tem campos legíveis', () => {
    for (const f of FICHAS)
      for (const i of f.itens) {
        expect(nomes.has(i.exercicio), i.exercicio).toBe(true)
        expect(() => lerPrescricao(i.prescricao)).not.toThrow()
        expect(() => lerDescanso(i.descanso)).not.toThrow()
        if (i.referencia !== 'novo') expect(lerReferencia(i.referencia), i.referencia).not.toBeNull()
      }
  })

  it('não tem exercício duplicado', () => {
    expect(nomes.size).toBe(EXERCICIOS.length)
  })

  it('metas do corpo como na aba Corpo', () => {
    expect(METAS_CORPO.kcal).toBe(2770)
    expect(METAS_CORPO.proteinaG).toBe(138)
  })
})

import { anilha, fechouTopo, planejarSeries } from './planejamento'

describe('planejamento das séries do dia', () => {
  const supino = {
    principal_series: 1,
    principal_min: 4,
    principal_max: 6,
    apoio_series: 2,
    apoio_min: 6,
    apoio_max: 8,
    referencia_kg: 60,
    referencia_reps: 7,
  }

  it('sem histórico parte da referência; apoio ~10% abaixo, nas faixas certas', () => {
    const p = planejarSeries(supino, { deload: false, anteriores: [] })
    expect(p.map((s) => s.tipo)).toEqual(['principal', 'apoio', 'apoio'])
    expect(p[0]).toMatchObject({ kgSugerido: 60, repsSugeridas: 6, min: 4, max: 6, origem: 'referencia' })
    expect(p[1]).toMatchObject({ kgSugerido: 55, repsSugeridas: 7, min: 6, max: 8 })
  })

  it('com histórico repete o que foi feito na mesma série', () => {
    const anteriores = [
      { numero: 1, kg: 65, reps: 5, tipo: 'principal' },
      { numero: 2, kg: 57.5, reps: 8, tipo: 'apoio' },
      { numero: 3, kg: 57.5, reps: 7, tipo: 'apoio' },
    ]
    const p = planejarSeries(supino, { deload: false, anteriores })
    expect(p.map((s) => [s.kgSugerido, s.repsSugeridas])).toEqual([
      [65, 5],
      [57.5, 8],
      [57.5, 7],
    ])
    expect(p.every((s) => s.origem === 'ultima')).toBe(true)
  })

  it('deload: uma série a menos e ~15% menos carga', () => {
    const p = planejarSeries(supino, { deload: true, anteriores: [{ numero: 1, kg: 70, reps: 5, tipo: 'principal' }] })
    expect(p).toHaveLength(2)
    expect(p[0].kgSugerido).toBe(anilha(70 * 0.85))
  })

  it('exercício novo, sem referência, não inventa carga', () => {
    const p = planejarSeries({ ...supino, principal_series: null, referencia_kg: null, referencia_reps: null }, { deload: false, anteriores: [] })
    expect(p.every((s) => s.kgSugerido === null && s.tipo === 'normal')).toBe(true)
  })

  it('progressão dupla', () => {
    expect(fechouTopo([{ reps: 8, max: 8 }, { reps: 8, max: 8 }])).toBe(true)
    expect(fechouTopo([{ reps: 8, max: 8 }, { reps: 7, max: 8 }])).toBe(false)
  })
})
