# Como aplicar a atualização no CRM (versão 6: cópia do RD Station)

São 5 passos e levam uns 20 minutos. Depois disso, o CRM copia sozinho as negociações do **FUNIL 2027** do RD Station, com as anotações e tarefas delas.

> Esta versão já inclui tudo das versões anteriores. Se você não aplicou a 5 ou a 5.1, basta seguir este guia.

## Passo 1. Atualizar o banco no Supabase

1. No Supabase, abra **Database → Extensions**. Procure e ative **pg_cron** e **pg_net**, se ainda não estiverem ativas.
2. Vá em **SQL Editor → New query**.
3. Cole todo o arquivo `supabase/schema.sql` desta versão e clique em **Run**. Se aparecer o aviso "destructive operation", clique em **Run this query**.
4. Deve aparecer **Success**.

## Passo 2. Pegar o token do RD Station

1. Entre no **RD Station CRM** com um usuário **administrador**. O token de um vendedor pode não enxergar as negociações dos outros.
2. Clique no seu nome, no canto superior direito, e depois em **Perfil**.
3. Copie o **Token**.

O token dá acesso ao RD inteiro. Cole ele **só** no Supabase, no passo 3. Não cole no código, no GitHub nem na Vercel.

## Passo 3. Guardar o token no Supabase

1. No Supabase: **Edge Functions → Secrets** (ou Settings → Edge Functions → Secrets).
2. Clique em **Add new secret**:
   - Name: `RD_TOKEN`
   - Value: o token copiado no passo 2.
3. Clique em **Save**.

## Passo 4. Publicar a função que copia o RD

1. No Supabase: **Edge Functions → Deploy a new function → Via Editor**.
2. Nome da função: `sincronizar-rd` (exatamente assim).
3. Apague o exemplo e cole todo o arquivo `supabase/functions/sincronizar-rd/index.ts`.
4. Clique em **Deploy function**.
5. Depois de publicada, abra a função, vá em **Details** (ou Settings) e **desligue "Verify JWT"** (ou "Enforce JWT verification"). Clique em **Save**.
   - Isso é necessário porque o RD avisa as novidades sem login. A própria função confere quem está chamando: só um administrador do CRM, ou o RD com uma senha que o CRM gera sozinho.

## Passo 5. Atualizar o código no GitHub (repositório `loginfunil`)

1. Descompacte o `rhino-crm-v6.zip`.
2. No GitHub, abra o **loginfunil** e clique em **Add file → Upload files**.
3. Arraste:
   - as pastas `src` e `supabase`;
   - os arquivos `package.json` e `package-lock.json`;
   - o arquivo `ATUALIZACAO.md`.
4. Clique em **Commit changes**. A Vercel publica em cerca de 1 minuto. Depois, atualize a página do CRM (Ctrl+F5).

## Novidade: administrador altera a senha de outro usuário

Em **Configurações → Usuários**, clique em **Editar** no usuário e depois em **Alterar senha**. Digite a nova senha duas vezes, com no mínimo 6 caracteres, e clique em **Salvar nova senha**. Não é preciso saber a senha atual.

- Só administradores veem e usam esse botão.
- Para trocar a sua própria senha, continue usando **Alterar senha** no menu, embaixo à esquerda.

**Para ativar:**
1. Rode o `schema.sql` novo no Supabase.
2. Suba a pasta `src` no GitHub.

## Novidade: automação "copiar para outro funil"

A aba **Automações** agora aceita pedidos de cópia da negociação para outro funil. Exemplo de comando:

> Quando uma negociação for movida para Máquina vendida, criar uma cópia no funil PÓS VENDAS, na etapa BackLog, para o usuário comercial12@rhinomaquinas.com.br.

- A cópia leva os dados do cliente, as máquinas com os valores, o valor total, a qualificação e as anotações e interações já registradas, cada uma com o autor original.
- As tarefas pendentes ficam só na negociação original.
- **A negociação original não muda:** continua no mesmo funil, na mesma etapa e com o mesmo responsável.
- **Não duplica:** cada negociação é copiada uma vez só para aquele funil, mesmo que volte para Máquina vendida.
- A cópia tem um link para a negociação original, e o novo responsável recebe um aviso em Notificações.
- Também vale para as vendas que chegam do RD Station.

**Antes de usar:**
- O funil de destino e a etapa (ex.: PÓS VENDAS → BackLog) precisam existir em **Configurações → Funis**.
- O responsável precisa ter conta no CRM.

**Importante:** como a IA aprendeu esse pedido novo, publique de novo a função `interpretar-automacao`. No Supabase, abra **Edge Functions → interpretar-automacao → Code**, cole o arquivo novo `supabase/functions/interpretar-automacao/index.ts` e clique em **Deploy**. Se a função ainda não existir, crie como no lembrete do fim deste arquivo.

## Ligar a cópia

1. No CRM, entre como administrador e abra **Configurações → Integração RD Station**.
2. Clique em **Testar conexão**. Deve aparecer o FUNIL 2027, com as etapas e o número de negociações, e os funis que ficam de fora.
3. Clique em **Ligar e importar**.
   - A importação começa na hora e anda enquanto a tela estiver aberta.
   - Se você fechar a tela, ela continua sozinha a cada 5 minutos.
   - Com muitas negociações, pode levar de alguns minutos a algumas horas. O RD libera no máximo 120 consultas por minuto.
4. No fim, o status muda para **Ativa**.

---

## Como a cópia funciona

**Só de ida.** O CRM lê o RD e não altera nada lá. A equipe continua trabalhando no RD durante o teste.

**O que é copiado:** só o que está no **FUNIL 2027**. Os outros funis do RD ficam de fora.
- as etapas do FUNIL 2027;
- as negociações, com contato, WhatsApp, e-mail, empresa, valor, produtos (que viram máquinas), fonte, qualificação, previsão de fechamento e responsável;
- as anotações, ligações, e-mails e mensagens dessas negociações (aparecem na linha do tempo);
- as tarefas dessas negociações, pendentes e concluídas.

**Quando atualiza:**
- **Com webhooks** (o CRM tenta ligar sozinho; depende do plano do RD): a negociação aparece aqui segundos depois de criada ou alterada no RD.
- **Sem webhooks:** o CRM confere o RD **a cada 5 minutos**.
- A tela mostra qual dos dois está valendo.

**Para onde vai cada negociação:**
- Etapas do FUNIL 2027 → **Funil Padrão**, na etapa de mesmo nome.
- Negociação movida no RD para outro funil → sai daqui na próxima atualização.
- Ganha no RD → **6. Máquina vendida**.
- Perdida → **8. Desqualificado**, com o motivo de perda do RD.
- Congelada → **Pausada**.

**Vendedores:**
- O responsável no RD é ligado ao usuário do CRM que tem **o mesmo e-mail**.
- Sem usuário com o mesmo e-mail, a negociação fica com o administrador e o cartão mostra o nome do responsável no RD.
- Para corrigir, crie a conta em Configurações → Usuários com o e-mail do RD. Na próxima atualização daquela negociação, ela passa para ele.

**Método Rhino:**
- As negociações entram **como estão no RD**: as travas do Funil Padrão não impedem a cópia.
- Cada uma mostra o selo **RD · falta N**. Na ficha, aparece a lista do que falta pelo Método Rhino para a etapa em que ela está (ex.: WhatsApp, valor de cada máquina, setor).

**Regras durante o teste:**
- Negociações copiadas **não podem ser editadas nem movidas** aqui. Altere no RD e a mudança aparece aqui.
- Anotações e tarefas que você criar aqui ficam só aqui.
- As **automações** do CRM não agem sobre negociações copiadas do RD.
- Negociação **excluída** no RD some daqui na hora com webhooks ligados. Sem webhooks, exclua aqui manualmente.

**Pausar:** o botão **Pausar cópia** para a atualização e desliga os webhooks. O que já foi copiado continua aqui. **Retomar cópia** traz o que mudou no RD durante a pausa.

## Se algo der errado

| Mensagem | O que fazer |
|---|---|
| "O banco ainda não tem a integração" | Refaça o passo 1. |
| "Não foi possível falar com a função sincronizar-rd" | Refaça o passo 4: confira o nome da função e se "Verify JWT" está desligado. |
| "Falta o segredo RD_TOKEN" | Refaça o passo 3. Depois de salvar o segredo, publique a função de novo (Deploy). |
| "O RD recusou o token (401)" | O token está errado ou foi trocado no RD. Copie de novo e atualize o segredo `RD_TOKEN`. |
| "Não encontrei no RD o funil FUNIL 2027" | O nome do funil no RD mudou. A mensagem mostra os nomes que existem lá. Crie o segredo `FUNIL_RD` (passo 3) com o nome exato, por exemplo `FUNIL 2028`. |
| "Não foi possível ligar os webhooks" | O seu plano do RD não tem webhooks. A cópia funciona do mesmo jeito, a cada 5 minutos. |
| A importação não anda com a tela fechada | Em **Integrations → Cron** deve existir o job `rhino-rd-sincronizacao`. Se não existir, ative pg_cron e pg_net (passo 1, item 1) e rode o `schema.sql` de novo. |

## Lembrete: automações (versão 4)
1. **Agendador:** em Integrations → Cron deve existir o job `rhino-automacoes`.
2. **Chave da IA:** cadastrada em Edge Functions → Secrets com o nome `ANTHROPIC_API_KEY`.
3. **Função de IA:** `interpretar-automacao`, publicada com o arquivo `supabase/functions/interpretar-automacao/index.ts`.
