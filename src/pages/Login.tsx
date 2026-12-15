import { useState, type FormEvent } from 'react'
import { supabase, mensagemErro } from '../lib/supabase'

export default function Login() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [info, setInfo] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function entrar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    setInfo('')
    setEnviando(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha })
    setEnviando(false)
    if (error) setErro(mensagemErro(error))
  }

  async function esqueci() {
    setErro('')
    if (!email.trim()) return setErro('Digite seu e-mail para receber o link de nova senha.')
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin })
    if (error) setErro(mensagemErro(error))
    else setInfo('Enviamos um link para redefinir a senha no seu e-mail.')
  }

  return (
    <div className="login">
      <form className="card" onSubmit={entrar}>
        <div className="logo">
          <div className="logo-marca">R</div>
          <div>
            <b>Rhino CRM</b>
            <small>Rhino Máquinas · Funil Padrão</small>
          </div>
        </div>
        <div className="grid">
          <label className="campo">
            <span>E-mail</span>
            <input className="inp" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className="campo">
            <span>Senha</span>
            <input className="inp" type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} required />
          </label>
          {erro && <div className="erro-box">{erro}</div>}
          {info && <div className="ok-box">{info}</div>}
          <button className="btn pri" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
          <button type="button" className="btn link" onClick={esqueci}>Esqueci minha senha</button>
        </div>
      </form>
    </div>
  )
}
