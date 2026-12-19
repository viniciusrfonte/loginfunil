// =====================================================================
//  FILTROS DE NEGOCIAÇÕES (estilo RD Station)
//  A filtragem é feita no banco: funções negociacoes_listar e
//  negociacoes_resumo em supabase/schema.sql recebem este objeto.
// =====================================================================
import { supabase } from './supabase'
import { FUNIL_PADRAO_ID } from './funis'
import type { Lead } from './types'

export interface Periodo { de?: string; ate?: string; atalho?: string }

export type StatusFiltro = 'todos' | 'andamento' | 'vendido' | 'perdido' | 'pausado' | 'nao_pausado'
export type Ordem =
  | 'az' | 'za' | 'criadas_ultimo' | 'criadas_primeiro' | 'proxima_tarefa' | 'previsao'
  | 'contato_recente' | 'contato_antigo' | 'mais_qualificadas' | 'menos_qualificadas'
  | 'maior_valor' | 'menor_valor' | 'interacao_recente' | 'interacao_antiga'

export interface DealFilters {
  // Barra de cima
  funil_id: string
  responsavel: 'todas' | 'minhas'
  responsaveis: string[]
  status: StatusFiltro
  ordem: Ordem
  // Painel lateral (filtros avançados)
  sem_tarefa?: boolean
  esfriando?: boolean
  esfriando_dias?: number
  origem_marketing?: boolean
  origens_marketing?: string[]
  tarefas_atrasadas?: boolean
  campos_vazios?: string[]
  nome?: string
  qualificacao?: number
  valor_min?: number
  valor_max?: number
  criacao?: Periodo
  ultimo_contato?: Periodo
  proxima_tarefa?: Periodo
  fechamento?: Periodo
  previsao?: Periodo
  empresas?: string[]
  fontes?: string[]
  produtos?: string[]
  // Campos do lead (seção "Campos personalizados")
  whatsapp?: string
  email?: string
  cidade?: string
  maquinas_texto?: string
  estados?: string[]
  setores?: string[]
}

/** Origens consideradas "Marketing/Site" (equivale a "do RD Station Marketing"). */
export const ORIGENS_MARKETING = ['Site', 'Google', 'Meta Ads', 'Instagram']

export const FILTROS_PADRAO: DealFilters = {
  funil_id: FUNIL_PADRAO_ID,
  responsavel: 'todas',
  responsaveis: [],
  status: 'todos',
  ordem: 'criadas_ultimo',
}

export const STATUS_OPCOES: { valor: StatusFiltro; rotulo: string }[] = [
  { valor: 'todos', rotulo: 'Todos os status' },
  { valor: 'andamento', rotulo: 'Em andamento' },
  { valor: 'vendido', rotulo: 'Vendido' },
  { valor: 'perdido', rotulo: 'Perdido' },
  { valor: 'pausado', rotulo: 'Pausado' },
  { valor: 'nao_pausado', rotulo: 'Não pausado' },
]

export const ORDENACOES: { valor: Ordem; rotulo: string }[] = [
  { valor: 'az', rotulo: 'Alfabética A-Z' },
  { valor: 'za', rotulo: 'Alfabética Z-A' },
  { valor: 'criadas_ultimo', rotulo: 'Criadas por último' },
  { valor: 'criadas_primeiro', rotulo: 'Criadas primeiro' },
  { valor: 'proxima_tarefa', rotulo: 'Data da próxima tarefa' },
  { valor: 'previsao', rotulo: 'Previsão de fechamento' },
  { valor: 'contato_recente', rotulo: 'Contato mais recente' },
  { valor: 'contato_antigo', rotulo: 'Contato mais antigo' },
  { valor: 'mais_qualificadas', rotulo: 'Mais qualificadas' },
  { valor: 'menos_qualificadas', rotulo: 'Menos qualificadas' },
  { valor: 'maior_valor', rotulo: 'Maior valor total' },
  { valor: 'menor_valor', rotulo: 'Menor valor total' },
  { valor: 'interacao_recente', rotulo: 'Interação mais recente' },
  { valor: 'interacao_antiga', rotulo: 'Interação mais antiga' },
]

export const QUALIFICACOES: { valor: number; rotulo: string; cor: string }[] = [
  { valor: 5, rotulo: 'Proposta Fechada (Quente)', cor: '#b91c1c' },
  { valor: 4, rotulo: 'Finalizando negociação (Morno)', cor: '#c2410c' },
  { valor: 3, rotulo: 'Em análise (Esquentando)', cor: '#a16207' },
  { valor: 2, rotulo: 'Proposta Enviada (Frio)', cor: '#0e7490' },
  { valor: 1, rotulo: 'Lead Frio (Sem interesse)', cor: '#64748b' },
]
export const rotuloQualificacao = (v: number | null | undefined) => QUALIFICACOES.find((q) => q.valor === v)

export const CAMPOS_VAZIOS: { valor: string; rotulo: string }[] = [
  { valor: 'whatsapp', rotulo: 'WhatsApp' },
  { valor: 'email', rotulo: 'E-mail' },
  { valor: 'cidade', rotulo: 'Cidade' },
  { valor: 'estado', rotulo: 'Estado' },
  { valor: 'setor', rotulo: 'Setor de atuação' },
  { valor: 'origem', rotulo: 'Origem do lead' },
  { valor: 'maquinas', rotulo: 'Máquina(s)' },
  { valor: 'valor', rotulo: 'Valor' },
  { valor: 'qualificacao', rotulo: 'Qualificação' },
  { valor: 'previsao', rotulo: 'Previsão de fechamento' },
]

export const CAMPOS_DATA: { chave: 'criacao' | 'ultimo_contato' | 'proxima_tarefa' | 'fechamento' | 'previsao'; rotulo: string }[] = [
  { chave: 'criacao', rotulo: 'Data de criação' },
  { chave: 'ultimo_contato', rotulo: 'Data de último contato' },
  { chave: 'proxima_tarefa', rotulo: 'Data da próxima tarefa' },
  { chave: 'fechamento', rotulo: 'Data de fechamento' },
  { chave: 'previsao', rotulo: 'Data de previsão de fechamento' },
]

// ---------------------------------------------------------------------
//  Períodos (atalhos do seletor de datas)
// ---------------------------------------------------------------------
const iso = (d: Date) => d.toLocaleDateString('sv-SE')
const diasAtras = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d }

export const ATALHOS_PERIODO: { chave: string; rotulo: string; calcular: () => Periodo }[] = [
  { chave: 'hoje', rotulo: 'Hoje', calcular: () => ({ de: iso(new Date()), ate: iso(new Date()) }) },
  { chave: 'semana', rotulo: 'Esta semana', calcular: () => { const d = new Date(); const ini = new Date(d); ini.setDate(d.getDate() - ((d.getDay() + 6) % 7)); const fim = new Date(ini); fim.setDate(ini.getDate() + 6); return { de: iso(ini), ate: iso(fim) } } },
  { chave: 'mes', rotulo: 'Este mês', calcular: () => { const d = new Date(); return { de: iso(new Date(d.getFullYear(), d.getMonth(), 1)), ate: iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)) } } },
  { chave: '7d', rotulo: 'Últimos 7 dias', calcular: () => ({ de: iso(diasAtras(6)), ate: iso(new Date()) }) },
  { chave: '14d', rotulo: 'Últimos 14 dias', calcular: () => ({ de: iso(diasAtras(13)), ate: iso(new Date()) }) },
  { chave: '30d', rotulo: 'Últimos 30 dias', calcular: () => ({ de: iso(diasAtras(29)), ate: iso(new Date()) }) },
  { chave: '6m', rotulo: 'Últimos 6 meses', calcular: () => { const d = new Date(); d.setMonth(d.getMonth() - 6); return { de: iso(d), ate: iso(new Date()) } } },
]

/** Recalcula períodos relativos ("Últimos 14 dias") para a data de hoje. */
export function atualizarPeriodos(f: DealFilters): DealFilters {
  const out = { ...f }
  for (const { chave } of CAMPOS_DATA) {
    const p = out[chave]
    const at = p?.atalho && ATALHOS_PERIODO.find((a) => a.chave === p.atalho)
    if (at) out[chave] = { ...at.calcular(), atalho: at.chave }
  }
  return out
}

export const fmtDataCurta = (s?: string) => (s ? s.split('-').reverse().join('/') : '')
export const textoPeriodo = (p?: Periodo) => {
  if (!p || (!p.de && !p.ate)) return ''
  if (p.de === p.ate) return fmtDataCurta(p.de)
  return `${fmtDataCurta(p.de) || '…'} - ${fmtDataCurta(p.ate) || '…'}`
}

// ---------------------------------------------------------------------
//  Filtros predefinidos
// ---------------------------------------------------------------------
export const PREDEFINIDOS: { id: string; nome: string; filtros: () => Partial<DealFilters> }[] = [
  { id: 'pre:14d', nome: 'Negociações criadas nos últimos 14 dias', filtros: () => ({ criacao: { ...ATALHOS_PERIODO[4].calcular(), atalho: '14d' } }) },
  { id: 'pre:3m', nome: 'Negociações criadas nos últimos 3 meses', filtros: () => { const d = new Date(); d.setMonth(d.getMonth() - 3); return { criacao: { de: iso(d), ate: iso(new Date()) } } } },
  { id: 'pre:semcontato', nome: 'Negociações sem contato nos últimos 14 dias', filtros: () => ({ esfriando: true, esfriando_dias: 14, status: 'andamento' }) },
  { id: 'pre:atrasadas', nome: 'Negociações com tarefas atrasadas', filtros: () => ({ tarefas_atrasadas: true }) },
  { id: 'pre:vendidas', nome: 'Negociações vendidas', filtros: () => ({ status: 'vendido' }) },
  { id: 'pre:perdidas', nome: 'Negociações perdidas', filtros: () => ({ status: 'perdido' }) },
  { id: 'pre:abertas', nome: 'Negociações abertas', filtros: () => ({ status: 'andamento' }) },
]

// ---------------------------------------------------------------------
//  Filtros avançados ativos (contador "Filtros (N)" e chips)
// ---------------------------------------------------------------------
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const lista = (a?: string[]) => (a && a.length ? a.join(', ') : '')

export interface FiltroAtivo { chave: keyof DealFilters | 'valor'; rotulo: string; remover: (f: DealFilters) => DealFilters }

export function filtrosAtivos(f: DealFilters, nomeCampoVazio = (v: string) => CAMPOS_VAZIOS.find((c) => c.valor === v)?.rotulo ?? v): FiltroAtivo[] {
  const out: FiltroAtivo[] = []
  const tirar = (...ks: (keyof DealFilters)[]) => (x: DealFilters) => { const y = { ...x }; for (const k of ks) delete y[k]; return y }
  if (f.sem_tarefa) out.push({ chave: 'sem_tarefa', rotulo: 'Sem tarefa', remover: tirar('sem_tarefa') })
  if (f.esfriando) out.push({ chave: 'esfriando', rotulo: `Esfriando: sem interação há ${f.esfriando_dias ?? 7} dias`, remover: tirar('esfriando', 'esfriando_dias') })
  if (f.origem_marketing) out.push({ chave: 'origem_marketing', rotulo: 'Origem Marketing/Site', remover: tirar('origem_marketing', 'origens_marketing') })
  if (f.tarefas_atrasadas) out.push({ chave: 'tarefas_atrasadas', rotulo: 'Com tarefas atrasadas', remover: tirar('tarefas_atrasadas') })
  if (f.campos_vazios?.length) out.push({ chave: 'campos_vazios', rotulo: `Campos vazios: ${f.campos_vazios.map(nomeCampoVazio).join(', ')}`, remover: tirar('campos_vazios') })
  if (f.nome) out.push({ chave: 'nome', rotulo: `Nome: ${f.nome}`, remover: tirar('nome') })
  if (f.qualificacao) out.push({ chave: 'qualificacao', rotulo: `Qualificação: ${f.qualificacao} ${rotuloQualificacao(f.qualificacao)?.rotulo ?? ''}`, remover: tirar('qualificacao') })
  if (f.valor_min != null || f.valor_max != null) out.push({ chave: 'valor', rotulo: `Valor total: ${brl(f.valor_min ?? 0)} até ${f.valor_max != null ? brl(f.valor_max) : '∞'}`, remover: tirar('valor_min', 'valor_max') })
  for (const d of CAMPOS_DATA) if (textoPeriodo(f[d.chave])) out.push({ chave: d.chave, rotulo: `${d.rotulo}: ${textoPeriodo(f[d.chave])}`, remover: tirar(d.chave) })
  if (f.empresas?.length) out.push({ chave: 'empresas', rotulo: `Empresa: ${lista(f.empresas)}`, remover: tirar('empresas') })
  if (f.fontes?.length) out.push({ chave: 'fontes', rotulo: `Fonte: ${lista(f.fontes)}`, remover: tirar('fontes') })
  if (f.produtos?.length) out.push({ chave: 'produtos', rotulo: `Produto: ${lista(f.produtos)}`, remover: tirar('produtos') })
  if (f.whatsapp) out.push({ chave: 'whatsapp', rotulo: `WhatsApp: ${f.whatsapp}`, remover: tirar('whatsapp') })
  if (f.email) out.push({ chave: 'email', rotulo: `E-mail: ${f.email}`, remover: tirar('email') })
  if (f.cidade) out.push({ chave: 'cidade', rotulo: `Cidade: ${f.cidade}`, remover: tirar('cidade') })
  if (f.maquinas_texto) out.push({ chave: 'maquinas_texto', rotulo: `Máquina(s): ${f.maquinas_texto}`, remover: tirar('maquinas_texto') })
  if (f.estados?.length) out.push({ chave: 'estados', rotulo: `Estado: ${lista(f.estados)}`, remover: tirar('estados') })
  if (f.setores?.length) out.push({ chave: 'setores', rotulo: `Setor: ${lista(f.setores)}`, remover: tirar('setores') })
  return out
}

/** Volta tudo ao padrão, menos o funil escolhido. */
export const limparFiltros = (f: DealFilters): DealFilters => ({ ...FILTROS_PADRAO, funil_id: f.funil_id })

/** Só os filtros avançados (o que vai para um filtro salvo junto com status/responsável). */
export function semVazios(f: DealFilters): DealFilters {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(f)) {
    if (v === undefined || v === null || v === '' || v === false) continue
    if (Array.isArray(v) && v.length === 0 && k !== 'responsaveis') continue
    out[k] = v
  }
  return { ...FILTROS_PADRAO, ...out } as DealFilters
}

// ---------------------------------------------------------------------
//  URL e localStorage
// ---------------------------------------------------------------------
export function lerDaUrl(params: URLSearchParams): DealFilters | null {
  const t = params.get('f')
  if (!t) return null
  try { return atualizarPeriodos({ ...FILTROS_PADRAO, ...JSON.parse(t) }) } catch { return null }
}

export function paraUrl(f: DealFilters) {
  return JSON.stringify(semDefault(semVazios(f)))
}

function semDefault(f: DealFilters) {
  const out: Record<string, unknown> = { ...f }
  for (const [k, v] of Object.entries(FILTROS_PADRAO)) if (JSON.stringify(out[k]) === JSON.stringify(v)) delete out[k]
  return out
}

const chaveLocal = (userId: string) => `rhino-filtros-negociacoes-${userId}`
export function lerLocal(userId: string): DealFilters | null {
  try {
    const t = localStorage.getItem(chaveLocal(userId))
    return t ? atualizarPeriodos({ ...FILTROS_PADRAO, ...JSON.parse(t) }) : null
  } catch { return null }
}
export function gravarLocal(userId: string, f: DealFilters) {
  try { localStorage.setItem(chaveLocal(userId), JSON.stringify(semVazios(f))) } catch { /* navegador sem armazenamento */ }
}

// ---------------------------------------------------------------------
//  Consultas (rodam no banco)
// ---------------------------------------------------------------------
function paraBanco(f: DealFilters) {
  const x = semVazios(f) as DealFilters & { origens_marketing?: string[] }
  if (x.origem_marketing) x.origens_marketing = ORIGENS_MARKETING
  return x
}

/** Lista negociações filtradas. coluna = etapa ("1".."8" ou id da etapa); nulo = todas. */
export async function getDeals(f: DealFilters, coluna: string | null, limite = 30, offset = 0): Promise<Lead[]> {
  const { data, error } = await supabase.rpc('negociacoes_listar', { f: paraBanco(f), p_coluna: coluna, p_limite: limite, p_offset: offset })
  if (error) throw new Error(error.message)
  return (data ?? []) as Lead[]
}

export interface ResumoColuna { coluna: string; quantidade: number; valor: number }
export async function getResumo(f: DealFilters): Promise<Map<string, ResumoColuna>> {
  const { data, error } = await supabase.rpc('negociacoes_resumo', { f: paraBanco(f) })
  if (error) throw new Error(error.message)
  return new Map(((data ?? []) as ResumoColuna[]).map((r) => [r.coluna, { coluna: r.coluna, quantidade: Number(r.quantidade), valor: Number(r.valor) }]))
}

export async function getOpcoes(campo: 'empresa' | 'origem' | 'produto' | 'estado' | 'setor', busca: string) {
  const { data, error } = await supabase.rpc('negociacoes_opcoes', { campo, busca })
  if (error) throw new Error(error.message)
  return ((data ?? []) as { valor: string; quantidade: number }[]).map((o) => o.valor)
}

// ---------------------------------------------------------------------
//  Filtros salvos
// ---------------------------------------------------------------------
export interface FiltroSalvo { id: string; user_id: string; nome: string; filtros: Partial<DealFilters>; compartilhado: boolean; created_at: string }

export async function listarSalvos(): Promise<FiltroSalvo[]> {
  const { data, error } = await supabase.from('saved_filters').select('*').order('nome')
  if (error) throw new Error(error.message)
  return (data ?? []) as FiltroSalvo[]
}
