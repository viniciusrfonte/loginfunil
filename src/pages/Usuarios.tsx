import { useState, type FormEvent } from 'react'
import { createClient } from '@supabase/supabase-js'
import { UserPlus } from 'lucide-react'
import Modal from '../components/Modal'
import { useAuth } from '../lib/auth'
import { supabase, mensagemErro } from '../lib/supabase'
import type { Papel, Profile } from '../lib/types'

const PAPEIS: Record<Papel, string> = { admin: 'Administrador', gestor: 'Gestor comercial', vendedor: 'Vendedor' }

export default function Usuarios({ embutido }: { embutido?: boolean }) {
  const { usuarios, perfil, recarregarUsuarios } = useAuth()
  const [editar, setEditar] = useState<Profile | null>(null)
  const [novo, setNovo] = useState(false)

  return (
    <>
      <div className="cabecalho">
        <div style={{ marginRight: 'auto' }}>
          {embutido ? <h2>Usuários</h2> : <h1>Usuários</h1>}
          <div className="sub">Administrador: acesso completo · Gestor: todos os leads, distribuição e relatórios · Vendedor: apenas os próprios leads</div>
        </div>
        <button className="btn pri" onClick={() => setNovo(true)}><UserPlus size={16} /> Novo usuário</button>
      </div>
      <div className="card">
        <div className="tabela-wrap">
          <table className="tabela">
            <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil de acesso</th><th>Situação</th><th></th></tr></thead>
            <tbody>
              {usuarios.map((u) => (
                <tr key={u.id}>
                  <td><b>{u.nome}</b></td>
                  <td>{u.email}</td>
                  <td>{PAPEIS[u.papel]}</td>
                  <td>{u.ativo ? <span className="tag verde">Ativo</span> : <span className="tag vermelho">Inativo</span>}</td>
                  <td className="num"><button className="btn peq" onClick={() => setEditar(u)}>Editar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="sub">Usuários inativos não conseguem entrar no CRM, mas os leads e o histórico deles são preservados. Para redistribuir os leads, use “Transferir oportunidade” na ficha do cliente.</p>
      {editar && <EditarUsuario u={editar} ehVoce={editar.id === perfil?.id} aoFechar={() => setEditar(null)} aoSalvar={async () => { setEditar(null); await recarregarUsuarios() }} />}
      {novo && <NovoUsuario aoFechar={() => setNovo(false)} aoSalvar={async () => { setNovo(false); await recarregarUsuarios() }} />}
    </>
  )
}

function EditarUsuario({ u, ehVoce, aoFechar, aoSalvar }: { u: Profile; ehVoce: boolean; aoFechar: () => void; aoSalvar: () => void }) {
  const [nome, setNome] = useState(u.nome)
  const [papel, setPapel] = useState<Papel>(u.papel)
  const [ativo, setAtivo] = useState(u.ativo)
  const [erro, setErro] = useState('')

  async function salvar() {
    const { error } = await supabase.from('profiles').update({ nome: nome.trim(), papel, ativo }).eq('id', u.id)
    if (error) setErro(mensagemErro(error))
    else aoSalvar()
  }

  return (
    <Modal titulo="Editar usuário" aoFechar={aoFechar} rodape={<><button className="btn" onClick={aoFechar}>Cancelar</button><button className="btn pri" onClick={salvar}>Salvar</button></>}>
      <div className="grid">
        <label className="campo"><span>Nome</span><input className="inp" value={nome} onChange={(e) => setNome(e.target.value)} /></label>
        <label className="campo">
          <span>Perfil de acesso</span>
          <select className="inp" value={papel} disabled={ehVoce} onChange={(e) => setPapel(e.target.value as Papel)}>
            {Object.entries(PAPEIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={ativo} disabled={ehVoce} onChange={(e) => setAtivo(e.target.checked)} /><span>Usuário ativo (pode entrar no CRM)</span></label>
        {ehVoce && <div className="aviso-box">Você não pode alterar o próprio perfil de acesso nem se desativar.</div>}
        {erro && <div className="erro-box">{erro}</div>}
      </div>
    </Modal>
  )
}

function NovoUsuario({ aoFechar, aoSalvar }: { aoFechar: () => void; aoSalvar: () => void }) {
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [papel, setPapel] = useState<Papel>('vendedor')
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    if (senha.length < 8) return setErro('A senha provisória precisa ter pelo menos 8 caracteres.')
    setSalvando(true)
    // Cliente separado: cria o usuário sem desconectar o administrador
    const temp = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, storageKey: 'rhino-cadastro-temp' },
    })
    const { data, error } = await temp.auth.signUp({ email: email.trim(), password: senha, options: { data: { nome: nome.trim() } } })
    if (error || !data.user) {
      setSalvando(false)
      return setErro(mensagemErro(error ?? new Error('Não foi possível criar o usuário.')))
    }
    if (data.user.identities && data.user.identities.length === 0) {
      setSalvando(false)
      return setErro('Já existe um usuário com este e-mail.')
    }
    const { error: e2 } = await supabase.from('profiles').update({ nome: nome.trim(), papel, ativo: true }).eq('id', data.user.id)
    setSalvando(false)
    if (e2) return setErro(mensagemErro(e2))
    if (!data.session) {
      setAviso('Usuário criado. Ele precisa confirmar o e-mail antes do primeiro acesso (ou desligue “Confirm email” no Supabase, como explica o guia).')
      return
    }
    aoSalvar()
  }

  if (aviso) {
    return (
      <Modal titulo="Novo usuário" aoFechar={aoSalvar} rodape={<button className="btn pri" onClick={aoSalvar}>Ok</button>}>
        <div className="ok-box">{aviso}</div>
      </Modal>
    )
  }

  return (
    <Modal
      titulo="Novo usuário"
      aoFechar={aoFechar}
      rodape={<><button className="btn" type="button" onClick={aoFechar}>Cancelar</button><button className="btn pri" form="form-usu" disabled={salvando}>{salvando ? 'Criando…' : 'Criar usuário'}</button></>}
    >
      <form id="form-usu" className="grid" onSubmit={salvar}>
        <label className="campo obrig"><span>Nome</span><input className="inp" value={nome} onChange={(e) => setNome(e.target.value)} required /></label>
        <label className="campo obrig"><span>E-mail</span><input className="inp" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label className="campo obrig"><span>Senha provisória</span><input className="inp" type="text" value={senha} onChange={(e) => setSenha(e.target.value)} required /></label>
        <label className="campo">
          <span>Perfil de acesso</span>
          <select className="inp" value={papel} onChange={(e) => setPapel(e.target.value as Papel)}>
            {Object.entries(PAPEIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <p className="sub" style={{ margin: 0 }}>Passe o e-mail e a senha provisória para a pessoa. Ela pode trocar a senha em “Alterar senha”, no menu.</p>
        {erro && <div className="erro-box">{erro}</div>}
      </form>
    </Modal>
  )
}
