import { useState, type FormEvent } from 'react'
import Modal from './Modal'
import { supabase, mensagemErro } from '../lib/supabase'
import { TIPOS_ATIVIDADE } from '../lib/funil'
import { paraInputDataHora } from '../lib/format'

/**
 * modo "registrar": contato/anotação que JÁ aconteceu (com opção de já agendar o próximo).
 * modo "agendar": tarefa ou follow-up futuro.
 */
export default function AtividadeForm({
  leadId,
  modo,
  tipoInicial,
  aoFechar,
  aoSalvar,
}: {
  leadId: string
  modo: 'registrar' | 'agendar'
  tipoInicial?: string
  aoFechar: () => void
  aoSalvar: () => void
}) {
  const amanha = new Date(Date.now() + 86400000)
  amanha.setHours(9, 0, 0, 0)
  const [tipo, setTipo] = useState(tipoInicial ?? (modo === 'registrar' ? 'ligacao' : 'ligacao'))
  const [descricao, setDescricao] = useState('')
  const [quando, setQuando] = useState(modo === 'registrar' ? paraInputDataHora(new Date()) : paraInputDataHora(amanha))
  const [agendarProx, setAgendarProx] = useState(modo === 'registrar')
  const [proxTipo, setProxTipo] = useState('ligacao')
  const [proxQuando, setProxQuando] = useState(paraInputDataHora(amanha))
  const [proxDesc, setProxDesc] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  const tipos = Object.entries(TIPOS_ATIVIDADE).filter(([k]) => (modo === 'registrar' ? k !== 'tarefa' : k !== 'nota'))

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    if (modo === 'registrar' && !descricao.trim()) return setErro('Descreva o que aconteceu.')
    setSalvando(true)
    const linhas: Record<string, unknown>[] = []
    if (modo === 'registrar') {
      linhas.push({ lead_id: leadId, tipo, descricao: descricao.trim(), concluida_em: new Date(quando).toISOString() })
      if (agendarProx && tipo !== 'nota') {
        linhas.push({ lead_id: leadId, tipo: proxTipo, descricao: proxDesc.trim() || 'Próximo contato', agendada_para: new Date(proxQuando).toISOString() })
      }
    } else {
      linhas.push({ lead_id: leadId, tipo, descricao: descricao.trim() || TIPOS_ATIVIDADE[tipo], agendada_para: new Date(quando).toISOString() })
    }
    const { error } = await supabase.from('atividades').insert(linhas)
    setSalvando(false)
    if (error) return setErro(mensagemErro(error))
    aoSalvar()
  }

  return (
    <Modal
      titulo={modo === 'registrar' ? 'Registrar contato / anotação' : 'Agendar follow-up ou tarefa'}
      aoFechar={aoFechar}
      rodape={
        <>
          <button className="btn" type="button" onClick={aoFechar}>Cancelar</button>
          <button className="btn pri" form="form-ativ" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </>
      }
    >
      <form id="form-ativ" onSubmit={salvar} className="grid">
        <div className="form-grid">
          <label className="campo">
            <span>Tipo</span>
            <select className="inp" value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {tipos.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="campo">
            <span>{modo === 'registrar' ? 'Quando aconteceu' : 'Data e horário'}</span>
            <input className="inp" type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} required />
          </label>
        </div>
        <label className={`campo ${modo === 'registrar' ? 'obrig' : ''}`}>
          <span>{modo === 'registrar' ? 'O que aconteceu' : 'Descrição'}</span>
          <textarea className="inp" value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder={modo === 'registrar' ? 'Ex.: liguei, não atendeu / cliente pediu vídeo da máquina…' : 'Ex.: retornar sobre a proposta'} />
        </label>
        {modo === 'registrar' && tipo !== 'nota' && (
          <div className="card card-pad" style={{ background: '#fafcfb' }}>
            <label className="check">
              <input type="checkbox" checked={agendarProx} onChange={(e) => setAgendarProx(e.target.checked)} />
              <span>Agendar o próximo contato (todo negócio aberto deve ter uma próxima tarefa com data)</span>
            </label>
            {agendarProx && (
              <div className="form-grid" style={{ marginTop: 10 }}>
                <label className="campo">
                  <span>Tipo</span>
                  <select className="inp" value={proxTipo} onChange={(e) => setProxTipo(e.target.value)}>
                    {Object.entries(TIPOS_ATIVIDADE).filter(([k]) => k !== 'nota').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </label>
                <label className="campo">
                  <span>Data e horário</span>
                  <input className="inp" type="datetime-local" value={proxQuando} onChange={(e) => setProxQuando(e.target.value)} required />
                </label>
                <label className="campo larga">
                  <span>Descrição</span>
                  <input className="inp" value={proxDesc} onChange={(e) => setProxDesc(e.target.value)} placeholder="Próximo contato" />
                </label>
              </div>
            )}
          </div>
        )}
        {erro && <div className="erro-box">{erro}</div>}
      </form>
    </Modal>
  )
}
