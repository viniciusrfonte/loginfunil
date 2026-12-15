import { useState } from 'react'
import Modal from './Modal'
import { supabase, mensagemErro } from '../lib/supabase'
import { TIPOS_ATIVIDADE } from '../lib/funil'
import { fmtDataHora, paraInputDataHora } from '../lib/format'
import type { Atividade } from '../lib/types'

/** Conclui um follow-up registrando o resultado e, se quiser, agenda o próximo. */
export default function ConcluirTarefa({ tarefa, aoFechar, aoSalvar }: { tarefa: Atividade; aoFechar: () => void; aoSalvar: () => void }) {
  const amanha = new Date(Date.now() + 86400000)
  amanha.setHours(9, 0, 0, 0)
  const [resultado, setResultado] = useState('')
  const [proximo, setProximo] = useState(true)
  const [quando, setQuando] = useState(paraInputDataHora(amanha))
  const [desc, setDesc] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function salvar() {
    setErro('')
    setSalvando(true)
    const descricao = [tarefa.descricao, resultado.trim() && `Resultado: ${resultado.trim()}`].filter(Boolean).join('\n')
    const { error } = await supabase.from('atividades').update({ concluida_em: new Date().toISOString(), descricao }).eq('id', tarefa.id)
    if (!error && proximo) {
      const r = await supabase.from('atividades').insert({ lead_id: tarefa.lead_id, tipo: 'ligacao', descricao: desc.trim() || 'Próximo contato', agendada_para: new Date(quando).toISOString() })
      if (r.error) {
        setSalvando(false)
        return setErro(mensagemErro(r.error))
      }
    }
    setSalvando(false)
    if (error) return setErro(mensagemErro(error))
    aoSalvar()
  }

  return (
    <Modal
      titulo="Concluir atividade"
      aoFechar={aoFechar}
      rodape={
        <>
          <button className="btn" onClick={aoFechar}>Cancelar</button>
          <button className="btn pri" onClick={salvar} disabled={salvando}>{salvando ? 'Salvando…' : 'Concluir'}</button>
        </>
      }
    >
      <div className="grid">
        <div className="sub">{TIPOS_ATIVIDADE[tarefa.tipo]} · agendada para {fmtDataHora(tarefa.agendada_para)}<br /><b>{tarefa.descricao}</b></div>
        <label className="campo"><span>Resultado</span><textarea className="inp" value={resultado} onChange={(e) => setResultado(e.target.value)} placeholder="Ex.: cliente pediu proposta com trocador automático" /></label>
        <label className="check"><input type="checkbox" checked={proximo} onChange={(e) => setProximo(e.target.checked)} /><span>Agendar próximo contato</span></label>
        {proximo && (
          <div className="form-grid">
            <input className="inp" type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} />
            <input className="inp" placeholder="Descrição" value={desc} onChange={(e) => setDesc(e.target.value)} />
          </div>
        )}
        {erro && <div className="erro-box">{erro}</div>}
      </div>
    </Modal>
  )
}
