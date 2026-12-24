import { supabase } from './supabase'

export interface EstadoRD {
  fase: 'parado' | 'funis' | 'negociacoes' | 'anotacoes' | 'tarefas' | 'concluido'
  pagina: number
  janela: string | null
  inicio_importacao: string | null
  fim_importacao: string | null
  ultima_sincronizacao: string | null
  negociacoes: number
  anotacoes: number
  tarefas: number
  ultimo_erro: string | null
  ultimo_erro_em: string | null
  webhooks: boolean
  ativo: boolean
}
export interface EtapaRD { rd_stage_id: string; rd_pipeline_id: string; rd_funil_nome: string | null; rd_etapa_nome: string | null; rd_ordem: number; funil_id: string | null; etapa: number | null; etapa_id: string | null }
export interface UsuarioRD { rd_user_id: string; nome: string | null; email: string | null; ativo: boolean | null; profile_id: string | null }
export interface LogRD { id: number; nivel: string; mensagem: string; created_at: string }

export const FASES: Record<EstadoRD['fase'], string> = {
  parado: 'Desligada',
  funis: 'Importando funis e usuários',
  negociacoes: 'Importando negociações',
  anotacoes: 'Importando anotações e interações',
  tarefas: 'Importando tarefas',
  concluido: 'Ativa',
}

export async function carregarIntegracao() {
  const [e, et, u, l] = await Promise.all([
    supabase.from('rd_sync_estado').select('*').eq('id', 1).maybeSingle(),
    supabase.from('rd_etapas').select('*').order('rd_pipeline_id').order('rd_ordem'),
    supabase.from('rd_usuarios').select('*').order('nome'),
    supabase.from('rd_log').select('*').order('id', { ascending: false }).limit(15),
  ])
  const erro = e.error ?? et.error ?? u.error ?? l.error
  if (erro) {
    if (/rd_sync_estado|does not exist|schema cache/i.test(erro.message)) throw new Error('O banco ainda não tem a integração. Rode o schema.sql da versão 6 no Supabase (passo 1 do ATUALIZACAO.md).')
    throw new Error(erro.message)
  }
  return { estado: e.data as EstadoRD | null, etapas: (et.data ?? []) as EtapaRD[], usuarios: (u.data ?? []) as UsuarioRD[], log: (l.data ?? []) as LogRD[] }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function acaoRD(acao: 'testar' | 'ativar' | 'continuar' | 'pausar' | 'reimportar', extra: Record<string, unknown> = {}): Promise<any> {
  const { data, error } = await supabase.functions.invoke('sincronizar-rd', { body: { acao, ...extra } })
  if (error) {
    let msg = 'Não foi possível falar com a função "sincronizar-rd". Confira se ela foi publicada no Supabase com "Verify JWT" desligado (passo 3 do ATUALIZACAO.md).'
    try {
      const corpo = await (error as { context?: Response }).context?.json()
      if (corpo?.erro) msg = corpo.erro
    } catch { /* resposta sem corpo */ }
    throw new Error(msg)
  }
  if (data?.erro) throw new Error(data.erro)
  return data
}
