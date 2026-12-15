# Guia de instalação do CRM Rhino

Tempo estimado: 30 a 40 minutos. Siga na ordem. Você vai criar três contas gratuitas:

- **Supabase**: banco de dados e login dos usuários
- **GitHub**: guarda o código
- **Vercel**: coloca o CRM no ar, com um endereço na internet

> Os nomes dos botões podem mudar um pouco com o tempo. Se não encontrar exatamente o texto indicado, procure o mais parecido no mesmo lugar da tela.

---

## Passo 1. Criar o banco de dados no Supabase

1. Acesse **https://supabase.com** e clique em **Start your project**. Crie a conta (pode entrar com o GitHub ou com e-mail).
2. Clique em **New project**.
3. Preencha:
   - **Name:** `rhino-crm`
   - **Database Password:** clique em **Generate a password** e **guarde essa senha** em um lugar seguro.
   - **Region:** `South America (São Paulo)`
4. Clique em **Create new project** e aguarde 1 a 2 minutos, até o painel do projeto abrir.

## Passo 2. Criar as tabelas e as regras do funil

1. No menu da esquerda do Supabase, clique em **SQL Editor** (ícone de terminal `>_`).
2. Clique em **New query** (ou no **+**).
3. No seu computador, abra o arquivo `supabase/schema.sql` deste projeto com o Bloco de Notas (Windows) ou o TextEdit (Mac). Selecione tudo (Ctrl+A ou Cmd+A) e copie.
4. Cole no editor do Supabase e clique em **Run** (canto inferior direito).
5. Deve aparecer **Success. No rows returned**. Pronto: tabelas, segurança e regras do Funil Padrão estão criadas.

> Se precisar rodar o arquivo de novo no futuro, pode: ele não apaga dados.

## Passo 3. Configurar o login

1. No menu da esquerda, clique em **Authentication**.
2. Entre em **Sign In / Providers** (em versões antigas: **Providers → Email**).
3. Em **Email**, **desligue** a opção **Confirm email** e clique em **Save**.
   Assim, os vendedores que você cadastrar entram direto com a senha provisória.
4. Ainda em **Authentication**, clique em **Users** e depois em **Add user → Create new user**.
5. Preencha **seu e-mail** e **uma senha**, deixe marcado **Auto Confirm User** e clique em **Create user**.

> **O primeiro usuário criado vira Administrador automaticamente.** Os demais usuários você cadastra depois, dentro do próprio CRM.

## Passo 4. Copiar as duas chaves do Supabase

1. No menu da esquerda, clique em **Project Settings** (engrenagem, no rodapé do menu).
2. Clique em **Data API** e copie o **Project URL** (algo como `https://abcdxyz.supabase.co`).
3. Clique em **API Keys** e copie a chave **anon public** (ou a chave **Publishable**, se for essa que aparecer).
4. Cole as duas em um bloco de notas. Você vai usá-las no passo 6.

> Essa chave é pública: ela pode ficar no site, porque a segurança é feita pelas regras do banco (cada vendedor só vê os próprios leads). **Nunca** use a chave `service_role` / `secret` no CRM.

## Passo 5. Enviar o código para o GitHub

1. Acesse **https://github.com** e crie uma conta (botão **Sign up**), se ainda não tiver.
2. No canto superior direito, clique no **+** e depois em **New repository**.
3. Preencha:
   - **Repository name:** `rhino-crm`
   - Marque **Private**
4. Clique em **Create repository**.
5. Na página que abrir, clique no link **uploading an existing file**.
6. Descompacte o arquivo `rhino-crm.zip` no seu computador. Abra a pasta `rhino-crm`, selecione **todo o conteúdo dela** (as pastas `src`, `public`, `supabase` e os arquivos soltos, como `package.json` e `vercel.json`) e arraste para a área do GitHub.
7. Espere todos os arquivos carregarem. Embaixo, clique em **Commit changes**.

> Arraste o **conteúdo** da pasta, não a pasta em si. Na página do repositório, o `package.json` precisa aparecer logo na lista principal.

## Passo 6. Publicar na Vercel

1. Acesse **https://vercel.com**, clique em **Sign Up** e escolha **Continue with GitHub**. Autorize o acesso.
2. No painel, clique em **Add New… → Project**.
3. Na lista de repositórios, ao lado de `rhino-crm`, clique em **Import**. Se ele não aparecer, clique em **Adjust GitHub App Permissions** e libere o repositório.
4. A Vercel detecta sozinha o **Framework Preset: Vite**. Não mude nada em Build/Output.
5. Abra a seção **Environment Variables** e cadastre as duas variáveis abaixo. Para cada uma, digite o nome em **Key**, cole o valor em **Value** e clique em **Add**:

   | Key | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | o Project URL do passo 4 |
   | `VITE_SUPABASE_ANON_KEY` | a chave anon/publishable do passo 4 |

6. Clique em **Deploy** e aguarde cerca de 1 minuto.
7. Clique em **Continue to Dashboard** e depois em **Visit**. Esse é o endereço do seu CRM (algo como `https://rhino-crm.vercel.app`). Copie o endereço.

> Se você esqueceu as variáveis, o CRM mostra "Configuração pendente". Nesse caso, vá em **Settings → Environment Variables**, cadastre as duas e depois, em **Deployments**, clique nos três pontinhos do último deploy e em **Redeploy**.

## Passo 7. Informar o endereço do CRM ao Supabase

Esse passo faz o link de "Esqueci minha senha" abrir o CRM.

1. No Supabase, vá em **Authentication → URL Configuration**.
2. Em **Site URL**, cole o endereço da Vercel e clique em **Save**.

## Passo 8. Primeiro acesso e cadastro da equipe

1. Abra o endereço do CRM e entre com o e-mail e a senha do passo 3.
2. No menu, clique em **Usuários → Novo usuário**.
3. Cadastre cada vendedor com nome, e-mail, uma senha provisória (mínimo de 8 caracteres) e o perfil de acesso (**Vendedor**, **Gestor comercial** ou **Administrador**).
4. Envie o endereço do CRM, o e-mail e a senha provisória para cada pessoa. Cada uma pode trocar a senha em **Alterar senha**, no rodapé do menu.

Pronto: o CRM está no ar. 🎉

---

## Como fazer alterações no futuro

- Toda alteração enviada ao GitHub é publicada automaticamente pela Vercel em cerca de 1 minuto.
- **Listas** (origens, setores, produtos, justificativas, perguntas) e **prazos das etapas** ficam em `src/lib/funil.ts`.
- **Critérios para avançar de etapa** ficam em dois lugares, que devem ser alterados juntos:
  - `src/lib/funil.ts`, na função `requisitosEtapa` (o que a tela mostra)
  - `supabase/schema.sql`, na função `pendencias_etapa` (o que o banco garante). Depois de alterar, rode o arquivo de novo no SQL Editor.

## Problemas comuns

| Sintoma | Solução |
|---|---|
| "Configuração pendente" | Faltam as variáveis na Vercel (passo 6). |
| "E-mail ou senha incorretos" | Confira o usuário em Supabase → Authentication → Users. |
| "Acesso bloqueado" | O usuário está inativo. O administrador libera em Usuários → Editar → Usuário ativo. |
| Novo vendedor não consegue entrar | A opção "Confirm email" está ligada (passo 3). Desligue ou peça para ele confirmar o e-mail. |
| Página em branco ao atualizar (F5) | Confira se o arquivo `vercel.json` foi enviado ao GitHub. |
