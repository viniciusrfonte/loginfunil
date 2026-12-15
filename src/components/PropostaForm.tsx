import { useState, type FormEvent } from 'react'
import Modal from './Modal'
import { supabase, mensagemErro } from '../lib/supabase'
import type { Lead } from '../lib/types'

export default function PropostaForm({ lead, aoFechar, aoSalvar }: { lead: Lead; aoFechar: () => void; aoSalvar: () => void }) {
  const [produto, setProduto] = useState(lead.maquina_interesse ?? '')
  const [configuracao, setConfiguracao] = useState('')
  const [valor, setValor] = useState<string>(lead.valor_estimado ? String(lead.valor_estimado) : '')
  const [enviadaEm, setEnviadaEm] = useState(new Date().toISOString().slice(0, 10))
  const [obs, setObs] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    if (!produto.trim() || valor === '') return setErro('Informe produto e valor.')
    setSalvando(true)
    const v = Number(valor)
    const { error } = await supabase.from('propostas').insert({
      lead_id: lead.id, produto: produto.trim(), configuracao: configuracao.trim() || null, valor: v, enviada_em: enviadaEm, observacoes: obs.trim() || null,
    })
    if (error) {
      setSalvando(false)
      return setErro(mensagemErro(error))
    }
    // Mantém o valor da oportunidade igual ao da última proposta
    await supabase.from('leads').update({ valor_estimado: v, maquina_interesse: lead.maquina_interesse || produto.trim() }).eq('id', lead.id)
    setSalvando(false)
    aoSalvar()
  }

  return (
    <Modal
      titulo="Registrar proposta comercial"
      aoFechar={aoFechar}
      rodape={
        <>
          <button className="btn" type="button" onClick={aoFechar}>Cancelar</button>
          <button className="btn pri" form="form-prop" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar proposta'}</button>
        </>
      }
    >
      <form id="form-prop" onSubmit={salvar} className="grid">
        <div className="form-grid">
          <label className="campo obrig"><span>Produto (máquina)</span><input className="inp" value={produto} onChange={(e) => setProduto(e.target.value)} /></label>
          <label className="campo obrig"><span>Valor (R$)</span><input className="inp" type="number" min="0" step="100" value={valor} onChange={(e) => setValor(e.target.value)} /></label>
          <label className="campo"><span>Data de envio</span><input className="inp" type="date" value={enviadaEm} onChange={(e) => setEnviadaEm(e.target.value)} /></label>
        </div>
        <label className="campo"><span>Configuração</span><textarea className="inp" value={configuracao} onChange={(e) => setConfiguracao(e.target.value)} placeholder="Área de trabalho, spindle, trocador automático, ferramentas…" /></label>
        <label className="campo"><span>Observações (condições, forma de pagamento)</span><textarea className="inp" value={obs} onChange={(e) => setObs(e.target.value)} /></label>
        {erro && <div className="erro-box">{erro}</div>}
      </form>
    </Modal>
  )
}
