import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, PartyPopper, XCircle } from 'lucide-react'
import Modal from './Modal'
import MaquinasEditor from './MaquinasEditor'
import { supabase, mensagemErro } from '../lib/supabase'
import { contextoDoLead, salvarMaquinas } from '../lib/data'
import {
  BOAS_PRATICAS_PRIMEIRO_CONTATO, etapa, exigeCriterios, JUSTIFICATIVAS, movimentoPermitido, ORIENTACOES_VENDA, requisitosEtapa, SINAIS_FUTURO,
  type ContextoLead, type MaquinaLead,
} from '../lib/funil'
import { paraInputDataHora } from '../lib/format'
import type { Lead } from '../lib/types'

/**
 * Janela de mudança de etapa: mostra o que falta pelo Funil Padrão e permite
 * preencher na hora. Só move quando todos os critérios estão cumpridos.
 */
export default function MoverEtapa({ lead, destino, aoFechar, aoMover }: { lead: Lead; destino: number; aoFechar: () => void; aoMover: () => void }) {
  const [ctx, setCtx] = useState<ContextoLead | null>(null)
  const [campos, setCampos] = useState<Partial<Lead>>({})
  const [maquinas, setMaquinas] = useState<MaquinaLead[]>([])
  const [anotacaoPerda, setAnotacaoPerda] = useState('')
  const em30 = new Date(Date.now() + 30 * 86400000)
  em30.setHours(9, 0, 0, 0)
  const [retorno, setRetorno] = useState({ quando: paraInputDataHora(em30), descricao: 'Retomar contato (Interesse futuro)' })
  const amanha = new Date(Date.now() + 86400000)
  amanha.setHours(9, 0, 0, 0)
  const ofereceAgendar = destino === 4 || destino === 5
  const [prox, setProx] = useState({ ativo: ofereceAgendar, quando: paraInputDataHora(amanha), descricao: '' })
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [vendaConcluida, setVendaConcluida] = useState(false)

  const permitido = movimentoPermitido(lead, destino)
  const validar = exigeCriterios(lead.etapa ?? 0, destino)
  const primeiroContato = lead.etapa === 1 && destino === 2

  useEffect(() => {
    contextoDoLead(lead.id).then((c) => {
      setCtx(c)
      setMaquinas(c.maquinas.length ? c.maquinas : [{ maquina: '', valor: null }])
    }).catch((e) => setErro(mensagemErro(e)))
  }, [lead.id])

  const leadVirtual = useMemo(() => ({ ...lead, ...campos }) as Lead, [lead, campos])

  const reqs = useMemo(() => {
    if (!ctx || !validar) return []
    const virtual: ContextoLead = {
      ...ctx,
      maquinas: maquinas.filter((m) => m.maquina.trim()),
      tarefaFuturaPendente: ctx.tarefaFuturaPendente || !!retorno.quando,
    }
    // O que já estava preenchido ANTES de abrir a janela (os campos digitados aqui não escondem o campo)
    const base = requisitosEtapa(lead, destino, ctx)
    return requisitosEtapa(leadVirtual, destino, virtual).map((r) => ({ ...r, jaOk: base.find((b) => b.chave === r.chave)?.ok }))
  }, [ctx, validar, lead, leadVirtual, destino, maquinas, retorno])

  const faltando = reqs.filter((r) => !r.ok)
  const e = etapa(destino)

  async function confirmar() {
    setErro('')
    setSalvando(true)
    try {
      const pend = reqs.filter((r) => !r.jaOk)
      if (pend.some((r) => r.acao === 'maquinas')) await salvarMaquinas(lead.id, maquinas)
      if (pend.some((r) => r.acao === 'agendar_retorno')) {
        const { error } = await supabase.from('atividades').insert({ lead_id: lead.id, tipo: 'tarefa', descricao: retorno.descricao, agendada_para: new Date(retorno.quando).toISOString() })
        if (error) throw error
      }
      const dados: Partial<Lead> = { ...campos, etapa: destino }
      if (destino === 8) dados.anotacao_perda = anotacaoPerda.trim() || null
      const { error } = await supabase.from('leads').update(dados).eq('id', lead.id)
      if (error) throw error
      if (prox.ativo && ofereceAgendar) {
        await supabase.from('atividades').insert({ lead_id: lead.id, tipo: 'ligacao', descricao: prox.descricao.trim() || `Próximo contato (${e.nome})`, agendada_para: new Date(prox.quando).toISOString() })
      }
      if (destino === 6) setVendaConcluida(true)
      else aoMover()
    } catch (err) {
      setErro(mensagemErro(err))
      contextoDoLead(lead.id).then(setCtx)
    } finally {
      setSalvando(false)
    }
  }

  const setCampo = (k: keyof Lead, v: unknown) => setCampos((c) => ({ ...c, [k]: v }))

  // ----- Venda confirmada: janela de orientação -----
  if (vendaConcluida) {
    return (
      <Modal titulo={<span style={{ color: 'var(--verde)' }}><PartyPopper size={20} style={{ verticalAlign: -3 }} /> Venda confirmada!</span>} aoFechar={aoMover} rodape={<button className="btn pri" onClick={aoMover}>Entendi</button>}>
        <div className="grid">
          <p style={{ margin: 0 }}>Parabéns pela venda de <b>{lead.nome}</b>. O negócio foi marcado como ganho.</p>
          <div className="ok-box">
            <b>O que fazer agora:</b>
            <ol style={{ margin: '8px 0 0', paddingLeft: 20, lineHeight: 1.7 }}>
              {ORIENTACOES_VENDA.map((o) => <li key={o}>{o}</li>)}
            </ol>
          </div>
          <p className="sub" style={{ margin: 0 }}>Dica: registre essas ações na ficha do cliente em “Registrar contato”, para ficarem no histórico.</p>
        </div>
      </Modal>
    )
  }

  // ----- Sem contato → Em qualificação: lembrete de boas práticas -----
  if (primeiroContato && permitido) {
    const req = reqs[0]
    return (
      <Modal
        titulo={<>Mover para <span style={{ color: e.cor }}>{e.nome}</span></>}
        aoFechar={aoFechar}
        rodape={
          <>
            <button className="btn" onClick={aoFechar}>Cancelar</button>
            <button className="btn pri" onClick={confirmar} disabled={!ctx || faltando.length > 0 || salvando}>{salvando ? 'Movendo…' : 'ESTOU CIENTE'}</button>
          </>
        }
      >
        <div className="grid">
          <div className="aviso-box">
            <b>Boas práticas para qualificar o lead</b>
            <ul style={{ margin: '8px 0 0', paddingLeft: 20, lineHeight: 1.7 }}>
              {BOAS_PRATICAS_PRIMEIRO_CONTATO.map((b) => <li key={b}>{b}</li>)}
            </ul>
          </div>
          {ctx && req && !req.jaOk && (
            <label className="campo">
              <span>WhatsApp do cliente (obrigatório em Qualificação)</span>
              <input className="inp" type="tel" value={(leadVirtual.whatsapp as string) ?? ''} onChange={(ev) => setCampo('whatsapp', ev.target.value)} />
            </label>
          )}
          {ctx && req?.jaOk && <div className="sub" style={{ margin: 0 }}>WhatsApp: {lead.whatsapp || lead.telefone}</div>}
          {erro && <div className="erro-box">{erro}</div>}
        </div>
      </Modal>
    )
  }

  return (
    <Modal
      titulo={<>Mover para <span style={{ color: e.cor }}>{e.nome}</span></>}
      aoFechar={aoFechar}
      rodape={
        <>
          <button className="btn" onClick={aoFechar}>Cancelar</button>
          <button className="btn pri" onClick={confirmar} disabled={!permitido || !ctx || faltando.length > 0 || salvando}>
            {salvando ? 'Movendo…' : destino === 6 ? 'Confirmar venda' : 'Confirmar movimentação'}
          </button>
        </>
      }
    >
      {!permitido ? (
        <div className="erro-box">
          Pelo Funil Padrão, de <b>{etapa(lead.etapa ?? 1).nome}</b> não é possível ir para <b>{e.nome}</b>. Não pule etapas: o negócio avança uma etapa por vez.
        </div>
      ) : !ctx ? (
        <div className="carregando">{erro || 'Conferindo critérios…'}</div>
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
                  {!r.jaOk && r.acao === 'maquinas' && (
                    <div style={{ margin: '0 0 8px 26px' }}>
                      <MaquinasEditor linhas={maquinas} mudar={setMaquinas} />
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

          {ofereceAgendar && (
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
