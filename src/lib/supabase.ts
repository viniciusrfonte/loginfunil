import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const configurado = Boolean(url && key)

export const supabase = createClient(url || 'https://exemplo.supabase.co', key || 'chave-ausente', {
  auth: { persistSession: true, autoRefreshToken: true },
})

/** Busca todas as linhas de uma consulta, em páginas de 1000 (limite do Supabase). */
export async function buscarTodos<T>(montar: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const tamanho = 1000
  const todos: T[] = []
  for (let pagina = 0; ; pagina++) {
    const { data, error } = await montar(pagina * tamanho, pagina * tamanho + tamanho - 1)
    if (error) throw new Error(error.message)
    todos.push(...(data ?? []))
    if (!data || data.length < tamanho) break
  }
  return todos
}

/** Converte mensagens do banco em texto amigável. */
export function mensagemErro(e: unknown) {
  const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e)
  if (msg.includes('row-level security')) return 'Você não tem permissão para esta operação.'
  if (msg.includes('Invalid login credentials')) return 'E-mail ou senha incorretos.'
  if (msg.includes('Email not confirmed')) return 'E-mail ainda não confirmado.'
  return msg
}
