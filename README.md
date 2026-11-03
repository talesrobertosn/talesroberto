# Tales Roberto

Site pessoal com duas partes:

- **`/`**, a casa: página pública "Dr. Tales Roberto". No futuro vira o site profissional.
- **`/bunker/`**, o quarto escondido: o hub pessoal de um único dono, com login só por senha e todos os módulos.

Esconder o endereço só evita atenção. A proteção real fica no banco: RLS em todas as tabelas e um único dono cadastrado. Desde 03/11/2026 o segundo fator não é exigido (entrar rápido na academia). Detalhes em [docs/superpowers/specs](docs/superpowers/specs/2026-11-02-bunker-fase0-academia-design.md).

## O que já existe

- **Pacientes:** nome, nascimento, documento, telefone (ligar e WhatsApp), diagnóstico, pós-operatório automático, linha do tempo de evoluções (consulta, cirurgia, retorno, raio-x) e imagens/PDFs num bucket privado, reduzidas no próprio celular antes de subir.
- **Notas:** abas de texto livre (estilo Dontpad, salvas sozinhas) e abas de lista com checklist; copiar com um toque.
- **Aparelhos conectados:** lista de sessões abertas, desconectar um ou todos os outros; troca de senha.

- **Login** só com a senha (o e-mail vem preenchido), compatível com as Chaves do iCloud.
- **Treino:**
  - o Bloco 1 da planilha (Upper/Lower A/B, rodadas 1–6 com RIR, deload);
  - modo academia: um exercício aberto por vez, alternando o par, botão grande para salvar a série, tela sempre acesa;
  - treinos e séries editáveis e apagáveis a qualquer momento;
  - descanso com bipe e vibração e progressão dupla;
  - progresso por exercício (1RM estimado, recordes, rodada 1 × 5);
  - histórico;
  - exportação em CSV, XLSX e JSON.
- **Corpo:** peso semanal, ritmo de ganho contra a faixa-alvo e metas de macros.
- **Diário:** registros com humor, categorias, pessoas/etiquetas, dia escolhido, busca que ignora acentos e lembrança do que foi escrito há um mês.
- **Aparência:** tema claro e escuro, no celular e no computador.

## Colocar no ar

Siga [docs/PASSO-A-PASSO.md](docs/PASSO-A-PASSO.md).

## Desenvolvimento

```bash
npm install
npm run demo      # bunker com dados fictícios em memória, sem login (só local)
npm test          # regras de treino + testes de segurança do banco (PostgreSQL embutido)
npm run build
```

Para rodar contra o Supabase de verdade, copie `.env.example` para `.env.local` e use `npm run dev`.

## Estrutura

```
index.html, src/casa/        página pública
bunker/index.html, src/bunker/
  auth/                      login e MFA
  dados/                     Supabase + repositório de demonstração
  treino/ corpo/ diario/     módulos
  ui/                        design system
src/dominio/                 regras puras e testadas
supabase/migrations/         esquema, RLS e funções
supabase/tests/              testes de acesso (anônimo, sem MFA, intruso, dono)
```
