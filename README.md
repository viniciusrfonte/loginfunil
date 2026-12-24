# CRM Rhino Máquinas

CRM comercial próprio da Rhino Máquinas, baseado no **Funil Padrão** (8 etapas: Sem contato, Em qualificação, Em andamento, Proposta enviada, Em fechamento, Máquina vendida, Interesse futuro e Desqualificado).

**Para instalar e publicar, siga o [GUIA_DE_INSTALACAO.md](GUIA_DE_INSTALACAO.md).**

## Tecnologia

- **Front-end:** React + TypeScript + Vite, responsivo (computador, tablet e celular)
- **Banco e login:** Supabase (PostgreSQL + Auth), com segurança por linha (RLS)
- **Hospedagem:** Vercel · **Código:** GitHub

## Funcionalidades

- **Dashboard:** leads recebidos, em atendimento, qualificados, desqualificados, com proposta, vendas, conversão, valor em aberto, valor vendido, sem atendimento e retorno atrasado. Filtros por período, vendedor, produto, origem e etapa.
- **Negociações (Kanban e Lista):** filtros no estilo RD Station (funil, responsável, status, ordenação, painel lateral com filtros avançados e filtros salvos). Toda a filtragem roda no banco (`negociacoes_listar`, `negociacoes_resumo`), e o estado fica na URL. Veja `src/lib/filtros.ts`.
- **Funis:** além do Funil Padrão (Método Rhino), o administrador cria funis com etapas livres em Configurar funis.
- **Funil (Kanban):** arrastar e soltar entre as etapas. O CRM confere os critérios do Funil Padrão e mostra o que falta, com os campos para preencher na hora.
- **Leads:** cadastro completo, busca, filtros, paginação e exportação para Excel.
- **Ficha do cliente:** dados, qualificação (perguntas do treinamento, sinais de lead quente, classificação), linha do tempo, propostas, histórico de alterações, próximas atividades, botão de WhatsApp e transferência entre vendedores.
- **Follow-ups:** vencidos, hoje, próximos 7 dias, sem primeiro atendimento, sem próxima atividade e parados além do prazo.
- **Relatórios (gestão):** desempenho por vendedor, conversão entre etapas, tempo médio de fechamento, motivos de perda, produtos, origens, desempenho mensal e oportunidades paradas. Exportação para Excel.
- **Material de apoio:** catálogos, tabelas, vídeos e QR codes da pasta INTERFORM do Drive (`src/lib/material.ts`). Botão **Treinamento** no topo do menu.
- **Automações (gestão):** o usuário escreve um comando, a IA (Edge Function `interpretar-automacao`) monta a regra, o usuário confere e ativa. O motor `executar_automacoes()` roda a cada 15 min pelo pg_cron. Avisos aparecem em **Notificações**.
- **Integração RD Station (admin, Configurações):** cópia só de ida do RD Station CRM. A Edge Function `sincronizar-rd` (segredo `RD_TOKEN`, Verify JWT desligado) importa só o FUNIL 2027 (segredo opcional `FUNIL_RD` troca o nome): etapas, usuários, negociações, anotações e tarefas, confere a cada 5 min pelo pg_cron + pg_net e recebe webhooks quando o plano permite. Negociações copiadas ficam com `rd_id`, são somente leitura aqui e mostram `rd_pendencias` pelo Método Rhino.
- **Configurações (admin):** funis (criar, editar etapas, excluir), usuários e as listas de máquinas, fontes, motivos de perda e segmentos (tabela `opcoes`).
- **PDF:** Dashboard (imagem dos indicadores e gráficos) e Relatórios (tabelas) exportam em PDF (`src/lib/pdf.ts`).
- **Usuários (admin):** cadastro, perfis de acesso (Administrador, Gestor comercial, Vendedor) e ativação ou desativação.

## Regras garantidas pelo banco de dados

Valem mesmo que alguém tente burlar pela tela:

- Todo lead começa em **Sem contato** e tem um vendedor responsável.
- Só avança uma etapa por vez, nos caminhos permitidos pelo treinamento.
- Campos obrigatórios por etapa: WhatsApp (Em qualificação); setor e origem, mais a necessidade confirmada (Em andamento); e-mail, cidade, estado e máquina(s) com valor (Proposta enviada); decisão de compra e dados de contrato (Em fechamento); pedido assinado e pagamento/financiamento (Máquina vendida); motivo e tarefa de retorno (Interesse futuro); justificativa (Desqualificado).
- **Desqualificado** exige justificativa. A reabertura volta para a etapa em que o negócio estava.
- **Máquina vendida** é final e marca o negócio como ganho.
- Vendedor só vê e altera os próprios leads. Só gestor e administrador transferem oportunidades. Só o administrador exclui.
- Histórico de etapas e de todas as alterações de dados, gravado automaticamente.

## Estrutura

```
supabase/schema.sql      Banco: tabelas, regras do funil, segurança (rode no SQL Editor)
src/lib/funil.ts         Etapas, prazos, listas, perguntas e critérios (configuração central)
src/lib/data.ts          Consultas e cálculo de alertas
src/pages/               Telas: Dashboard, Funil, Leads, LeadFicha, Agenda, Relatorios, Usuarios
src/components/          Formulários, janela de mudança de etapa, cartões, filtros
```

### Tabelas

| Tabela | Conteúdo |
|---|---|
| `profiles` | Usuários, perfil de acesso e se está ativo |
| `leads` | Cliente e oportunidade, etapa, qualificação, fechamento e perda |
| `atividades` | Contatos realizados (ligação, WhatsApp, e-mail, reunião, visita, anotação) e tarefas agendadas |
| `propostas` | Propostas comerciais (produto, configuração, valor, data) |
| `funis`, `funil_etapas` | Funis de vendas e as etapas dos funis criados pelo usuário |
| `automacoes`, `automacao_execucoes` | Automações criadas pelo usuário e o registro do que cada uma fez |
| `notificacoes` | Avisos dentro do CRM |
| `opcoes` | Listas configuráveis: máquinas, fontes, motivos de perda e segmentos |
| `saved_filters` | Filtros salvos (de cada usuário, ou compartilhados com a equipe) |
| `lead_maquinas` | Máquinas de cada lead, com o valor de cada uma (o total vai para o lead) |
| `historico_etapas` | Toda mudança de etapa, com usuário e data |
| `lead_alteracoes` | Auditoria de alterações de dados (antes e depois) |

## Rodar no computador (opcional, para desenvolvimento)

```bash
npm install
cp .env.example .env.local   # preencha com as chaves do Supabase
npm run dev
```

## Integrações futuras (estrutura pronta, ainda não implementadas)

O lead já tem `origem`, `vendedor_id` e as tabelas de atividades. Para receber leads do site, do RD Station, do Meta Ads ou do Google Ads, ou para distribuir leads automaticamente, o caminho recomendado é uma **Supabase Edge Function**, que recebe o webhook e insere o lead em `leads` com a chave de serviço. As notificações automáticas de follow-up podem usar `atividades.agendada_para`. Nenhuma integração está simulada no sistema.
