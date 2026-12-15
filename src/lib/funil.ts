// =====================================================================
//  FUNIL PADRÃO RHINO — configuração central do CRM.
//  Para mudar etapas, prazos, listas ou critérios, edite ESTE arquivo
//  (e, para critérios de avanço, também a função pendencias_etapa
//  em supabase/schema.sql, que garante a regra no banco de dados).
// =====================================================================
import type { Lead } from './types'

export interface Etapa {
  id: number
  nome: string
  tag: string
  descricao: string
  /** Prazo máximo na etapa, em horas (corridas). null = sem prazo. */
  prazoHoras: number | null
  prazoTexto: string
  saida?: boolean
  ganho?: boolean
  cor: string
}

export const ETAPAS: Etapa[] = [
  { id: 1, nome: 'Sem contato', tag: 'Lead novo', descricao: 'Lead chegou, ninguém falou com ele ainda.', prazoHoras: 2, prazoTexto: '2 horas úteis', cor: '#64748b' },
  { id: 2, nome: 'Em qualificação', tag: 'Coletando dados', descricao: 'Contato tentado, buscando a conversa e coletando dados básicos.', prazoHoras: 72, prazoTexto: '3 dias (tentativa a cada 4h)', cor: '#0e7490' },
  { id: 3, nome: 'Em andamento', tag: 'Montando a solução', descricao: 'Lead qualificado, necessidade entendida.', prazoHoras: 168, prazoTexto: '7 dias', cor: '#1d4ed8' },
  { id: 4, nome: 'Proposta enviada', tag: 'Proposta formal', descricao: 'Cliente recebeu proposta formal.', prazoHoras: 168, prazoTexto: '7 dias', cor: '#7c3aed' },
  { id: 5, nome: 'Em fechamento', tag: 'Negociando condições', descricao: 'Cliente decidiu comprar e está com solicitação de contrato.', prazoHoras: 360, prazoTexto: '15 dias', cor: '#c2410c' },
  { id: 6, nome: 'Máquina vendida', tag: 'Ganho', descricao: 'Pedido fechado e pago (ou financiamento aprovado).', prazoHoras: null, prazoTexto: 'Etapa final', ganho: true, cor: '#15803d' },
  { id: 7, nome: 'Interesse futuro', tag: 'Quer, mas não agora', descricao: 'Quer comprar, mas não agora.', prazoHoras: null, prazoTexto: 'Retorno na data combinada', saida: true, cor: '#a16207' },
  { id: 8, nome: 'Desqualificado', tag: 'Justificativa obrigatória', descricao: 'Negócio encerrado, sempre com uma justificativa.', prazoHoras: null, prazoTexto: 'Etapa final', saida: true, cor: '#b91c1c' },
]

export const etapa = (id: number) => ETAPAS.find((e) => e.id === id)!

/** Horário útil usado no prazo de "Sem contato" (2 horas úteis). */
export const HORARIO_UTIL = { inicio: 8, fim: 18, dias: [1, 2, 3, 4, 5] } // seg a sex, 8h às 18h

/** Intervalo entre tentativas de contato em "Em qualificação". */
export const INTERVALO_TENTATIVAS_HORAS = 4

export const ORIGENS = ['Google', 'Meta Ads', 'Instagram', 'Site', 'Indicação', 'Feiras e eventos', 'Influenciador', 'Outros']
export const SETORES = ['Marcenaria', 'Móveis planejados', 'Comunicação visual', 'Gráfica', 'Outro']
export const PRODUTOS = ['Router CNC', 'Laser', 'Outros equipamentos']
export const ESTADOS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO']

export const JUSTIFICATIVAS: [string, string][] = [
  ['Sem retorno', '6 tentativas em 15 dias, alternando ligação e WhatsApp em horários diferentes, todas registradas no CRM, sem resposta.'],
  ['Não é cliente potencial', 'Fornecedor, curioso, estudante, cliente de pós-venda/assistência.'],
  ['Fora do perfil', 'Setor ou necessidade que nossas máquinas não atendem.'],
  ['Sem condição de compra', 'Sem orçamento e sem acesso a financiamento.'],
  ['Comprou de concorrente', 'Fechou com outra empresa.'],
  ['Preço', 'O cliente desistiu da compra por causa do preço.'],
  ['Prazo de entrega', 'O prazo de entrega da máquina não atende a necessidade do cliente.'],
  ['Condição de pagamento', 'As condições de pagamento oferecidas não atendem o cliente.'],
]

export interface Pergunta { id: string; texto: string }

export const PERGUNTAS_QUALIFICACAO: Pergunta[] = [
  { id: 'q_empresa_nome', texto: 'Qual o nome da empresa e o seu nome?' },
  { id: 'q_setor', texto: 'Em qual setor você trabalha? (marcenaria, móveis planejados, comunicação visual, gráfica)' },
  { id: 'q_procura', texto: 'Você está procurando uma máquina para comprar? Para que vai usar?' },
]

export const PERGUNTAS_ANDAMENTO: Pergunta[] = [
  { id: 'a_corte', texto: 'Hoje você corta como? (manual, seccionadora, terceiriza)' },
  { id: 'a_volume', texto: 'Qual o volume de trabalho por mês? (chapas ou projetos)' },
  { id: 'a_materiais', texto: 'Quais materiais e tamanhos de chapa usa? (MDF, ACM, acrílico)' },
  { id: 'a_trocador', texto: 'Precisa de trocador automático de ferramentas? Quantas ferramentas?' },
  { id: 'a_espaco', texto: 'Tem espaço e energia elétrica adequados para a máquina?' },
  { id: 'a_pagamento', texto: 'Como pretende pagar? (à vista, financiamento, cartão BNDES)' },
  { id: 'a_prazo', texto: 'Para quando precisa da máquina funcionando?' },
  { id: 'a_decisao', texto: 'Quem mais participa da decisão de compra?' },
]

export const SINAIS_QUENTES = ['Já sabe o tamanho da máquina', 'Tem prazo definido', 'Já pesquisou preço', 'Pediu financiamento']
export const SINAIS_FUTURO = ['“Só ano que vem”', '“Estou montando o galpão”', '“Esperando crédito sair”']

export const CLASSIFICACOES: Record<string, { label: string; cor: string }> = {
  alto: { label: 'Alto potencial', cor: '#15803d' },
  desenvolvimento: { label: 'Em desenvolvimento', cor: '#a16207' },
  sem_perfil: { label: 'Sem perfil', cor: '#6b7280' },
}

export const TIPOS_ATIVIDADE: Record<string, string> = {
  ligacao: 'Ligação',
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  reuniao: 'Reunião',
  visita: 'Visita / demonstração',
  nota: 'Anotação',
  tarefa: 'Tarefa',
}
export const TIPOS_CONTATO = ['ligacao', 'whatsapp', 'email', 'reuniao', 'visita']

// ---------------------------------------------------------------------
//  Movimentos permitidos (igual a transicao_permitida no banco)
// ---------------------------------------------------------------------
export function destinosPermitidos(l: Pick<Lead, 'etapa' | 'etapa_anterior'>): number[] {
  const de = l.etapa
  if (de === 1) return [2]
  if (de >= 2 && de <= 5) {
    const voltar = Array.from({ length: de - 2 }, (_, i) => i + 2)
    return [...voltar, de + 1, 7, 8]
  }
  if (de === 7) return [3]
  if (de === 8) return l.etapa_anterior ? [l.etapa_anterior] : []
  return []
}

export function movimentoPermitido(l: Pick<Lead, 'etapa' | 'etapa_anterior'>, para: number) {
  return destinosPermitidos(l).includes(para)
}

/** Movimentos que exigem conferir os critérios da etapa de destino. */
export function exigeCriterios(de: number, para: number) {
  return (para > de && para <= 6) || para === 7 || para === 8 || de === 7
}

// ---------------------------------------------------------------------
//  Critérios para entrar em cada etapa (igual a pendencias_etapa no banco)
// ---------------------------------------------------------------------
export interface ContextoLead {
  contatosRealizados: number
  propostas: number
  tarefaFuturaPendente: boolean
}

export interface Requisito {
  chave: string
  texto: string
  ok: boolean
  /** Campo do lead que pode ser preenchido direto na janela de movimentação. */
  campo?: { nome: keyof Lead; tipo: 'texto' | 'email' | 'tel' | 'check' | 'select'; opcoes?: string[] }
  /** Ação especial para cumprir o requisito. */
  acao?: 'registrar_contato' | 'registrar_proposta' | 'agendar_retorno'
}

const vazio = (v: unknown) => v === null || v === undefined || String(v).trim() === ''

export function requisitosEtapa(l: Lead, destino: number, ctx: ContextoLead): Requisito[] {
  switch (destino) {
    case 2:
      return [{ chave: 'contato', texto: 'Registrar a tentativa de contato (ligação ou WhatsApp)', ok: ctx.contatosRealizados > 0, acao: 'registrar_contato' }]
    case 3:
      return [
        { chave: 'nome', texto: 'Nome do contato', ok: !vazio(l.nome), campo: { nome: 'nome', tipo: 'texto' } },
        { chave: 'telefone', texto: 'Telefone', ok: !vazio(l.telefone) || !vazio(l.whatsapp), campo: { nome: 'telefone', tipo: 'tel' } },
        { chave: 'setor', texto: 'Setor de atuação', ok: !vazio(l.setor), campo: { nome: 'setor', tipo: 'select', opcoes: SETORES } },
        { chave: 'origem', texto: 'Fonte do lead', ok: !vazio(l.origem), campo: { nome: 'origem', tipo: 'select', opcoes: ORIGENS } },
        { chave: 'necessidade', texto: 'Necessidade real de máquina confirmada (sabe para que vai usar)', ok: !!l.necessidade_confirmada, campo: { nome: 'necessidade_confirmada', tipo: 'check' } },
      ]
    case 4:
      return [
        { chave: 'maquina', texto: 'Máquina de interesse (modelo e configuração)', ok: !vazio(l.maquina_interesse), campo: { nome: 'maquina_interesse', tipo: 'texto' } },
        { chave: 'email', texto: 'E-mail do lead', ok: !vazio(l.email), campo: { nome: 'email', tipo: 'email' } },
        { chave: 'pediu', texto: 'Cliente pediu proposta', ok: !!l.cliente_pediu_proposta, campo: { nome: 'cliente_pediu_proposta', tipo: 'check' } },
        { chave: 'proposta', texto: 'Proposta formal registrada (produto e valor)', ok: ctx.propostas > 0, acao: 'registrar_proposta' },
      ]
    case 5:
      return [
        { chave: 'decidiu', texto: 'Cliente decidiu pela compra', ok: !!l.decidiu_compra, campo: { nome: 'decidiu_compra', tipo: 'check' } },
        { chave: 'dados', texto: 'Dados para contrato solicitados', ok: !!l.dados_contrato_solicitados, campo: { nome: 'dados_contrato_solicitados', tipo: 'check' } },
      ]
    case 6:
      return [
        { chave: 'cidade', texto: 'Cidade', ok: !vazio(l.cidade), campo: { nome: 'cidade', tipo: 'texto' } },
        { chave: 'estado', texto: 'Estado', ok: !vazio(l.estado), campo: { nome: 'estado', tipo: 'select', opcoes: ESTADOS } },
        { chave: 'pedido', texto: 'Pedido assinado', ok: !!l.pedido_assinado, campo: { nome: 'pedido_assinado', tipo: 'check' } },
        { chave: 'pagamento', texto: 'Entrada paga ou financiamento aprovado', ok: !!l.pagamento_confirmado, campo: { nome: 'pagamento_confirmado', tipo: 'check' } },
      ]
    case 7:
      return [
        { chave: 'motivo', texto: 'Motivo da espera (com as palavras do cliente)', ok: !vazio(l.motivo_espera), campo: { nome: 'motivo_espera', tipo: 'texto' } },
        { chave: 'retorno', texto: 'Tarefa futura para retomar o contato', ok: ctx.tarefaFuturaPendente, acao: 'agendar_retorno' },
      ]
    case 8:
      return [
        { chave: 'justificativa', texto: 'Justificativa da desqualificação', ok: !vazio(l.justificativa_perda), campo: { nome: 'justificativa_perda', tipo: 'select', opcoes: JUSTIFICATIVAS.map((j) => j[0]) } },
      ]
    default:
      return []
  }
}

// ---------------------------------------------------------------------
//  Prazos e alertas
// ---------------------------------------------------------------------

/** Horas úteis decorridas entre duas datas (seg-sex, 8h-18h). */
export function horasUteisEntre(inicio: Date, fim: Date) {
  if (fim <= inicio) return 0
  let total = 0
  const cur = new Date(inicio)
  while (cur < fim) {
    const prox = new Date(cur)
    prox.setMinutes(0, 0, 0)
    prox.setHours(prox.getHours() + 1)
    const ate = prox < fim ? prox : fim
    const util = HORARIO_UTIL.dias.includes(cur.getDay()) && cur.getHours() >= HORARIO_UTIL.inicio && cur.getHours() < HORARIO_UTIL.fim
    if (util) total += (ate.getTime() - cur.getTime()) / 3600000
    cur.setTime(ate.getTime())
    if (total > 1000) break
  }
  return total
}

/** A oportunidade passou do prazo máximo da etapa atual? */
export function prazoEstourado(l: Pick<Lead, 'etapa' | 'etapa_desde'>, agora = new Date()) {
  const e = etapa(l.etapa)
  if (e.prazoHoras === null) return false
  const desde = new Date(l.etapa_desde)
  if (l.etapa === 1) return horasUteisEntre(desde, agora) > e.prazoHoras
  return (agora.getTime() - desde.getTime()) / 3600000 > e.prazoHoras
}
