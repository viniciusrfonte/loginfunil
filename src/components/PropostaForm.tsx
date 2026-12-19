import { useState, type FormEvent } from 'react'
import Modal from './Modal'
import { supabase, mensagemErro } from '../lib/supabase'
import { fmtMoeda } from '../lib/format'
import type { MaquinaLead } from '../lib/funil'
import type { Lead } from '../lib/types'

/** Registra o envio da proposta com as máquinas e valores do cadastro do lead. */
export default function PropostaForm({ lead, maquinas, aoFechar, aoSalvar }: { lead: Lead; maquinas: MaquinaLead[]; aoFechar: () => void; aoSalvar: () => void }) {
  const total = maquinas.reduce((t, m) => t + Number(m.valor || 0), 0)
  const [enviadaEm, setEnviadaEm] = useState(new Date().toLocaleDateString('sv-SE'))
  const [obs, setObs] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    if (maquinas.length === 0) return setErro('Cadastre as máquinas e os valores antes de registrar a proposta.')
    setSalvando(true)
    const { error } = await supabase.from('propostas').insert({
      lead_id: lead.id,
      produto: maquinas.map((m) => m.maquina).join(' + '),
      configuracao: maquinas.map((m) => `${m.maquina}: ${fmtMoeda(m.valor)}`).join('\n'),
      valor: total,
      enviada_em: enviadaEm,
      observacoes: obs.trim() || null,
    })
    setSalvando(false)
    if (error) return setErro(mensagemErro(error))
    aoSalvar()
  }

  return (
    <Modal
      titulo="Registrar envio da proposta"
      aoFechar={aoFechar}
      rodape={
        <>
          <button className="btn" type="button" onClick={aoFechar}>Cancelar</button>
          <button className="btn pri" form="form-prop" disabled={salvando || maquinas.length === 0}>{salvando ? 'Salvando…' : 'Registrar proposta'}</button>
        </>
      }
    >
      <form id="form-prop" onSubmit={salvar} className="grid">
        <div>
          <h3 style={{ marginBottom: 6 }}>Máquinas da proposta (do cadastro)</h3>
          <table className="tabela">
            <tbody>
              {maquinas.map((m) => <tr key={m.id ?? m.maquina}><td>{m.maquina}</td><td className="num">{fmtMoeda(m.valor)}</td></tr>)}
              <tr><td><b>Total</b></td><td className="num"><b>{fmtMoeda(total)}</b></td></tr>
            </tbody>
          </table>
          <p className="sub">Para mudar máquinas ou valores, feche e use “Editar máquinas”.</p>
        </div>
        <label className="campo"><span>Data de envio</span><input className="inp" type="date" value={enviadaEm} onChange={(e) => setEnviadaEm(e.target.value)} /></label>
        <label className="campo"><span>Observações (condições, forma de pagamento, prazo de entrega)</span><textarea className="inp" value={obs} onChange={(e) => setObs(e.target.value)} /></label>
        {erro && <div className="erro-box">{erro}</div>}
      </form>
    </Modal>
  )
}
