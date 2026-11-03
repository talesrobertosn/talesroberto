# Passo a passo: colocar o bunker no ar

São cerca de 20 minutos de cliques. Siga na ordem. Onde aparecer **(você)**, é algo que só você pode fazer: criar contas e digitar senhas.

Os nomes dos menus do Supabase mudam de vez em quando. Se algum não bater exatamente, procure pelo nome mais parecido.

---

## Parte 1 — Supabase

### 1. Criar o projeto (você)

1. Entre em https://supabase.com e faça login. Pode ser com a mesma conta do ortoquestoes ou com uma nova.
2. Clique em **New project**.
3. Preencha:
   - **Name:** `bunker-pessoal`
   - **Database Password:** clique em *Generate a password* e **guarde no seu gerenciador de senhas**. Ela não é a senha de login do site.
   - **Region:** *South America (São Paulo)*
   - **Plan:** Free serve para esta fase.
4. Clique em **Create new project** e espere uns 2 minutos.

> O plano gratuito **pausa o projeto depois de 7 dias sem nenhum acesso**. Se você usar o treino toda semana, isso não acontece. Se pausar, é só entrar no painel e clicar em *Restore*: nada se perde. O módulo clínico (Fase 4) vai para um projeto pago, separado.

### 2. Fechar a porta para cadastros

1. Menu lateral: **Authentication → Sign In / Providers**.
2. **Desligue** *Allow new users to sign up*.
3. Em **Email**, deixe o provedor ligado.
4. Clique em **Save**.

### 3. Exigir senha forte

1. Ainda em **Authentication**, procure **Password security** ou *Password Requirements*.
2. **Minimum password length:** `14`.
3. **Password requirements:** *Lowercase, uppercase letters, digits and symbols*.
4. Se aparecer *Prevent use of leaked passwords*, ligue (só existe no plano pago; se não aparecer, tudo bem).
5. Clique em **Save**.

### 4. Autenticador (não é mais usado)

Desde 03/11/2026 o bunker entra **só com a senha** (pedido do Tales, para ser rápido na academia). Não precisa ligar nada aqui.

### 5. Criar o seu usuário (você)

1. **Authentication → Users → Add user → Create new user**.
2. Coloque o seu e-mail e uma **senha forte nova**, só para o bunker.
3. Marque **Auto Confirm User**.
4. Clique em **Create user**.

### 6. Endereço do site

1. **Authentication → URL Configuration**.
2. **Site URL:** `https://talesrobertosn.github.io/talesroberto/bunker/`
3. Clique em **Save**.

### 7. Criar as tabelas

1. Menu lateral: **SQL Editor → New query**.
2. Abra o arquivo `supabase/migrations/20261102000100_fundacao.sql` deste repositório, copie **tudo**, cole no editor e clique em **Run**. Deve aparecer *Success. No rows returned*.
3. Faça o mesmo com os outros arquivos de `supabase/migrations/`, **em ordem de nome**, cada um uma única vez:
   - `20261102000200_academia_corpo_diario.sql`
   - `20261102000300_importar_plano.sql`
   - `20261103000100_senha_notas_aparelhos.sql` (login só com senha, Notas e Aparelhos)
   - `20261103000200_pacientes.sql` (Pacientes, evoluções e o bucket privado das imagens)
   - `20261103000300_atendimento.sql` (hospital, cidade e código de atendimento; livro de cirurgias)
   - `20261103000400_agenda_projetos.sql` (Agenda, Projetos e o bucket "arquivos", o pendrive)
   - `20261103000500_troca_senha.sql` (troca de senha que confere a senha atual e a data de nascimento)

   Depois do último, grave a sua data de nascimento (ela não fica no código):

   ```sql
   update private.dono set nascimento = 'AAAA-MM-DD';
   ```

### 8. Dizer ao banco que você é o dono

No **SQL Editor**, em uma nova query, cole a linha abaixo trocando pelo seu e-mail e clique em **Run**:

```sql
insert into private.dono (user_id)
select id from auth.users where email = 'SEU-EMAIL-AQUI';
```

Deve aparecer *Success. 1 row affected*. Se aparecer *0 rows*, o e-mail não bateu com o do passo 5.

### 9. Copiar os dois valores públicos

1. **Project Settings → API Keys** (ou **Connect**).
2. Copie:
   - **Project URL**, algo como `https://abcdxyz.supabase.co`;
   - **Publishable key**, que começa com `sb_publishable_`.

> **Nunca** copie a *secret key* nem a *service_role*. Elas não vão para o site em hipótese nenhuma.

---

## Parte 2 — GitHub

### 10. Colocar os valores no repositório

1. Abra https://github.com/talesrobertosn/talesroberto e vá em **Settings → Secrets and variables → Actions**.
2. Abra a aba **Variables** e clique em **New repository variable**. Crie duas:
   - `VITE_SUPABASE_URL` com a Project URL;
   - `VITE_SUPABASE_PUBLISHABLE_KEY` com a publishable key.

### 11. Ligar o GitHub Pages

1. Em **Settings → Pages**, em **Source**, escolha **GitHub Actions**.
2. Vá na aba **Actions** do repositório e rode de novo o último *Publicar*, ou espere o próximo push.

---

## Parte 3 — Primeiro acesso

### 12. Entrar

1. Abra `https://talesrobertosn.github.io/talesroberto/bunker/` e digite a senha. O e-mail já vem preenchido.
2. No iPhone, deixe as **Chaves do iCloud** salvarem a senha: da próxima vez basta tocar na sugestão do teclado, e o site entra sozinho.
3. A sessão fica salva no aparelho: a senha só é pedida de novo depois de sair ou de desconectar o aparelho em **Mais → Ajustes → Aparelhos conectados**.

> Dica: no Safari, **Compartilhar → Adicionar à Tela de Início** deixa o bunker com cara de app.

### 14. Começar o treino

Abra **Treino** e toque em **Começar com o Bloco 1**. Os quatro treinos da planilha, com as referências, entram no banco.

---

## Esqueci a senha

No **SQL Editor**, troque a senha e o e-mail e rode (depois apague a query, porque a senha fica escrita nela):

```sql
update auth.users
set encrypted_password = extensions.crypt('SENHA-NOVA', extensions.gen_salt('bf'))
where email = 'SEU-EMAIL-AQUI';
```

Ligue o MFA da sua conta do **painel** do Supabase em **Account → Security**: é ele que protege o banco inteiro.
