import { supabase, buscarTodos } from './supabase'
import type { Atividade, HistoricoEtapa, Lead, Proposta } from './types'
import { prazoEstourado, TIPOS_CONTATO, type MaquinaLead } from './funil'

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

export async function carregarMaquinas(leadId: string): Promise<MaquinaLead[]> {
  const { data, error } = await supabase.from('lead_maquinas').select('id, maquina, valor').eq('lead_id', leadId).order('created_at')
  if (error) throw new Error(error.message)
  return (data ?? []).map((m) => ({ id: m.id, maquina: m.maquina, valor: m.valor === null ? null : Number(m.valor) }))
}

/** Grava a lista de máquinas do lead: exclui as removidas, atualiza as alteradas e insere as novas. */
export async function salvarMaquinas(leadId: string, linhas: MaquinaLead[]) {
  const atuais = await carregarMaquinas(leadId)
  const validas = linhas.filter((l) => l.maquina.trim())
  const manter = new Set(validas.filter((l) => l.id).map((l) => l.id))
  const remover = atuais.filter((a) => !manter.has(a.id)).map((a) => a.id!)
  if (remover.length) {
    const { error } = await supabase.from('lead_maquinas').delete().in('id', remover)
    if (error) throw error
  }
  for (const l of validas) {
    const dados = { maquina: l.maquina.trim(), valor: l.valor === null || Number.isNaN(l.valor) ? null : l.valor }
    const antes = atuais.find((a) => a.id === l.id)
    if (l.id && antes) {
      if (antes.maquina !== dados.maquina || antes.valor !== dados.valor) {
        const { error } = await supabase.from('lead_maquinas').update(dados).eq('id', l.id)
        if (error) throw error
      }
    } else {
      const { error } = await supabase.from('lead_maquinas').insert({ ...dados, lead_id: leadId })
      if (error) throw error
    }
  }
}

export async function contextoDoLead(leadId: string) {
  const [contatos, propostas, tarefas, maquinas] = await Promise.all([
    supabase.from('atividades').select('id', { count: 'exact', head: true }).eq('lead_id', leadId).in('tipo', TIPOS_CONTATO).not('concluida_em', 'is', null),
    supabase.from('propostas').select('id', { count: 'exact', head: true }).eq('lead_id', leadId),
    supabase.from('atividades').select('id', { count: 'exact', head: true }).eq('lead_id', leadId).is('concluida_em', null).gte('agendada_para', new Date(Date.now() - 86400000).toISOString()),
    carregarMaquinas(leadId),
  ])
  return {
    contatosRealizados: contatos.count ?? 0,
    propostas: propostas.count ?? 0,
    tarefaFuturaPendente: (tarefas.count ?? 0) > 0,
    maquinas,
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
  const aberto = l.status === 'aberto' && !l.pausado
  const quando = proxima?.agendada_para ?? l.proxima_tarefa_em
  const a = {
    semAtendimento: l.etapa === 1,
    followupVencido: !!quando && new Date(quando) < agora,
    semProximaAtividade: aberto && !quando,
    parado: aberto && prazoEstourado(l, agora),
  }
  return { ...a, algum: aberto && (a.followupVencido || a.semProximaAtividade || a.parado || (a.semAtendimento && a.parado)) }
}
