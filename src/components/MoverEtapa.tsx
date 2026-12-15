import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, XCircle } from 'lucide-react'
import Modal from './Modal'
import { supabase, mensagemErro } from '../lib/supabase'
import { contextoDoLead } from '../lib/data'
import { etapa, exigeCriterios, JUSTIFICATIVAS, movimentoPermitido, requisitosEtapa, SINAIS_FUTURO, type ContextoLead } from '../lib/funil'
import { paraInputDataHora } from '../lib/format'
import type { Lead } from '../lib/types'

/**
 * Janela de mudança de etapa: mostra o que falta pelo Funil Padrão e permite
 * preencher na hora. Só move quando todos os critérios estão cumpridos.
 */
export default function MoverEtapa({ lead, destino, aoFechar, aoMover }: { lead: Lead; destino: number; aoFechar: () => void; aoMover: () => void }) {
  const [ctx, setCtx] = useState<ContextoLead | null>(null)
  const [campos, setCampos] = useState<Partial<Lead>>({})
  const [anotacaoPerda, setAnotacaoPerda] = useState('')
  // ações embutidas
  const [contato, setContato] = useState({ tipo: 'ligacao', descricao: '' })
  const [proposta, setProposta] = useState({ produto: lead.maquina_interesse ?? '', valor: lead.valor_estimado ? String(lead.valor_estimado) : '' })
  const em30 = new Date(Date.now() + 30 * 86400000)
  em30.setHours(9, 0, 0, 0)
  const [retorno, setRetorno] = useState({ quando: paraInputDataHora(em30), descricao: 'Retomar contato (Interesse futuro)' })
  const amanha = new Date(Date.now() + 86400000)
  amanha.setHours(9, 0, 0, 0)
  const [prox, setProx] = useState({ ativo: destino >= 2 && destino <= 5, quando: paraInputDataHora(amanha), descricao: '' })
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  const permitido = movimentoPermitido(lead, destino)
  const validar = exigeCriterios(lead.etapa, destino)

  useEffect(() => {
    contextoDoLead(lead.id).then(setCtx)
  }, [lead.id])

  const leadVirtual = useMemo(() => ({ ...lead, ...campos }) as Lead, [lead, campos])

  // Requisitos considerando o que foi preenchido nesta janela
  const reqs = useMemo(() => {
    if (!ctx || !validar) return []
    const c: ContextoLead = {
      contatosRealizados: ctx.contatosRealizados + (contato.descricao.trim() ? 1 : 0),
      propostas: ctx.propostas + (proposta.produto.trim() && proposta.valor !== '' ? 1 : 0),
      tarefaFuturaPendente: ctx.tarefaFuturaPendente || !!retorno.quando,
    }
    // A ação de contato/proposta só conta se o requisito ainda não estava cumprido
    const base = requisitosEtapa(leadVirtual, destino, ctx)
    return requisitosEtapa(leadVirtual, destino, c).map((r) => ({ ...r, jaOk: base.find((b) => b.chave === r.chave)?.ok }))
  }, [ctx, validar, leadVirtual, destino, contato, proposta, retorno])

  const faltando = reqs.filter((r) => !r.ok)
  const e = etapa(destino)

  async function confirmar() {
    setErro('')
    setSalvando(true)
    try {
      const extra: Partial<Lead> = {}
      const pend = reqs.filter((r) => !r.jaOk)
      if (pend.some((r) => r.acao === 'registrar_contato') && contato.descricao.trim()) {
        const { error } = await supabase.from('atividades').insert({ lead_id: lead.id, tipo: contato.tipo, descricao: contato.descricao.trim(), concluida_em: new Date().toISOString() })
        if (error) throw error
      }
      if (pend.some((r) => r.acao === 'registrar_proposta') && proposta.produto.trim() && proposta.valor !== '') {
        const { error } = await supabase.from('propostas').insert({ lead_id: lead.id, produto: proposta.produto.trim(), valor: Number(proposta.valor) })
        if (error) throw error
        extra.valor_estimado = Number(proposta.valor)
      }
      if (pend.some((r) => r.acao === 'agendar_retorno')) {
        const { error } = await supabase.from('atividades').insert({ lead_id: lead.id, tipo: 'tarefa', descricao: retorno.descricao, agendada_para: new Date(retorno.quando).toISOString() })
        if (error) throw error
      }
      const dados: Partial<Lead> = { ...campos, ...extra, etapa: destino }
      if (destino === 8) dados.anotacao_perda = anotacaoPerda.trim() || null
      const { error } = await supabase.from('leads').update(dados).eq('id', lead.id)
      if (error) throw error
      if (prox.ativo && destino >= 2 && destino <= 5) {
        await supabase.from('atividades').insert({ lead_id: lead.id, tipo: 'ligacao', descricao: prox.descricao.trim() || `Próximo contato (${e.nome})`, agendada_para: new Date(prox.quando).toISOString() })
      }
      aoMover()
    } catch (err) {
      setErro(mensagemErro(err))
      contextoDoLead(lead.id).then(setCtx)
    } finally {
      setSalvando(false)
    }
  }

  const setCampo = (k: keyof Lead, v: unknown) => setCampos((c) => ({ ...c, [k]: v }))

  return (
    <Modal
      titulo={<>Mover para <span style={{ color: e.cor }}>{e.nome}</span></>}
      aoFechar={aoFechar}
      rodape={
        <>
          <button className="btn" onClick={aoFechar}>Cancelar</button>
          <button className="btn pri" onClick={confirmar} disabled={!permitido || !ctx || faltando.length > 0 || salvando}>
            {salvando ? 'Movendo…' : 'Confirmar movimentação'}
          </button>
        </>
      }
    >
      {!permitido ? (
        <div className="erro-box">
          Pelo Funil Padrão, de <b>{etapa(lead.etapa).nome}</b> não é possível ir para <b>{e.nome}</b>. Não pule etapas: o negócio avança uma etapa por vez.
        </div>
      ) : !ctx ? (
        <div className="carregando">Conferindo critérios…</div>
      ) : (
        <div className="grid">
          <p className="sub" style={{ margin: 0 }}>{e.descricao}</p>
          {validar ? (
            <div>
              <h3 style={{ marginBottom: 6 }}>Critérios do Funil Padrão</h3>
              {reqs.map((r) => (
                <div key={r.chave}>
                  <div className={`req ${r.ok ? 'ok' : 'nao'}`}>
                    {r.ok ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                    <span>{r.texto}</span>
                  </div>
                  {!r.jaOk && r.campo && (
                    <div style={{ margin: '0 0 8px 26px' }}>
                      {r.campo.tipo === 'check' ? (
                        <label className="check">
                          <input type="checkbox" checked={!!leadVirtual[r.campo.nome]} onChange={(ev) => setCampo(r.campo!.nome, ev.target.checked)} />
                          <span>Confirmo</span>
                        </label>
                      ) : r.campo.tipo === 'select' ? (
                        <select className="inp" value={(leadVirtual[r.campo.nome] as string) ?? ''} onChange={(ev) => setCampo(r.campo!.nome, ev.target.value || null)}>
                          <option value="">Selecione…</option>
                          {r.campo.opcoes!.map((o) => <option key={o}>{o}</option>)}
                        </select>
                      ) : (
                        <input className="inp" type={r.campo.tipo === 'email' ? 'email' : r.campo.tipo === 'tel' ? 'tel' : 'text'} value={(leadVirtual[r.campo.nome] as string) ?? ''} onChange={(ev) => setCampo(r.campo!.nome, ev.target.value)} />
                      )}
                    </div>
                  )}
                  {!r.jaOk && r.acao === 'registrar_contato' && (
                    <div className="form-grid" style={{ margin: '0 0 8px 26px' }}>
                      <select className="inp" value={contato.tipo} onChange={(ev) => setContato({ ...contato, tipo: ev.target.value })}>
                        <option value="ligacao">Ligação</option>
                        <option value="whatsapp">WhatsApp</option>
                      </select>
                      <input className="inp" placeholder="O que aconteceu? (ex.: não atendeu)" value={contato.descricao} onChange={(ev) => setContato({ ...contato, descricao: ev.target.value })} />
                    </div>
                  )}
                  {!r.jaOk && r.acao === 'registrar_proposta' && (
                    <div className="form-grid" style={{ margin: '0 0 8px 26px' }}>
                      <input className="inp" placeholder="Produto" value={proposta.produto} onChange={(ev) => setProposta({ ...proposta, produto: ev.target.value })} />
                      <input className="inp" type="number" min="0" placeholder="Valor (R$)" value={proposta.valor} onChange={(ev) => setProposta({ ...proposta, valor: ev.target.value })} />
                    </div>
                  )}
                  {!r.jaOk && r.acao === 'agendar_retorno' && (
                    <div className="form-grid" style={{ margin: '0 0 8px 26px' }}>
                      <input className="inp" type="datetime-local" value={retorno.quando} onChange={(ev) => setRetorno({ ...retorno, quando: ev.target.value })} />
                      <input className="inp" value={retorno.descricao} onChange={(ev) => setRetorno({ ...retorno, descricao: ev.target.value })} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="aviso-box">
              {lead.etapa === 8 ? 'O negócio será reaberto na etapa em que estava.' : 'Voltando etapa: a mudança ficará registrada no histórico.'}
            </div>
          )}

          {destino === 8 && (
            <>
              {leadVirtual.justificativa_perda && (
                <div className="aviso-box">{JUSTIFICATIVAS.find((j) => j[0] === leadVirtual.justificativa_perda)?.[1]}</div>
              )}
              {leadVirtual.justificativa_perda === 'Sem retorno' && (
                <div className="aviso-box">Antes, envie a mensagem de encerramento: “vou encerrar seu atendimento, se quiser retomar é só me chamar”.</div>
              )}
              <label className="campo">
                <span>Anotação curta explicando a perda</span>
                <textarea className="inp" value={anotacaoPerda} onChange={(ev) => setAnotacaoPerda(ev.target.value)} />
              </label>
            </>
          )}
          {destino === 7 && <p className="sub" style={{ margin: 0 }}>Sinais de Interesse futuro: {SINAIS_FUTURO.join(' · ')}. Não use esta etapa para quem não responde.</p>}

          {destino >= 2 && destino <= 5 && (
            <div className="card card-pad" style={{ background: '#fafcfb' }}>
              <label className="check">
                <input type="checkbox" checked={prox.ativo} onChange={(ev) => setProx({ ...prox, ativo: ev.target.checked })} />
                <span>Agendar próxima atividade</span>
              </label>
              {prox.ativo && (
                <div className="form-grid" style={{ marginTop: 8 }}>
                  <input className="inp" type="datetime-local" value={prox.quando} onChange={(ev) => setProx({ ...prox, quando: ev.target.value })} />
                  <input className="inp" placeholder="Descrição (opcional)" value={prox.descricao} onChange={(ev) => setProx({ ...prox, descricao: ev.target.value })} />
                </div>
              )}
            </div>
          )}
          {faltando.length > 0 && <div className="erro-box">Falta cumprir: {faltando.map((f) => f.texto).join('; ')}.</div>}
          {erro && <div className="erro-box">{erro}</div>}
        </div>
      )}
    </Modal>
  )
}
