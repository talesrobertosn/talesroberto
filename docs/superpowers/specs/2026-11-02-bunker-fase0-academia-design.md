# Bunker — Fase 0 (fundação) + Academia, Corpo e Diário

Data: 2026-11-02 · Autor: Tales Roberto (decisões) e Claude (desenho)

## 1. Objetivo

Um site com duas partes:

- **A casa** (`/`): página pública mínima "Dr. Tales Roberto". No futuro vira o site profissional de médico.
- **O quarto escondido** (`/bunker/`): sistema privado de um único dono. Login, MFA obrigatório e todos os módulos pessoais.

Sucesso desta fase: Tales entra em `/bunker/` pelo celular, registra cada série do treino do dia com poucos toques, vê a evolução de cada exercício e exporta o histórico. Os dados sobrevivem ao F5 porque estão no Supabase, e ninguém sem a senha e o código do autenticador lê nada.

## 2. Decisões e por quê

| Decisão | Motivo |
|---|---|
| Vite + React + TypeScript, sem framework de servidor | Mesmo fluxo que o Tales já usa no ortoquestoes. O GitHub Pages é estático. |
| GitHub Actions publica no GitHub Pages; repositório privado (GitHub Pro) | Já é pago. Cada push na `main` publica sozinho. |
| `@supabase/supabase-js` com chave **publishable** no cliente | Chave pública por desenho. A proteção vem da RLS. Chaves secret/service_role nunca vão para o cliente nem para o repositório. |
| Bunker em caminho, não em subdomínio | Escolha do Tales ("quarto escondido na casa"). |
| Rotas internas do bunker por hash (`/bunker/#/treino`) | O GitHub Pages não reescreve rotas. Com hash, F5 funciona sem truques de 404. |
| CSS próprio com tokens (sem Tailwind) | Identidade visual própria e controle total do design, sem dependência de build extra. |
| Fontes servidas pelo próprio site (`@fontsource`) | Sem requisições a terceiros e mais privacidade. |
| Gráficos em SVG próprio | Leves, nítidos no celular e no mesmo idioma visual. |
| XLSX com `write-excel-file`, carregado só ao exportar | Pequeno e mantido. Não pesa no carregamento. |

### O que esconder o caminho faz e o que não faz

Esconder `/bunker/` só **evita atenção**: não há link, sitemap nem entrada no `robots.txt`, e a página tem `noindex`. **Não é proteção.** O código JavaScript do bunker é público como qualquer site estático. A proteção real é:

1. Supabase Auth com e-mail e senha forte, com cadastro público **desligado**.
2. MFA TOTP **obrigatório**. As políticas RLS exigem `aal2` no JWT. Sem o segundo fator, o banco devolve zero linhas, mesmo com senha correta.
3. Tabela `private.dono` com o UUID do único dono. Mesmo que alguém consiga criar uma conta (por exemplo, se o cadastro for religado por engano), a RLS nega tudo a quem não for o dono.
4. `anon` sem nenhum privilégio nas tabelas.

## 3. Arquitetura

```
index.html              → casa pública (Dr. Tales Roberto)
bunker/index.html       → entrada do quarto escondido (noindex)
src/
  casa/                 → página pública
  bunker/
    app/                → shell, navegação, roteador por hash
    auth/               → login, cadastro do MFA, desafio do MFA, sessões
    dados/              → cliente Supabase + modo demonstração (somente dev)
    treino/             → Academia
    corpo/              → peso e metas
    diario/             → diário e pensamentos
    ui/                 → componentes do design system
  dominio/              → regras puras e testadas (1RM, faixas, rodadas, exportação)
supabase/migrations/    → esquema, RLS e funções
supabase/tests/         → testes pgTAP de RLS (rodam com Supabase local)
```

Cada módulo de tela fala com o banco só por funções do seu `api.ts`. As regras de cálculo vivem em `src/dominio` e são testadas sem banco.

### Modo demonstração

Só em `npm run dev` com `VITE_DEMO=true`, para desenvolver e revisar o design sem Supabase. Os dados ficam na memória do navegador e somem ao recarregar. **Nunca entra no build de produção**: o build falha se `VITE_DEMO` estiver ligado.

## 4. Banco (projeto Supabase pessoal)

Todas as tabelas ficam em `public`, têm `user_id uuid default auth.uid()`, timestamps e RLS:

```sql
using (private.pode_acessar(user_id)) with check (private.pode_acessar(user_id))
-- pode_acessar = user_id = auth.uid() and é o dono and jwt.aal = 'aal2'
```

### Academia

- `treino_exercicios`: nome, grupo muscular, grupos secundários, unilateral e `soma_peso_corporal` (barra fixa com carga: 1RM = corpo + carga).
- `treino_planos`: um bloco ("Bloco 1"). `versao` e `plano_origem_id` guardam as versões. As `rodadas` vão em jsonb (`[{numero, rir, carga}]`), e o plano ativo é único.
- `treino_fichas`: Upper A etc., com tipo (Força/Volume), duração estimada e ordem.
- `treino_itens`: exercício na ficha, com par (A1, A2…), ordem e prescrição. A prescrição guarda o texto original e os campos estruturados: série principal sim/não, faixa da principal, séries e faixa de apoio, "por perna/por lado" e descanso em segundos. Também ficam a **referência inicial** (kg × reps da planilha), em campos próprios, e o texto original.
- `treino_sessoes`: ficha, plano, rodada, início, fim, observações e duração.
- `treino_series`: **uma linha por série**, salva na hora. Guarda exercício, item, número da série, tipo (principal/apoio/normal/aquecimento), kg, reps, RIR, RPE, descanso, lado, observação e horário.

### Corpo

- `corpo_pesos`: data e kg, uma medida por dia.
- `corpo_metas`: altura, idade, fator de atividade e alvos de kcal e macros (uma linha por dono).

### Diário

- `diario_registros`: data/hora, título, texto, humor (1–5), categoria e etiquetas (array).
- `diario_categorias`: categorias personalizadas. As padrão são Positivo, Negativo, Neutro, Reflexão, Gratidão, Aprendizado, Decisão e Ideia.

### Importação do Bloco 1

Não há seed em SQL, porque o dono não existe antes do primeiro login. Quando a Academia está vazia, a tela oferece **"Começar com o Bloco 1"**, que grava exercícios, plano, fichas e itens a partir de `src/bunker/treino/bloco1.ts`, transcrito da planilha. As referências ("última ref.") entram como ponto de partida, **não como sessões inventadas**, porque não têm data.

## 5. Experiência

- **Identidade:** marfim, verde profundo e grafite. Títulos com serifa editorial (Fraunces) e interface em sans precisa (Inter). Números tabulares. Modo escuro automático, com troca manual.
- **Navegação:** barra inferior no celular e lateral no computador. Mostra só os módulos que existem, sem botões levando a páginas vazias.
- **Treino de hoje:** a próxima ficha da rodada é sugerida (rodada = A, B, C, D em sequência, sem dia fixo). Os exercícios aparecem em pares, como na planilha. Cada série vira uma linha com kg e reps pré-preenchidos com a última vez (ou com a referência), botões de ± e um toque para salvar. Depois de salvar, um cronômetro de descanso conta o tempo do par.
- **Progresso:** por exercício, mostra a carga da melhor série, o 1RM estimado (Epley), o volume e os recordes, além da comparação rodada 1 × rodada 5, como na aba Progresso.
- **Exportar:** CSV, XLSX e JSON, filtrando por exercício, ficha, grupo muscular e período. Campos e unidades fixos (kg, s, data ISO).

## 6. Erros e estados

- Supabase não configurado: tela clara dizendo o que falta, sem quebrar.
- Falha ao salvar uma série: a linha fica marcada, mantém os valores e oferece tentar de novo. Nada some em silêncio.
- Sessão expirada ou sem `aal2`: volta para o desafio do MFA.

## 7. Testes

- `npm test` (Vitest) cobre o domínio: parse das prescrições da planilha, 1RM, rodadas e próxima ficha, recordes, exportação CSV/JSON e a integridade do `bloco1.ts`.
- `supabase/tests/rls.sql` (pgTAP) verifica que `anon` não lê nada, que um usuário sem `aal2` não lê nada e que um usuário que não é o dono não lê nada. Esses testes exigem Supabase local (Docker) e **ainda não foram executados** nesta máquina.
- Revisão visual no navegador em modo demonstração, no celular e no computador.

## 8. Fora desta fase

Finanças, Projetos/Tarefas, Coleções, Ortopedia, busca universal e o **módulo clínico**. O módulo clínico terá projeto Supabase próprio, bucket privado, auditoria e casos fictícios, com especificação própria antes da Fase 4.

**Sobre a qualidade das radiografias:** o Supabase Storage guarda o arquivo **byte a byte**, sem recompressão. A perda de qualidade só aconteceria se o próprio site comprimisse a imagem antes do envio, ou se usasse a transformação de imagens do Supabase para exibir. O desenho da Fase 4 guarda sempre o original intacto e gera, à parte, uma miniatura só para a galeria.
