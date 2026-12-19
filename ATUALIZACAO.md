# Como aplicar a atualização no CRM (versão 5: Painel de configurações e PDF)

São 2 passos e levam uns 10 minutos.

> Se você ainda não aplicou a **versão 4 (Automações)**, faça primeiro os passos 2, 3 e 4 do guia da versão 4: agendador, chave da IA e função `interpretar-automacao`. Esses passos continuam valendo e estão resumidos no fim deste arquivo.

## Passo 1. Atualizar o banco no Supabase

1. No Supabase: **SQL Editor → New query**.
2. Cole todo o arquivo `supabase/schema.sql` desta versão e clique em **Run**. Se aparecer o aviso "destructive operation", clique em **Run this query**.
3. Deve aparecer **Success**.

Na primeira vez, o script cria as listas de máquinas, fontes, motivos de perda e segmentos com os valores que o CRM já usava. Rodar o script de novo **não** traz de volta itens que você excluiu.

## Passo 2. Atualizar o código no GitHub (repositório `loginfunil`)

1. Descompacte o `rhino-crm-v5.zip`.
2. No GitHub, abra o **loginfunil** e clique em **Add file → Upload files**.
3. Arraste:
   - as pastas `src` e `supabase`;
   - os arquivos **`package.json`** e **`package-lock.json`** (importante: esta versão usa bibliotecas novas para gerar o PDF; sem esses dois arquivos a publicação na Vercel falha);
   - o arquivo `ATUALIZACAO.md`.
4. Clique em **Commit changes**. A Vercel publica em cerca de 1 minuto. Depois, atualize a página do CRM (Ctrl+F5).

---

## O que mudou

### Menu **Configurações** (somente administrador)
É um painel com 6 abas:

| Aba | O que dá para fazer |
|---|---|
| **Funis** | Ver **Meus funis**; **Adicionar novo funil**; **Editar etapas** (adicionar, excluir, renomear, reordenar e escolher a cor); **Excluir** um funil sem negociações |
| **Usuários** | Criar usuários, mudar o perfil de acesso, ativar e desativar |
| **Máquinas** | Adicionar ou excluir máquinas: as sugestões do cadastro e do filtro |
| **Fontes** | Adicionar ou excluir as origens do lead |
| **Motivos de perda** | Adicionar ou excluir. Cada motivo pode ter um texto de "quando usar", que aparece para o vendedor |
| **Segmentos** | Adicionar ou excluir os setores de atuação |

- O menu "Usuários" saiu do menu principal e foi para Configurações. O link antigo continua funcionando.
- **Excluir um item da lista não muda os leads que já usam esse valor.** Ele só deixa de aparecer como opção nos próximos cadastros.
- Não é possível excluir um funil que tem negociações. Nesse caso, abra "Editar etapas" e desmarque "Funil ativo".
- O Funil Padrão (Método Rhino) continua protegido.

### Exportar em PDF
- **Dashboard:** botão **Exportar PDF**. O arquivo traz os indicadores e os gráficos, com os filtros aplicados no cabeçalho.
- **Relatórios:**
  - **Exportar tudo em PDF**: todos os relatórios num arquivo só;
  - botão **PDF** em cada relatório, para exportar só aquele;
  - o Excel continua disponível.

---

## Lembrete: configurações da versão 4 (Automações)
1. **Agendador:** em Integrations → Cron deve existir o job `rhino-automacoes`. Se não existir, ative **pg_cron** em Database → Extensions e rode o `schema.sql` de novo.
2. **Chave da IA:** crie em console.anthropic.com → API Keys. Depois cadastre no Supabase em Edge Functions → Secrets, com o nome `ANTHROPIC_API_KEY`.
3. **Função de IA:** em Edge Functions → Deploy a new function → Via Editor, use o nome `interpretar-automacao` e cole o arquivo `supabase/functions/interpretar-automacao/index.ts`.
