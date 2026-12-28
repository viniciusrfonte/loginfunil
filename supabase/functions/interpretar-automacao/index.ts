// =====================================================================
//  Edge Function: interpretar-automacao
//  Recebe o comando escrito pelo usuário e devolve a "regra" que o motor
//  de automações do CRM sabe executar. Usa a API da Anthropic (Claude).
//
//  Segredo necessário (Supabase > Edge Functions > Secrets):
//    ANTHROPIC_API_KEY = sua chave da Anthropic
//  Opcional:
//    MODELO_IA = modelo a usar (padrão: claude-haiku-5-5)
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const GATILHOS = ['parado', 'sem_contato', 'sem_interacao', 'tarefa_vencida', 'novo_lead', 'entrou_etapa', 'venda_fechada', 'lead_perdido']
const ACOES = ['transferir_rodizio', 'transferir_para', 'criar_tarefa', 'anotar', 'notificar', 'qualificar', 'pausar', 'copiar_para_funil']
const FUNIL_PADRAO = '00000000-0000-0000-0000-000000000001'

const ferramenta = {
  name: 'montar_automacao',
  description: 'Converte o pedido do usuário em uma regra de automação do CRM.',
  input_schema: {
    type: 'object',
    properties: {
      entendeu: { type: 'boolean', description: 'true se foi possível montar uma regra útil com o que o CRM sabe fazer' },
      nao_suportado: { type: 'array', items: { type: 'string' }, description: 'Partes do pedido que o CRM não consegue fazer (ex.: enviar WhatsApp automático). Em português, curto.' },
      duvidas: { type: 'array', items: { type: 'string' }, description: 'Suposições feitas por falta de informação no pedido. Em português, curto.' },
      regra: {
        type: 'object',
        properties: {
          gatilho: {
            type: 'object',
            properties: {
              tipo: {
                type: 'string', enum: GATILHOS,
                description: 'parado = tempo sem mudar de etapa; sem_contato = tempo sem ligação/WhatsApp/e-mail/reunião/visita registrados; sem_interacao = tempo sem nenhuma atividade do vendedor; tarefa_vencida = tarefa pendente atrasada há X horas; novo_lead = lead criado (após X horas); entrou_etapa = entrou numa das etapas (após X horas); venda_fechada = negócio ganho; lead_perdido = negócio perdido',
              },
              horas: { type: 'number', description: 'Tempo em HORAS (2 dias = 48). 0 = imediatamente (na próxima verificação, a cada 15 min).' },
            },
            required: ['tipo'],
          },
          etapas: { type: 'array', items: { type: 'string' }, description: 'Chaves das etapas onde vale (use as chaves da lista de etapas). Vazio = todas.' },
          condicoes: {
            type: 'object',
            properties: {
              origens: { type: 'array', items: { type: 'string' } },
              setores: { type: 'array', items: { type: 'string' } },
              estados: { type: 'array', items: { type: 'string' }, description: 'Siglas (PR, SP…)' },
              vendedores: { type: 'array', items: { type: 'string' }, description: 'ids dos vendedores responsáveis atuais' },
              valor_min: { type: 'number' },
              valor_max: { type: 'number' },
              qualificacao_min: { type: 'integer', minimum: 1, maximum: 5 },
              qualificacao_max: { type: 'integer', minimum: 1, maximum: 5 },
              sem_tarefa: { type: 'boolean', description: 'só leads sem tarefa pendente' },
              sem_contato_registrado: { type: 'boolean', description: 'só leads que nunca tiveram contato registrado' },
              maquina_contem: { type: 'string', description: 'parte do nome da máquina de interesse' },
            },
          },
          acoes: {
            type: 'array',
            minItems: 1,
            items: {
              type: 'object',
              properties: {
                tipo: { type: 'string', enum: ACOES, description: 'transferir_rodizio = distribui entre vendedores em rodízio; transferir_para = um vendedor específico; criar_tarefa; anotar = nota na linha do tempo; notificar = aviso dentro do CRM; qualificar = muda a qualificação 1-5; pausar = pausa a negociação; copiar_para_funil = cria uma cópia da negociação em OUTRO funil (a original não muda)' },
                vendedores: { type: 'array', items: { type: 'string' }, description: 'transferir_rodizio: ids dos vendedores do rodízio (vazio = todos os vendedores ativos)' },
                vendedor_id: { type: 'string', description: 'transferir_para: id do vendedor' },
                tipo_atividade: { type: 'string', enum: ['ligacao', 'whatsapp', 'email', 'reuniao', 'visita', 'tarefa'], description: 'criar_tarefa' },
                descricao: { type: 'string', description: 'criar_tarefa: texto da tarefa' },
                em_horas: { type: 'number', description: 'criar_tarefa: para daqui a quantas horas' },
                texto: { type: 'string', description: 'anotar: texto da anotação' },
                destinatarios: { type: 'string', enum: ['gestores', 'responsavel', 'gestores_e_responsavel', 'todos'], description: 'notificar: quem recebe' },
                mensagem: { type: 'string', description: 'notificar: texto; use {lead} para o nome do lead' },
                valor: { type: 'integer', minimum: 1, maximum: 5, description: 'qualificar: nível' },
                funil_id: { type: 'string', description: 'copiar_para_funil: id do funil de destino (da lista de funis de destino)' },
                etapa_destino: { type: 'string', description: 'copiar_para_funil: chave da etapa de destino, dentro do funil de destino' },
                copiar_historico: { type: 'boolean', description: 'copiar_para_funil: levar anotações e interações já feitas (padrão true)' },
              },
              required: ['tipo'],
            },
          },
        },
        required: ['gatilho', 'acoes'],
      },
    },
    required: ['entendeu', 'regra', 'nao_suportado', 'duvidas'],
  },
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const chave = Deno.env.get('ANTHROPIC_API_KEY')
    if (!chave) return json({ erro: 'A chave ANTHROPIC_API_KEY não foi cadastrada nos Secrets das Edge Functions do Supabase.' }, 500)

    // Só gestor ou administrador ativo pode criar automações
    const auth = req.headers.get('Authorization') ?? ''
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
    const { data: usuario } = await sb.auth.getUser()
    if (!usuario?.user) return json({ erro: 'Faça login novamente.' }, 401)
    const { data: perfil } = await sb.from('profiles').select('papel, ativo').eq('id', usuario.user.id).single()
    if (!perfil?.ativo || !['admin', 'gestor'].includes(perfil.papel)) return json({ erro: 'Apenas gestor ou administrador pode criar automações.' }, 403)

    const { comando, contexto } = await req.json()
    if (!comando || String(comando).trim().length < 5) return json({ erro: 'Escreva o que a automação deve fazer.' }, 400)

    const sistema = `Você converte pedidos de automação de um CRM de vendas de máquinas (Rhino Máquinas) em uma regra estruturada.
Use SOMENTE os gatilhos, condições e ações da ferramenta. Nunca invente ações. Se algo pedido não existir (ex.: enviar WhatsApp ou e-mail automático, mudar etapa, apagar), coloque em "nao_suportado" e monte o resto.
O CRM verifica as automações a cada 15 minutos. Converta prazos para HORAS (1 dia = 24).
"Lead parado" = gatilho "parado". "Distribuir/redistribuir entre vendedores" = "transferir_rodizio". "Avisar/alertar" = "notificar" (aviso dentro do CRM).
Use as chaves exatas das etapas e os ids exatos dos vendedores da lista abaixo. Registre em "duvidas" qualquer suposição.
"Copiar/duplicar/criar cópia da negociação em outro funil" = "copiar_para_funil", com funil_id e etapa_destino da lista de funis de destino; o responsável da cópia vai em vendedor_id (id da lista de vendedores; o usuário pode ser citado por nome ou e-mail). Sem responsável citado, deixe vendedor_id vazio (a cópia fica com o mesmo responsável).
Negociação "movida para Máquina vendida", "venda fechada" ou "ganha" = gatilho "venda_fechada" com horas 0 e etapas vazias. A cópia nunca é duplicada e a negociação original nunca é alterada por essa ação; não coloque isso em "nao_suportado".
Se o funil ou a etapa de destino citados não existirem na lista, coloque em "nao_suportado" que é preciso criar o funil/etapa em Configurações → Funis.

Funil: ${contexto?.funil ?? 'Funil Padrão'}
Etapas (chave = nome): ${(contexto?.etapas ?? []).map((e: { chave: string; nome: string }) => `${e.chave} = ${e.nome}`).join('; ')}
Vendedores (id = nome · e-mail · perfil): ${(contexto?.usuarios ?? []).map((u: { id: string; nome: string; email?: string; papel: string }) => `${u.id} = ${u.nome} · ${u.email ?? ''} · ${u.papel}`).join('; ')}
Origens: ${(contexto?.origens ?? []).join(', ')}
Setores: ${(contexto?.setores ?? []).join(', ')}
Funis de destino para cópia (id = nome: etapas chave = nome): ${(contexto?.funis ?? []).map((f: { id: string; nome: string; etapas: { chave: string; nome: string }[] }) => `${f.id} = ${f.nome}: ${f.etapas.map((e) => `${e.chave} = ${e.nome}`).join(', ')}`).join(' | ') || 'nenhum outro funil cadastrado'}`

    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': chave, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('MODELO_IA') || 'claude-haiku-5-5',
        max_tokens: 1500,
        system: sistema,
        tools: [ferramenta],
        tool_choice: { type: 'tool', name: 'montar_automacao' },
        messages: [{ role: 'user', content: String(comando).slice(0, 4000) }],
      }),
    })
    if (!resp.ok) {
      const t = await resp.text()
      return json({ erro: `A IA não respondeu (${resp.status}). Confira a chave e o saldo da conta Anthropic.`, detalhe: t.slice(0, 300) }, 502)
    }
    const dados = await resp.json()
    const uso = dados.content?.find((c: { type: string }) => c.type === 'tool_use')
    if (!uso) return json({ erro: 'A IA não conseguiu montar a automação. Tente escrever de outro jeito.' }, 422)

    // Limpeza final: mantém só gatilhos e ações conhecidos
    const r = uso.input
    const funisDestino: { id: string; etapas: { chave: string; nome: string }[] }[] = contexto?.funis ?? []
    const usuariosOk = new Set((contexto?.usuarios ?? []).map((u: { id: string }) => u.id))
    r.regra.acoes = (r.regra.acoes ?? []).filter((a: { tipo: string }) => ACOES.includes(a.tipo))
    r.nao_suportado = r.nao_suportado ?? []
    r.regra.acoes = r.regra.acoes.flatMap((a: Record<string, unknown>) => {
      if (a.tipo !== 'copiar_para_funil') return [a]
      const f = funisDestino.find((x) => x.id === a.funil_id)
      const chave = String(a.etapa_destino ?? '')
      if (!f || f.id === contexto?.funil_id || !f.etapas.some((e) => e.chave === chave)) {
        r.nao_suportado.push('O funil ou a etapa de destino da cópia não foi encontrado. Confira em Configurações → Funis.')
        return []
      }
      const acao: Record<string, unknown> = { tipo: 'copiar_para_funil', funil_id: f.id, copiar_historico: a.copiar_historico !== false }
      if (f.id === FUNIL_PADRAO) acao.etapa = Number(chave); else acao.etapa_id = chave
      if (a.vendedor_id && usuariosOk.has(a.vendedor_id)) acao.vendedor_id = a.vendedor_id
      return [acao]
    })
    if (!GATILHOS.includes(r.regra?.gatilho?.tipo) || r.regra.acoes.length === 0) r.entendeu = false
    return json(r)
  } catch (e) {
    return json({ erro: 'Erro ao interpretar o comando.', detalhe: String(e) }, 500)
  }
})
