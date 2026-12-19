import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { ETAPAS } from './funil'
import type { Lead } from './types'

/** Id fixo do Funil Padrão (regras do Método Rhino). */
export const FUNIL_PADRAO_ID = '00000000-0000-0000-0000-000000000001'

export interface Funil { id: string; nome: string; padrao: boolean; ativo: boolean; ordem: number }
export interface FunilEtapa { id: string; funil_id: string; nome: string; ordem: number; cor: string; tipo: 'aberta' | 'ganho' | 'perdido' }

/** Coluna do Kanban: etapa do Funil Padrão (chave "1".."8") ou de outro funil (chave = id). */
export interface Coluna { chave: string; nome: string; cor: string; tipo: 'aberta' | 'ganho' | 'perdido'; padrao?: number; saida?: boolean; prazoTexto?: string; prazoHoras?: number | null }

export const COLUNAS_PADRAO: Coluna[] = ETAPAS.map((e) => ({
  chave: String(e.id), nome: e.nome, cor: e.cor, padrao: e.id, saida: e.saida,
  tipo: e.id === 6 ? 'ganho' : e.id === 8 ? 'perdido' : 'aberta', prazoTexto: e.prazoTexto, prazoHoras: e.prazoHoras,
}))

let cache: { funis: Funil[]; etapas: FunilEtapa[] } | null = null
const ouvintes = new Set<() => void>()

export async function recarregarFunis() {
  const [f, e] = await Promise.all([
    supabase.from('funis').select('*').order('ordem').order('nome'),
    supabase.from('funil_etapas').select('*').order('ordem'),
  ])
  cache = { funis: (f.data ?? []) as Funil[], etapas: (e.data ?? []) as FunilEtapa[] }
  ouvintes.forEach((o) => o())
  return cache
}

export function useFunis() {
  const [dados, setDados] = useState(cache)
  useEffect(() => {
    const o = () => setDados(cache)
    ouvintes.add(o)
    if (!cache) recarregarFunis()
    return () => { ouvintes.delete(o) }
  }, [])
  const funis = dados?.funis ?? [{ id: FUNIL_PADRAO_ID, nome: 'Funil Padrão', padrao: true, ativo: true, ordem: 0 }]
  const etapas = dados?.etapas ?? []

  const colunasDe = useCallback((funilId: string): Coluna[] => {
    if (funilId === FUNIL_PADRAO_ID) return COLUNAS_PADRAO
    return etapas.filter((e) => e.funil_id === funilId).sort((a, b) => a.ordem - b.ordem)
      .map((e) => ({ chave: e.id, nome: e.nome, cor: e.cor, tipo: e.tipo, saida: e.tipo === 'perdido' }))
  }, [etapas])

  /** Nome e cor da etapa atual de um lead (de qualquer funil). */
  const etapaDoLead = useCallback((l: Pick<Lead, 'etapa' | 'etapa_id'>): Coluna => {
    if (l.etapa) return COLUNAS_PADRAO[l.etapa - 1]
    const e = etapas.find((x) => x.id === l.etapa_id)
    return e ? { chave: e.id, nome: e.nome, cor: e.cor, tipo: e.tipo } : { chave: '', nome: '—', cor: '#94a3b8', tipo: 'aberta' }
  }, [etapas])

  const nomeFunil = useCallback((id: string) => funis.find((f) => f.id === id)?.nome ?? '—', [funis])

  return { carregado: !!dados, funis, etapas, colunasDe, etapaDoLead, nomeFunil, recarregar: recarregarFunis }
}
