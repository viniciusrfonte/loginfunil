import { supabase } from './supabase'
import { QUALIFICACOES } from './filtros'
import { TIPOS_ATIVIDADE } from './funil'
import type { Coluna } from './funis'
import type { Profile } from './types'

export interface Acao {
  tipo: 'transferir_rodizio' | 'transferir_para' | 'criar_tarefa' | 'anotar' | 'notificar' | 'qualificar' | 'pausar' | 'copiar_para_funil'
  vendedores?: string[]
  vendedor_id?: string
  tipo_atividade?: string
  descricao?: string
  em_horas?: number
  texto?: string
  destinatarios?: 'gestores' | 'responsavel' | 'gestores_e_responsavel' | 'todos'
  mensagem?: string
  valor?: number
  /** copiar_para_funil */
  funil_id?: string
  etapa?: number
  etapa_id?: string
  copiar_historico?: boolean
}

export interface Regra {
  gatilho: { tipo: string; horas?: number }
  etapas?: string[]
  condicoes?: {
    origens?: string[]; setores?: string[]; estados?: string[]; vendedores?: string[]
    valor_min?: number; valor_max?: number; qualificacao_min?: number; qualificacao_max?: number
    sem_tarefa?: boolean; sem_contato_registrado?: boolean; maquina_contem?: string
  }
  acoes: Acao[]
}

export interface Automacao {
  id: string
  nome: string
  funil_id: string
  comando: string
  regra: Regra
  ativa: boolean
  execucoes: number
  ultima_execucao: string | null
  criado_por: string | null
  created_at: string
}

export interface Interpretacao { entendeu: boolean; regra: Regra; nao_suportado: string[]; duvidas: string[] }

/** Converte horas em texto ("2 dias", "4 horas"). */
export function tempo(h?: number) {
  if (!h) return 'imediatamente'
  if (h % 24 === 0) return `${h / 24} ${h / 24 === 1 ? 'dia' : 'dias'}`
  return `${h} ${h === 1 ? 'hora' : 'horas'}`
}

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

/**
 * Descrição legível da regra, gerada pelo próprio CRM (não pela IA),
 * para você conferir exatamente o que será executado.
 */
export interface DestinoFunil { id: string; nome: string; colunas: Coluna[] }

export function descreverRegra(r: Regra, colunas: Coluna[], usuarios: Profile[], destinos: DestinoFunil[] = []) {
  const nomeUsu = (id?: string) => usuarios.find((u) => u.id === id)?.nome ?? 'vendedor desconhecido'
  const nomeEtapa = (k: string) => colunas.find((c) => c.chave === k)?.nome ?? `etapa ${k}`
  const g = r.gatilho
  const quando: Record<string, string> = {
    parado: `Quando a negociação ficar ${tempo(g.horas)} parada na mesma etapa`,
    sem_contato: `Quando a negociação ficar ${tempo(g.horas)} sem contato registrado (ligação, WhatsApp, e-mail, reunião ou visita)`,
    sem_interacao: `Quando a negociação ficar ${tempo(g.horas)} sem nenhuma atividade do vendedor`,
    tarefa_vencida: `Quando uma tarefa estiver atrasada há ${tempo(g.horas)}`,
    novo_lead: g.horas ? `${tempo(g.horas)} depois que um lead novo for cadastrado` : 'Quando um lead novo for cadastrado',
    entrou_etapa: g.horas ? `${tempo(g.horas)} depois que a negociação entrar na etapa` : 'Quando a negociação entrar na etapa',
    venda_fechada: g.horas ? `${tempo(g.horas)} depois de uma venda fechada` : 'Quando uma venda for fechada',
    lead_perdido: g.horas ? `${tempo(g.horas)} depois de uma negociação perdida` : 'Quando uma negociação for perdida',
  }
  const linhas: { rotulo: string; texto: string }[] = [{ rotulo: 'Quando', texto: quando[g.tipo] ?? g.tipo }]
  if (r.etapas?.length) linhas.push({ rotulo: 'Etapas', texto: r.etapas.map(nomeEtapa).join(', ') })

  const c = r.condicoes ?? {}
  const cond: string[] = []
  if (c.origens?.length) cond.push(`origem: ${c.origens.join(', ')}`)
  if (c.setores?.length) cond.push(`setor: ${c.setores.join(', ')}`)
  if (c.estados?.length) cond.push(`estado: ${c.estados.join(', ')}`)
  if (c.vendedores?.length) cond.push(`responsável: ${c.vendedores.map(nomeUsu).join(', ')}`)
  if (c.valor_min != null) cond.push(`valor a partir de ${brl(c.valor_min)}`)
  if (c.valor_max != null) cond.push(`valor até ${brl(c.valor_max)}`)
  if (c.qualificacao_min != null) cond.push(`qualificação ${c.qualificacao_min} ou mais`)
  if (c.qualificacao_max != null) cond.push(`qualificação ${c.qualificacao_max} ou menos`)
  if (c.sem_tarefa) cond.push('sem tarefa pendente')
  if (c.sem_contato_registrado) cond.push('nunca teve contato registrado')
  if (c.maquina_contem) cond.push(`máquina contém "${c.maquina_contem}"`)
  if (cond.length) linhas.push({ rotulo: 'Se', texto: cond.join(' · ') })

  const dest = { gestores: 'gestores e administradores', responsavel: 'vendedor responsável', gestores_e_responsavel: 'gestores e vendedor responsável', todos: 'toda a equipe' }
  const acoes = r.acoes.map((a) => {
    switch (a.tipo) {
      case 'transferir_rodizio': return `Distribuir para outro vendedor em rodízio (${a.vendedores?.length ? a.vendedores.map(nomeUsu).join(', ') : 'todos os vendedores ativos'})`
      case 'transferir_para': return `Transferir para ${nomeUsu(a.vendedor_id)}`
      case 'criar_tarefa': return `Criar tarefa "${a.descricao || 'Tarefa'}" (${TIPOS_ATIVIDADE[a.tipo_atividade ?? 'tarefa'] ?? 'Tarefa'}) para ${a.em_horas ? `daqui a ${tempo(a.em_horas)}` : 'agora'}`
      case 'anotar': return `Registrar anotação: "${a.texto ?? ''}"`
      case 'notificar': return `Avisar ${dest[a.destinatarios ?? 'gestores']}${a.mensagem ? `: "${a.mensagem.replace(/\{lead\}/g, '[nome do lead]')}"` : ''}`
      case 'qualificar': return `Mudar a qualificação para ${a.valor} (${QUALIFICACOES.find((q) => q.valor === a.valor)?.rotulo ?? ''})`
      case 'pausar': return 'Pausar a negociação'
      case 'copiar_para_funil': {
        const f = destinos.find((d) => d.id === a.funil_id)
        const chave = a.etapa != null ? String(a.etapa) : a.etapa_id
        const et = f?.colunas.find((c) => c.chave === chave)?.nome ?? 'etapa desconhecida'
        return `Criar uma cópia no funil ${f?.nome ?? 'desconhecido'}, etapa ${et}, para ${a.vendedor_id ? nomeUsu(a.vendedor_id) : 'o mesmo responsável'}${a.copiar_historico === false ? ' (sem o histórico)' : ', com dados, máquinas, valores e histórico'}. A original não muda e cada negociação é copiada uma vez só`
      }
      default: return a.tipo
    }
  })
  linhas.push({ rotulo: 'Então', texto: acoes.join(' · ') })
  return linhas
}

export async function listarAutomacoes() {
  const { data, error } = await supabase.from('automacoes').select('*').order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as Automacao[]
}

export async function interpretarComando(comando: string, contexto: unknown): Promise<Interpretacao> {
  const { data, error } = await supabase.functions.invoke('interpretar-automacao', { body: { comando, contexto } })
  if (error) {
    let msg = 'Não foi possível falar com a IA. Confira se a função "interpretar-automacao" foi publicada no Supabase (passo 3 do ATUALIZACAO.md).'
    try {
      const corpo = await (error as { context?: Response }).context?.json()
      if (corpo?.erro) msg = corpo.erro
    } catch { /* resposta sem corpo */ }
    throw new Error(msg)
  }
  if (data?.erro) throw new Error(data.erro)
  return data as Interpretacao
}
