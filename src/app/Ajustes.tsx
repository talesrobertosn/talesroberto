import { useRef, useState } from 'react'
import { repo } from '../dados/repo'
import { gerarBackup, importarSeries, lerArquivo } from '../dados/backup'
import type { Banco } from '../dados/tipos'
import { Folha, useAviso, Voltar } from '../ui/componentes'
import { IconeDownload, IconeLixo } from '../ui/icones'
import { baixar } from '../ui/baixar'
import { hojeLocal } from '../ui/formato'
import { rota } from './rota'
import { aplicarTema, temaSalvo, type Tema } from './tema'

type Confirmar = { tipo: 'restaurar'; banco: Banco } | { tipo: 'apagar' } | null

const TEMAS: [Tema, string][] = [
  ['auto', 'Automático'],
  ['claro', 'Claro'],
  ['escuro', 'Escuro'],
]

export function Ajustes() {
  const [tema, setTema] = useState<Tema>(temaSalvo())
  const [confirmar, setConfirmar] = useState<Confirmar>(null)
  const arquivo = useRef<HTMLInputElement>(null)
  const avisar = useAviso()

  const tentar = async (fn: () => Promise<void>) => {
    try {
      await fn()
    } catch (e) {
      avisar((e as Error).message, 'erro')
    }
  }

  const salvarBackup = () =>
    tentar(async () => {
      baixar(new Blob([gerarBackup(await repo.tudo())], { type: 'application/json' }), `treino-backup-${hojeLocal()}.json`)
      avisar('Backup gerado')
    })

  const importar = (f: File) =>
    tentar(async () => {
      const a = lerArquivo(await f.text())
      if (a.tipo === 'backup') return setConfirmar({ tipo: 'restaurar', banco: a.banco })
      const c = await repo.aplicar((b) => importarSeries(b, a.linhas))
      avisar(c.treinos ? `${c.treinos} treinos e ${c.series} séries importados` : 'Esses treinos já estavam aqui')
    })

  const confirmado = () =>
    tentar(async () => {
      if (confirmar?.tipo === 'restaurar') {
        const { banco } = confirmar
        await repo.aplicar((b) => void Object.assign(b, banco))
        avisar('Backup restaurado')
      } else {
        await repo.recomecar()
        avisar('Registros apagados')
      }
      setConfirmar(null)
    })

  return (
    <div className="pagina">
      <Voltar para={rota('/treino')}>Treino</Voltar>
      <header className="cabecalho">
        <h1 className="titulo">Backup e ajustes</h1>
      </header>

      <section className="secao">
        <h2 className="secao-titulo">Seus registros</h2>
        <div className="painel painel-corpo pilha">
          <p className="subtitulo">
            Os treinos ficam guardados só neste navegador, neste aparelho. Se você limpar os dados do navegador, eles somem. Guarde
            um backup de vez em quando.
          </p>
          <div className="acoes">
            <button className="botao botao-primario" onClick={() => void salvarBackup()}>
              <IconeDownload /> Baixar backup
            </button>
            <button className="botao botao-secundario" onClick={() => arquivo.current?.click()}>
              Importar arquivo
            </button>
          </div>
          <input
            ref={arquivo}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void importar(f)
            }}
          />
          <p className="discreto">
            Importar aceita o backup completo ou o JSON gerado em Exportar, inclusive o da versão antiga do site.
          </p>
        </div>
      </section>

      <section className="secao">
        <h2 className="secao-titulo">Tema</h2>
        <div className="segmentado" role="group" aria-label="Tema" style={{ justifySelf: 'start' }}>
          {TEMAS.map(([v, r]) => (
            <button
              key={v}
              aria-pressed={tema === v}
              onClick={() => {
                aplicarTema(v)
                setTema(v)
              }}
            >
              {r}
            </button>
          ))}
        </div>
      </section>

      <div className="acoes">
        <button className="botao botao-perigo" onClick={() => setConfirmar({ tipo: 'apagar' })}>
          <IconeLixo /> Apagar meus registros
        </button>
      </div>

      <Folha
        aberta={confirmar != null}
        aoFechar={() => setConfirmar(null)}
        titulo={confirmar?.tipo === 'restaurar' ? 'Restaurar este backup?' : 'Apagar todos os registros?'}
      >
        <p className="subtitulo">
          {confirmar?.tipo === 'restaurar'
            ? `O backup tem ${confirmar.banco.sessoes.length} treinos e substitui tudo o que está neste aparelho.`
            : 'Todos os treinos feitos neste aparelho somem e o Bloco 1 volta ao começo. Não dá para desfazer.'}
        </p>
        <div className="acoes">
          <button className="botao botao-perigo" onClick={() => void confirmado()}>
            {confirmar?.tipo === 'restaurar' ? 'Substituir tudo' : 'Apagar tudo'}
          </button>
          <button className="botao botao-secundario" onClick={() => setConfirmar(null)}>
            Cancelar
          </button>
        </div>
      </Folha>
    </div>
  )
}
