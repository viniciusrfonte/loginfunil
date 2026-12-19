import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { carregarOpcoes } from './opcoes'
import type { Profile } from './types'

interface AuthCtx {
  session: Session | null
  perfil: Profile | null
  usuarios: Profile[]
  carregando: boolean
  ehGestao: boolean
  ehAdmin: boolean
  recuperacao: boolean
  fimRecuperacao: () => void
  recarregarUsuarios: () => Promise<void>
  sair: () => Promise<void>
}

const Ctx = createContext<AuthCtx>(null!)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [perfil, setPerfil] = useState<Profile | null>(null)
  const [usuarios, setUsuarios] = useState<Profile[]>([])
  const [carregando, setCarregando] = useState(true)
  const [recuperacao, setRecuperacao] = useState(false)

  async function carregar(s: Session | null) {
    setSession(s)
    if (!s) {
      setPerfil(null)
      setUsuarios([])
      setCarregando(false)
      return
    }
    const [{ data }] = await Promise.all([supabase.from('profiles').select('*').order('nome'), carregarOpcoes().catch(() => null)])
    const lista = (data ?? []) as Profile[]
    setUsuarios(lista)
    setPerfil(lista.find((p) => p.id === s.user.id) ?? null)
    setCarregando(false)
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => carregar(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((evento, s) => {
      if (evento === 'PASSWORD_RECOVERY') setRecuperacao(true)
      if (evento === 'SIGNED_IN' || evento === 'PASSWORD_RECOVERY' || evento === 'SIGNED_OUT' || evento === 'USER_UPDATED') carregar(s)
      else setSession(s)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  const value: AuthCtx = {
    session,
    perfil,
    usuarios,
    carregando,
    ehGestao: !!perfil && perfil.ativo && (perfil.papel === 'admin' || perfil.papel === 'gestor'),
    ehAdmin: !!perfil && perfil.ativo && perfil.papel === 'admin',
    recuperacao,
    fimRecuperacao: () => setRecuperacao(false),
    recarregarUsuarios: () => carregar(session),
    sair: async () => {
      await supabase.auth.signOut()
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useAuth = () => useContext(Ctx)

export function useNomeUsuario() {
  const { usuarios } = useAuth()
  return (id: string | null | undefined) => usuarios.find((u) => u.id === id)?.nome ?? '—'
}
