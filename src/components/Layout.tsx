import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { BarChart3, Bell, BookOpen, Bot, CalendarClock, Columns3, GraduationCap, LayoutDashboard, Menu, Settings } from 'lucide-react'
import { LINK_TREINAMENTO } from '../lib/material'
import { useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'
import NovaSenha from './NovaSenha'

const NOMES_PAPEL = { admin: 'Administrador', gestor: 'Gestor comercial', vendedor: 'Vendedor' }

export default function Layout() {
  const { perfil, ehGestao, ehAdmin, sair } = useAuth()
  const [aberta, setAberta] = useState(false)
  const [vencidas, setVencidas] = useState(0)
  const [trocarSenha, setTrocarSenha] = useState(false)
  const [naoLidas, setNaoLidas] = useState(0)
  const loc = useLocation()

  useEffect(() => setAberta(false), [loc.pathname])

  useEffect(() => {
    let ativo = true
    const contar = async () => {
      const { count } = await supabase
        .from('atividades')
        .select('id', { count: 'exact', head: true })
        .is('concluida_em', null)
        .lt('agendada_para', new Date().toISOString())
      if (ativo) setVencidas(count ?? 0)
      const n = await supabase.from('notificacoes').select('id', { count: 'exact', head: true }).eq('lida', false)
      if (ativo) setNaoLidas(n.count ?? 0)
    }
    window.addEventListener('notificacoes-lidas', contar)
    contar()
    const t = setInterval(contar, 60000)
    return () => {
      ativo = false
      clearInterval(t)
      window.removeEventListener('notificacoes-lidas', contar)
    }
  }, [loc.pathname])

  return (
    <div className="app">
      <aside className={`sidebar ${aberta ? 'aberta' : ''}`}>
        <div className="logo">
          <div className="logo-marca">R</div>
          <div>
            <b>Rhino CRM</b>
            <small>Funil Padrão</small>
          </div>
        </div>
        <a className="btn-treinamento" href={LINK_TREINAMENTO} target="_blank" rel="noopener"><GraduationCap size={18} /> Treinamento</a>
        <nav className="menu">
          <NavLink to="/" end><LayoutDashboard size={18} /> Dashboard</NavLink>
          <NavLink to="/funil"><Columns3 size={18} /> Negociações</NavLink>
          <NavLink to="/agenda">
            <CalendarClock size={18} /> Follow-ups {vencidas > 0 && <span className="cont" title="Follow-ups vencidos">{vencidas}</span>}
          </NavLink>
          <NavLink to="/notificacoes"><Bell size={18} /> Notificações {naoLidas > 0 && <span className="cont">{naoLidas}</span>}</NavLink>
          {ehGestao && <NavLink to="/automacoes"><Bot size={18} /> Automações</NavLink>}
          <NavLink to="/material"><BookOpen size={18} /> Material de apoio</NavLink>
          {ehGestao && <NavLink to="/relatorios"><BarChart3 size={18} /> Relatórios</NavLink>}
          {ehAdmin && <NavLink to="/configuracoes"><Settings size={18} /> Configurações</NavLink>}
        </nav>
        <div className="usuario-box">
          <b>{perfil?.nome}</b>
          {perfil && NOMES_PAPEL[perfil.papel]}
          <div>
            <button onClick={() => setTrocarSenha(true)}>Alterar senha</button>{' '}
            <button onClick={sair}>Sair</button>
          </div>
        </div>
      </aside>
      {aberta && <div className="fundo-modal" style={{ zIndex: 35, background: 'transparent' }} onClick={() => setAberta(false)} />}
      <div className="main">
        <div className="topo-mobile">
          <button onClick={() => setAberta(true)} aria-label="Abrir menu"><Menu size={22} /></button>
          <b>Rhino CRM</b>
          <a className="btn-treinamento" href={LINK_TREINAMENTO} target="_blank" rel="noopener"><GraduationCap size={16} /> Treinamento</a>
        </div>
        <main className="conteudo">
          <Outlet />
        </main>
      </div>
      {trocarSenha && <NovaSenha aoFechar={() => setTrocarSenha(false)} />}
    </div>
  )
}
