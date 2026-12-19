import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './lib/auth'
import { configurado } from './lib/supabase'
import Layout from './components/Layout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Negociacoes from './pages/Negociacoes'
import ConfigurarFunis from './pages/ConfigurarFunis'
import LeadFicha from './pages/LeadFicha'
import Agenda from './pages/Agenda'
import Relatorios from './pages/Relatorios'
import Usuarios from './pages/Usuarios'
import MaterialApoio from './pages/MaterialApoio'
import NovaSenha from './components/NovaSenha'

export default function App() {
  const { session, perfil, carregando, ehGestao, ehAdmin, sair, recuperacao, fimRecuperacao } = useAuth()

  if (!configurado) {
    return (
      <div className="login">
        <div className="card">
          <h2>Configuração pendente</h2>
          <p className="sub">
            As variáveis <b>VITE_SUPABASE_URL</b> e <b>VITE_SUPABASE_ANON_KEY</b> não foram cadastradas. Siga o passo 4 do guia de
            instalação.
          </p>
        </div>
      </div>
    )
  }
  if (carregando) return <div className="carregando">Carregando…</div>
  if (!session) return <Login />
  if (!perfil || !perfil.ativo) {
    return (
      <div className="login">
        <div className="card">
          <h2>Acesso bloqueado</h2>
          <p className="sub">Seu usuário está inativo ou sem perfil. Fale com o administrador do CRM.</p>
          <button className="btn" onClick={sair}>Sair</button>
        </div>
      </div>
    )
  }

  return (
    <>
    {recuperacao && <NovaSenha titulo="Defina sua nova senha" aoFechar={fimRecuperacao} />}
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/funil" element={<Negociacoes />} />
        <Route path="/leads" element={<Navigate to="/funil?visao=lista" replace />} />
        <Route path="/funis" element={ehAdmin ? <ConfigurarFunis /> : <Navigate to="/funil" />} />
        <Route path="/leads/:id" element={<LeadFicha />} />
        <Route path="/agenda" element={<Agenda />} />
        <Route path="/material" element={<MaterialApoio />} />
        <Route path="/relatorios" element={ehGestao ? <Relatorios /> : <Navigate to="/" />} />
        <Route path="/usuarios" element={ehAdmin ? <Usuarios /> : <Navigate to="/" />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Route>
    </Routes>
    </>
  )
}
