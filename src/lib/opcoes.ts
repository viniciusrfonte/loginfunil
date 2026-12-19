import { supabase } from './supabase'
import { aplicarOpcoes, type Opcao } from './funil'

/** Carrega máquinas, fontes, motivos de perda e segmentos do banco para o CRM inteiro. */
export async function carregarOpcoes(): Promise<Opcao[]> {
  const { data, error } = await supabase.from('opcoes').select('id, tipo, nome, descricao, ordem').order('ordem').order('nome')
  if (error) throw new Error(error.message)
  const lista = (data ?? []) as Opcao[]
  aplicarOpcoes(lista)
  return lista
}
