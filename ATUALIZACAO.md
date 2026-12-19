# Como aplicar a atualização no CRM (versão 2)

São dois passos e levam uns 10 minutos. Faça **primeiro o banco (Supabase)** e **depois o código (GitHub)**.

## O que mudou

- **Cadastro do lead:** nome, WhatsApp, e-mail, cidade, estado, setor, origem e **várias máquinas, cada uma com o seu valor**. O valor total do lead é a soma das máquinas.
- **Vendedor automático:** o lead fica com quem cadastrou. O gestor continua podendo transferir na ficha.
- **Campos obrigatórios por etapa:**
  - Em qualificação: WhatsApp
  - Em andamento: setor de atuação e origem do lead
  - Proposta enviada: e-mail, cidade, estado e máquina(s) com valor
- **Sem contato → Em qualificação:** a janela mostra só as boas práticas e o botão **ESTOU CIENTE**, sem tarefa obrigatória. Se o lead ainda não tiver WhatsApp, a janela pede o número.
- **Em andamento:** a janela de movimentação não pede mais o agendamento de atividade.
- **Venda confirmada:** abre a janela "O que fazer agora", com registrar o comprovante de pagamento e enviar as orientações e próximos passos ao cliente.
- **Alertas de follow-up:**
  - Em qualificação, parado 24 horas: "Fazer follow-up para qualificar o lead"
  - Em andamento, parado 7 dias: "Hora de formalizar uma proposta"
  - Proposta enviada, parado 7 dias: "Avançar para fechamento"
  - Em fechamento, parado 2 dias: "A venda precisa ser efetivada"
- **Botão Treinamento** (amarelo, no alto do menu): abre o treinamento do Funil Padrão.
- **Material de apoio:** página nova com catálogos, tabelas de cálculos, vídeos, promoções e QR codes, igual à pasta INTERFORM do Drive, com busca.

## Passo 1. Atualizar o banco no Supabase

1. Entre no Supabase e abra o projeto do CRM.
2. Menu da esquerda: **SQL Editor → New query**.
3. Abra o arquivo `supabase/schema.sql` desta versão, copie tudo, cole no editor e clique em **Run**.
4. Deve aparecer **Success**.

Pode rodar com o CRM em uso: nenhum dado é apagado. As máquinas e os valores já cadastrados nos leads antigos são copiados automaticamente para a nova lista de máquinas.

## Passo 2. Atualizar o código no GitHub (repositório `loginfunil`)

1. Descompacte o `rhino-crm-v2.zip`.
2. No GitHub, abra o repositório **loginfunil** e clique em **Add file → Upload files**.
3. Da pasta descompactada, arraste **as pastas `src` e `supabase`** e os arquivos `README.md` e `ATUALIZACAO.md`.
4. Clique em **Commit changes**.
5. A Vercel publica sozinha em cerca de 1 minuto. Depois, atualize a página do CRM (Ctrl+F5).

> Os arquivos com o mesmo nome são substituídos. Se alguém alterou algum arquivo de `src` direto no GitHub depois da primeira versão, essa alteração será sobrescrita. Nesse caso, me avise antes.

### Arquivos alterados nesta versão

- Novos: `src/components/MaquinasEditor.tsx`, `src/lib/material.ts`, `src/pages/MaterialApoio.tsx`
- Alterados: `App.tsx`, `index.css`, `components/Cartao.tsx`, `Filtros.tsx`, `Layout.tsx`, `LeadForm.tsx`, `MoverEtapa.tsx`, `PropostaForm.tsx`, `lib/data.ts`, `lib/funil.ts`, `pages/Agenda.tsx`, `Dashboard.tsx`, `Funil.tsx`, `LeadFicha.tsx`, `Leads.tsx`, `Relatorios.tsx`, `supabase/schema.sql`

## Onde mudar no futuro

- **Lista de máquinas sugeridas, prazos e mensagens dos alertas, boas práticas e orientações de venda:** `src/lib/funil.ts`
- **Material de apoio (incluir ou remover arquivos do Drive):** `src/lib/material.ts`. As instruções estão no topo do arquivo.
