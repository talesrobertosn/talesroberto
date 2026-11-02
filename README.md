# Tales Roberto

Site pessoal com duas partes:

- **`/`**, a casa: página pública "Dr. Tales Roberto". No futuro vira o site profissional.
- **`/bunker/`**, o quarto escondido: sistema privado de um único dono, com login, autenticador obrigatório e todos os módulos pessoais.

Esconder o endereço só evita atenção. A proteção real fica no banco: RLS em todas as tabelas, exigência do segundo fator (`aal2`) e um único dono cadastrado. Detalhes em [docs/superpowers/specs](docs/superpowers/specs/2026-11-02-bunker-fase0-academia-design.md).

## O que já existe (Fase 0 + Academia)

- **Login** com e-mail, senha e autenticador (TOTP). Permite sair deste aparelho ou de todos.
- **Treino:**
  - o Bloco 1 da planilha (Upper/Lower A/B, rodadas 1–6 com RIR, deload);
  - treino do dia em pares, com cada série salva na hora e sugestão de carga pela última vez;
  - cronômetro de descanso e progressão dupla;
  - progresso por exercício (1RM estimado, recordes, rodada 1 × 5);
  - histórico;
  - exportação em CSV, XLSX e JSON.
- **Corpo:** peso semanal, ritmo de ganho contra a faixa-alvo e metas de macros.
- **Diário:** registros rápidos ou longos, humor, categorias (inclusive personalizadas), etiquetas e busca em português.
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
