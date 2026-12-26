# Treino

Site de treino de academia. Sem login e sem servidor: abre e usa.

- **Fichas:** Bloco 1 (Upper/Lower A/B, seis rodadas com RIR e deload).
- **Treino em andamento:** uma tabela de séries por exercício, carga sugerida, descanso com bipe, tela sempre acesa.
- **Progresso e histórico:** 1RM estimado, recordes, rodada 1 × 5; treinos antigos podem ser corrigidos.
- **Exportar** em CSV, XLSX e JSON; **backup** completo em Ajustes.

Os registros ficam no IndexedDB do navegador, em cada aparelho. Nada é enviado para fora.

```bash
npm install
npm run dev
npm test
npm run build
```

O push na `main` publica no GitHub Pages. O endereço antigo `/bunker/` redireciona para a raiz.

```
src/app/       rotas, topo, ajustes
src/treino/    telas do treino e o Bloco 1
src/dados/     IndexedDB, plano inicial e backup
src/dominio/   regras puras e testadas
src/ui/        componentes e estilo
```
