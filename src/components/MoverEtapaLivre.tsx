import { useState } from 'react'
import { PartyPopper } from 'lucide-react'
import Modal from './Modal'
import { supabase, mensagemErro } from '../lib/supabase'
import { JUSTIFICATIVAS, ORIENTACOES_VENDA } from '../lib/funil'
import type { Coluna } from '../lib/funis'
import type { Lead } from '../lib/types'

/** Mudança de etapa em funis criados pelo usuário (etapas livres). */
export default function MoverEtapaLivre({ lead, destino, aoFechar, aoMover }: { lead: Lead; destino: Coluna; aoFechar: () => void; aoMover: () => void }) {
  const [justificativa, setJustificativa] = useState('')
  const [anotacao, setAnotacao] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [vendido, setVendido] = useState(false)

  async function confirmar() {
    setErro('')
    setSalvando(true)
    const dados: Partial<Lead> = { etapa_id: destino.chave }
    if (destino.tipo === 'perdido') { dados.justificativa_perda = justificativa; dados.anotacao_perda = anotacao.trim() || null }
    const { error } = await supabase.from('leads').update(dados).eq('id', lead.id)
    setSalvando(false)
    if (error) return setErro(mensagemErro(error))
    if (destino.tipo === 'ganho') setVendido(true)
    else aoMover()
  }

  if (vendido) {
    return (
      <Modal titulo={<span style={{ color: 'var(--verde)' }}><PartyPopper size={20} style={{ verticalAlign: -3 }} /> Venda confirmada!</span>} aoFechar={aoMover} rodape={<button className="btn pri" onClick={aoMover}>Entendi</button>}>
        <div className="ok-box">
          <b>O que fazer agora:</b>
          <ol style={{ margin: '8px 0 0', paddingLeft: 20, lineHeight: 1.7 }}>{ORIENTACOES_VENDA.map((o) => <li key={o}>{o}</li>)}</ol>
        </div>
      </Modal>
    )
  }

  return (
    <Modal
      titulo={<>Mover para <span style={{ color: destino.cor }}>{destino.nome}</span></>}
      aoFechar={aoFechar}
      rodape={<><button className="btn" onClick={aoFechar}>Cancelar</button><button className="btn pri" disabled={salvando || (destino.tipo === 'perdido' && !justificativa)} onClick={confirmar}>{salvando ? 'Movendo…' : destino.tipo === 'ganho' ? 'Confirmar venda' : 'Confirmar'}</button></>}
    >
      <div className="grid">
        <p style={{ margin: 0 }}>Mover <b>{lead.nome}</b> para <b>{destino.nome}</b>?</p>
        {destino.tipo === 'perdido' && (
          <>
            <label className="campo obrig">
              <span>Justificativa da perda</span>
              <select className="inp" value={justificativa} onChange={(e) => setJustificativa(e.target.value)}>
                <option value="">Selecione…</option>
                {JUSTIFICATIVAS.map(([j]) => <option key={j}>{j}</option>)}
              </select>
            </label>
            <label className="campo"><span>Anotação curta explicando a perda</span><textarea className="inp" value={anotacao} onChange={(e) => setAnotacao(e.target.value)} /></label>
          </>
        )}
        {erro && <div className="erro-box">{erro}</div>}
      </div>
    </Modal>
  )
}
