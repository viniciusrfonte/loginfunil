# Como aplicar a atualização no CRM (versão 3: filtros de Negociações e funis)

São dois passos e levam uns 10 minutos. Faça **primeiro o banco (Supabase)** e **depois o código (GitHub)**.

## Passo 1. Atualizar o banco no Supabase

1. No Supabase, abra o projeto do CRM e clique em **SQL Editor → New query**.
2. Abra o arquivo `supabase/schema.sql` desta versão, copie tudo, cole no editor e clique em **Run**.
3. Deve aparecer **Success**. Se aparecer um aviso sobre "destructive operation", clique em **Run this query**. Esse aviso aparece porque o script troca o tipo de uma coluna, mas nenhum dado é apagado.

O script funciona em bancos das versões 1, 2 e 2.x. Ele cria as tabelas de funis e de filtros salvos, os campos novos, as funções de busca e os índices.

## Passo 2. Atualizar o código no GitHub (repositório `loginfunil`)

1. Descompacte o `rhino-crm-v3.zip`.
2. No GitHub, abra o repositório **loginfunil** e clique em **Add file → Upload files**.
3. Arraste **as pastas `src` e `supabase`** e o arquivo `ATUALIZACAO.md`. Clique em **Commit changes**.
4. A Vercel publica em cerca de 1 minuto. Depois, atualize a página do CRM (Ctrl+F5).

Não é preciso apagar nenhum arquivo: os antigos `Funil.tsx` e `Leads.tsx` foram substituídos por versões que só redirecionam.

## O que mudou

### Tela Negociações (substitui "Funil de vendas" e "Leads")
- Alternância **Kanban / Lista** e botão **+ Criar**.
- **Quatro filtros no topo:**
  - **Funil de vendas**, com o atalho "Configurar funis" para o administrador.
  - **Responsável:** Todas, Minhas ou vários vendedores marcados, com busca e os botões Limpar e Aplicar.
  - **Status:** Todos, Em andamento, Vendido, Perdido, Pausado ou Não pausado.
  - **Ordenação**, com 14 opções.
- **Botão Filtros (N)**, que abre o painel lateral:
  - **Filtros salvos** e **predefinidos**, com os botões Editar, Excluir e Criar.
  - Caixas para negociações **sem tarefa**, **esfriando** (com o número de dias configurável), **origem Marketing/Site** e **tarefas atrasadas**.
  - Campos vazios, status, nome, qualificação e valor total (com máscara R$).
  - **Cinco datas**, cada uma com atalhos e período personalizado.
  - Empresa, Campanha, Fonte e Produto.
  - Seção **Campos personalizados:** WhatsApp, Máquina(s), Cidade, E-mail, Estado e Setor.
- **Chips** mostram o total de negociações e cada filtro ativo, com ✕ para remover.
- Os filtros ficam na **URL** (dá para mandar o link) e são lembrados no navegador de cada usuário.
- O cabeçalho de cada coluna mostra a **quantidade e a soma do valor** já filtradas.
- Os cartões carregam aos poucos conforme você rola a coluna, então ela aguenta centenas de negociações.
- **Toda a filtragem é feita no banco de dados** (funções `negociacoes_listar` e `negociacoes_resumo`).
- A **Lista** usa os mesmos filtros, tem paginação e exporta para Excel.

### Funis
- Tela **Configurar funis** (somente administrador): cria funis com etapas próprias. Cada etapa tem nome, cor, posição e um tipo: Em andamento, Venda ou Perda. A perda exige justificativa.
- Nos funis novos, a negociação pode ir para qualquer etapa. **O Funil Padrão continua com todas as regras do Método Rhino** e não pode ser alterado.

### Campos novos na negociação
- **Qualificação** de 1 a 5:
  - 5 Proposta Fechada (Quente)
  - 4 Finalizando negociação (Morno)
  - 3 Em análise (Esquentando)
  - 2 Proposta Enviada (Frio)
  - 1 Lead Frio (Sem interesse)
- **Previsão de fechamento.**
- **Pausar / Retomar** a negociação, na ficha. Negociação pausada não gera alerta de follow-up.

## Onde mudar no futuro
- Ordenações, status, qualificações, atalhos de datas, filtros predefinidos e origens de Marketing: `src/lib/filtros.ts`
- Regras de busca no banco: função `negociacoes_filtradas` em `supabase/schema.sql`
