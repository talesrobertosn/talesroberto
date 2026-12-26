import { describe, expect, it } from 'vitest'
import { paraJson, type LinhaExportacao } from '../dominio/exportacao'
import { pacoteBloco1 } from '../treino/importacao'
import { gerarBackup, importarSeries, lerArquivo } from './backup'
import { bancoComPlano } from './semente'

const linha = (campos: Partial<LinhaExportacao>): LinhaExportacao => ({
  data: '2026-11-10', hora: '18:30', plano: 'Bloco 1', ficha: 'Upper A', rodada: 1,
  exercicio: 'Supino reto com barra', grupo_muscular: 'Peitoral', serie: 1, tipo: 'principal',
  carga_kg: 62.5, reps: 5, rir: 3, rpe: null, descanso_s: 90, lado: null,
  um_rm_estimado_kg: 72.9, volume_kg: 312.5, observacao: null, ...campos,
})
const linhas = [
  linha({}),
  linha({ hora: '18:35', serie: 2, tipo: 'apoio', carga_kg: 55 }),
  linha({ data: '2026-11-12', ficha: 'Lower A', exercicio: 'Hack squat', hora: '23:50' }),
  linha({ data: '2026-11-13', ficha: 'Lower A', exercicio: 'Exercício extra', hora: '00:10' }),
]

describe('backup', () => {
  it('traz os treinos do JSON da versão antiga, ligados ao plano', () => {
    const b = bancoComPlano(pacoteBloco1())
    const a = lerArquivo(paraJson(linhas, {}))
    if (a.tipo !== 'series') throw new Error('tipo errado')
    expect(importarSeries(b, a.linhas)).toEqual({ treinos: 2, series: 4, repetidos: 0 })
    expect(b.sessoes.map((s) => s.ficha_nome)).toEqual(['Upper A', 'Lower A'])
    expect(b.sessoes.every((s) => s.ficha_id && s.concluida_em)).toBe(true)
    expect(b.series[0].item_id).not.toBeNull()
    expect(b.exercicios.some((e) => e.nome === 'Exercício extra')).toBe(true)
  })
  it('importar duas vezes não duplica', () => {
    const b = bancoComPlano(pacoteBloco1())
    importarSeries(b, linhas)
    expect(importarSeries(b, linhas)).toEqual({ treinos: 0, series: 0, repetidos: 2 })
    expect(b.series).toHaveLength(4)
  })
  it('o backup completo volta igual', () => {
    const b = bancoComPlano(pacoteBloco1())
    importarSeries(b, linhas)
    expect(lerArquivo(gerarBackup(b))).toEqual({ tipo: 'backup', banco: b })
  })
  it('recusa arquivos estranhos', () => {
    expect(() => lerArquivo('oi')).toThrow()
    expect(() => lerArquivo('null')).toThrow()
    expect(() => lerArquivo('{"formato":"treino.backup.v1","banco":{}}')).toThrow()
    expect(() => lerArquivo('{"formato":"talesroberto.treino.v1","series":[{"exercicio":"x"}]}')).toThrow()
  })
})
