export type Papel = 'admin' | 'gestor' | 'vendedor'

export interface Profile {
  id: string
  nome: string
  email: string | null
  papel: Papel
  ativo: boolean
  created_at: string
}

export interface Lead {
  id: string
  nome: string
  empresa: string | null
  cnpj: string | null
  telefone: string | null
  whatsapp: string | null
  email: string | null
  cidade: string | null
  estado: string | null
  setor: string | null
  origem: string | null
  produto_interesse: string | null
  maquina_interesse: string | null
  valor_estimado: number | null
  funil_id: string
  /** Etapa do Funil Padrão (1 a 8). Nulo em outros funis. */
  etapa: number | null
  /** Etapa de outros funis. Nulo no Funil Padrão. */
  etapa_id: string | null
  etapa_anterior: number | null
  etapa_anterior_id: string | null
  etapa_desde: string
  pausado: boolean
  qualificacao: number | null
  previsao_fechamento: string | null
  proxima_tarefa_em: string | null
  ultima_interacao: string | null
  status: 'aberto' | 'ganho' | 'perdido'
  vendedor_id: string
  criado_por: string | null
  necessidade_confirmada: boolean
  uso_maquina: string | null
  respostas: Record<string, string>
  sinais_quentes: string[]
  classificacao: 'alto' | 'desenvolvimento' | 'sem_perfil' | null
  cliente_pediu_proposta: boolean
  decidiu_compra: boolean
  dados_contrato_solicitados: boolean
  pedido_assinado: boolean
  pagamento_confirmado: boolean
  motivo_espera: string | null
  justificativa_perda: string | null
  anotacao_perda: string | null
  ultimo_contato: string | null
  fechado_em: string | null
  created_at: string
  updated_at: string
  /** Preenchido quando a negociação foi copiada do RD Station. */
  rd_id?: string | null
  /** Negociação de origem, quando esta foi criada por uma automação de cópia. */
  copia_de?: string | null
  rd_pendencias?: string[] | null
  rd_responsavel?: string | null
  rd_atualizado_em?: string | null
}

export interface Atividade {
  id: string
  lead_id: string
  tipo: string
  descricao: string | null
  agendada_para: string | null
  concluida_em: string | null
  usuario_id: string | null
  created_at: string
}

export interface Proposta {
  id: string
  lead_id: string
  produto: string
  configuracao: string | null
  valor: number
  enviada_em: string
  observacoes: string | null
  usuario_id: string | null
  created_at: string
}

export interface HistoricoEtapa {
  id: string
  lead_id: string
  de: number | null
  para: number | null
  de_etapa_id: string | null
  para_etapa_id: string | null
  observacao: string | null
  usuario_id: string | null
  created_at: string
}

export interface Alteracao {
  id: string
  lead_id: string
  alteracoes: Record<string, { de: unknown; para: unknown }>
  usuario_id: string | null
  created_at: string
}
