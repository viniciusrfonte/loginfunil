import { useState, type FormEvent } from 'react'
import Modal from './Modal'
import { supabase, mensagemErro } from '../lib/supabase'

export default function NovaSenha({ aoFechar, titulo = 'Alterar senha' }: { aoFechar: () => void; titulo?: string }) {
  const [senha, setSenha] = useState('')
  const [conf, setConf] = useState('')
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState(false)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    if (senha.length < 8) return setErro('Use pelo menos 8 caracteres.')
    if (senha !== conf) return setErro('As senhas não conferem.')
    const { error } = await supabase.auth.updateUser({ password: senha })
    if (error) setErro(mensagemErro(error))
    else setOk(true)
  }

  return (
    <Modal titulo={titulo} aoFechar={aoFechar} rodape={ok ? <button className="btn pri" onClick={aoFechar}>Fechar</button> : <button className="btn pri" form="form-senha">Salvar nova senha</button>}>
      {ok ? <div className="ok-box">Senha alterada.</div> : (
        <form id="form-senha" className="grid" onSubmit={salvar}>
          <label className="campo"><span>Nova senha</span><input className="inp" type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} /></label>
          <label className="campo"><span>Confirme a nova senha</span><input className="inp" type="password" autoComplete="new-password" value={conf} onChange={(e) => setConf(e.target.value)} /></label>
          {erro && <div className="erro-box">{erro}</div>}
        </form>
      )}
    </Modal>
  )
}
