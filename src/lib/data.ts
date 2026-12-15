import { supabase, buscarTodos } from './supabase'
import type { Atividade, HistoricoEtapa, Lead, Proposta } from './types'
import { prazoEstourado, TIPOS_CONTATO } from './funil'

export async function carregarLeads() {
  return buscarTodos<Lead>((de, ate) => supabase.from('leads').select('*').order('created_at', { ascending: false }).range(de, ate))
}

export async function carregarTarefasPendentes() {
  return buscarTodos<Atividade>((de, ate) =>
    supabase.from('atividades').select('*').is('concluida_em', null).not('agendada_para', 'is', null).order('agendada_para').range(de, ate),
  )
}

export async function carregarPropostas() {
  return buscarTodos<Proposta>((de, ate) => supabase.from('propostas').select('*').range(de, ate))
}

export async function carregarHistorico() {
  return buscarTodos<HistoricoEtapa>((de, ate) => supabase.from('historico_etapas').select('*').order('created_at').range(de, ate))
}

export async function contextoDoLead(leadId: string) {
  const [contatos, propostas, tarefas] = await Promise.all([
    supabase.from('atividades').select('id', { count: 'exact', head: true }).eq('lead_id', leadId).in('tipo', TIPOS_CONTATO).not('concluida_em', 'is', null),
    supabase.from('propostas').select('id', { count: 'exact', head: true }).eq('lead_id', leadId),
    supabase.from('atividades').select('id', { count: 'exact', head: true }).eq('lead_id', leadId).is('concluida_em', null).gte('agendada_para', new Date(Date.now() - 86400000).toISOString()),
  ])
  return {
    contatosRealizados: contatos.count ?? 0,
    propostas: propostas.count ?? 0,
    tarefaFuturaPendente: (tarefas.count ?? 0) > 0,
  }
}

/** Próxima tarefa pendente de cada lead. */
export function proximasPorLead(tarefas: Atividade[]) {
  const m = new Map<string, Atividade>()
  for (const t of tarefas) {
    const atual = m.get(t.lead_id)
    if (!atual || new Date(t.agendada_para!) < new Date(atual.agendada_para!)) m.set(t.lead_id, t)
  }
  return m
}

export interface Alertas {
  semAtendimento: boolean // etapa 1
  followupVencido: boolean
  semProximaAtividade: boolean
  parado: boolean // além do prazo da etapa
  algum: boolean
}

export function alertasDoLead(l: Lead, proxima: Atividade | undefined, agora = new Date()): Alertas {
  const aberto = l.status === 'aberto'
  const a = {
    semAtendimento: l.etapa === 1,
    followupVencido: !!proxima && new Date(proxima.agendada_para!) < agora,
    semProximaAtividade: aberto && !proxima,
    parado: aberto && prazoEstourado(l, agora),
  }
  return { ...a, algum: aberto && (a.followupVencido || a.semProximaAtividade || a.parado || (a.semAtendimento && a.parado)) }
}
