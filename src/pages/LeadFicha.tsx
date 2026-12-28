import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarPlus, Check, FilePlus2, MessageCircle, MessageSquarePlus, PauseCircle, Pencil, Phone, PlayCircle, Repeat, Trash2 } from 'lucide-react'
import MoverEtapaLivre from '../components/MoverEtapaLivre'
import { useFunis, type Coluna } from '../lib/funis'
import { QUALIFICACOES, rotuloQualificacao } from '../lib/filtros'
import { supabase, mensagemErro } from '../lib/supabase'
import { useAuth, useNomeUsuario } from '../lib/auth'
import { alertasDoLead, carregarMaquinas, proximasPorLead } from '../lib/data'
import {
  CLASSIFICACOES, destinosPermitidos, ETAPAS, etapa, type MaquinaLead, TIPOS_ATIVIDADE,
} from '../lib/funil'
import { fmtData, fmtDataHora, fmtMoeda, linkWhatsApp, tempoRelativo } from '../lib/format'
import type { Alteracao, Atividade, HistoricoEtapa, Lead, Proposta } from '../lib/types'
import LeadForm from '../components/LeadForm'
import MoverEtapa from '../components/MoverEtapa'
import AtividadeForm from '../components/AtividadeForm'
import PropostaForm from '../components/PropostaForm'
import ConcluirTarefa from '../components/ConcluirTarefa'
import Modal from '../components/Modal'

const NOMES_CAMPOS: Record<string, string> = {
  nome: 'Nome', empresa: 'Empresa', cnpj: 'CNPJ', telefone: 'Telefone', whatsapp: 'WhatsApp', email: 'E-mail', cidade: 'Cidade', estado: 'Estado',
  setor: 'Setor', origem: 'Origem', produto_interesse: 'Interesse', maquina_interesse: 'Máquinas', valor_estimado: 'Valor total', etapa: 'Etapa',
  vendedor_id: 'Vendedor', necessidade_confirmada: 'Necessidade confirmada', uso_maquina: 'Uso da máquina', respostas: 'Respostas',
  sinais_quentes: 'Sinais de lead quente', classificacao: 'Classificação', qualificacao: 'Qualificação', previsao_fechamento: 'Previsão de fechamento', pausado: 'Pausada', etapa_id: 'Etapa', cliente_pediu_proposta: 'Pediu proposta', decidiu_compra: 'Decidiu compra',
  dados_contrato_solicitados: 'Dados de contrato solicitados', pedido_assinado: 'Pedido assinado', pagamento_confirmado: 'Pagamento/financiamento',
  motivo_espera: 'Motivo da espera', justificativa_perda: 'Justificativa', anotacao_perda: 'Anotação da perda',
}

type Aba = 'resumo' | 'qualificacao' | 'timeline' | 'propostas' | 'alteracoes'

export default function LeadFicha() {
  const { id } = useParams()
  const nav = useNavigate()
  const { ehGestao, ehAdmin, usuarios } = useAuth()
  const nomeUsuario = useNomeUsuario()
  const { colunasDe, etapaDoLead, nomeFunil } = useFunis()
  const [lead, setLead] = useState<Lead | null>(null)
  const [atividades, setAtividades] = useState<Atividade[]>([])
  const [propostas, setPropostas] = useState<Proposta[]>([])
  const [historico, setHistorico] = useState<HistoricoEtapa[]>([])
  const [alteracoes, setAlteracoes] = useState<Alteracao[]>([])
  const [maquinas, setMaquinas] = useState<MaquinaLead[]>([])
  const [erro, setErro] = useState('')
  const [aba, setAba] = useState<Aba>('resumo')
  const [modal, setModal] = useState<null | 'editar' | 'registrar' | 'agendar' | 'proposta' | 'transferir' | { mover: number } | { moverLivre: Coluna } | { concluir: Atividade }>(null)

  const carregar = useCallback(async () => {
    const [l, a, p, h, al, mq] = await Promise.all([
      supabase.from('leads').select('*').eq('id', id!).maybeSingle(),
      supabase.from('atividades').select('*').eq('lead_id', id!).order('created_at', { ascending: false }),
      supabase.from('propostas').select('*').eq('lead_id', id!).order('enviada_em', { ascending: false }),
      supabase.from('historico_etapas').select('*').eq('lead_id', id!).order('created_at', { ascending: false }),
      supabase.from('lead_alteracoes').select('*').eq('lead_id', id!).order('created_at', { ascending: false }),
      carregarMaquinas(id!).catch(() => [] as MaquinaLead[]),
    ])
    if (l.error) return setErro(mensagemErro(l.error))
    if (!l.data) return setErro('Lead não encontrado ou sem permissão de acesso.')
    setLead(l.data as Lead)
    setAtividades((a.data ?? []) as Atividade[])
    setPropostas((p.data ?? []) as Proposta[])
    setHistorico((h.data ?? []) as HistoricoEtapa[])
    setAlteracoes((al.data ?? []) as Alteracao[])
    setMaquinas(mq)
  }, [id])

  useEffect(() => { carregar() }, [carregar])

  const pendentes = useMemo(
    () => atividades.filter((a) => !a.concluida_em && a.agendada_para).sort((a, b) => a.agendada_para!.localeCompare(b.agendada_para!)),
    [atividades],
  )

  if (erro) return <div className="erro-box">{erro}</div>
  if (!lead) return <div className="carregando">Carregando…</div>

  const padrao = !!lead.etapa
  const e = padrao ? etapa(lead.etapa!) : null
  const colunasLivres = padrao ? [] : colunasDe(lead.funil_id)
  const atualLivre = etapaDoLead(lead)
  const proxima = proximasPorLead(pendentes).get(lead.id)
  const al = alertasDoLead(lead, proxima)
  const zap = linkWhatsApp(lead.whatsapp || lead.telefone)
  const fechar = () => setModal(null)
  const salvo = () => { setModal(null); carregar() }

  async function salvarParcial(dados: Partial<Lead>) {
    const { error } = await supabase.from('leads').update(dados).eq('id', lead!.id)
    if (error) alert(mensagemErro(error))
    else carregar()
  }

  async function excluir() {
    if (!confirm('Excluir este lead definitivamente? Todo o histórico será apagado. Esta ação não pode ser desfeita.')) return
    const { error } = await supabase.from('leads').delete().eq('id', lead!.id)
    if (error) alert(mensagemErro(error))
    else nav('/funil?visao=lista')
  }

  return (
    <>
      <div className="cabecalho">
        <button className="btn link" onClick={() => nav(-1)} aria-label="Voltar"><ArrowLeft size={20} /></button>
        <div style={{ marginRight: 'auto', minWidth: 0 }}>
          <h1>{lead.nome}</h1>
          <div className="sub">{[nomeFunil(lead.funil_id), lead.empresa, lead.cidade && `${lead.cidade}${lead.estado ? '/' + lead.estado : ''}`].filter(Boolean).join(' · ')}</div>
        </div>
        {lead.pausado && <span className="tag amarelo"><PauseCircle size={13} /> Pausada</span>}
        {zap && <a className="btn zap" href={zap} target="_blank" rel="noopener"><MessageCircle size={16} /> WhatsApp</a>}
        {lead.telefone && <a className="btn" href={`tel:${lead.telefone.replace(/[^\d+]/g, '')}`}><Phone size={16} /> Ligar</a>}
        {!lead.rd_id && <button className="btn" onClick={() => setModal('editar')}><Pencil size={16} /> Editar</button>}
      </div>

      {lead.copia_de && (
        <div className="rd-faixa" style={{ background: '#f3faf5', borderColor: '#cfe6d7', color: '#0b5d33' }}>
          <span>📋</span>
          <div>Esta negociação é uma cópia criada por automação. <Link to={`/leads/${lead.copia_de}`}>Abrir a negociação original</Link></div>
        </div>
      )}
      {lead.rd_id && (
        <div className="rd-faixa">
          <span className="tag selo-rd">RD</span>
          <div>
            <b>Copiada do RD Station</b>{lead.rd_responsavel ? ` · responsável no RD: ${lead.rd_responsavel}` : ''}{lead.rd_atualizado_em ? ` · atualizada ${tempoRelativo(lead.rd_atualizado_em)}` : ''}.
            <div>Para mudar dados, etapa ou responsável, faça no RD: a próxima conferência traz a mudança. Anotações e tarefas criadas aqui ficam só aqui.</div>
            {lead.rd_pendencias && lead.rd_pendencias.length > 0 ? (
              <><div style={{ marginTop: 6 }}><b>Falta pelo Método Rhino para esta etapa:</b></div><ul>{lead.rd_pendencias.map((p) => <li key={p}>{p}</li>)}</ul></>
            ) : lead.status === 'aberto' && lead.etapa ? <div style={{ marginTop: 6 }}>Está de acordo com o Método Rhino para esta etapa.</div> : null}
          </div>
        </div>
      )}

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        {padrao ? (
          <div className="etapas-barra">
            {ETAPAS.filter((x) => !x.saida || x.id === lead.etapa).map((x) => (
              <span key={x.id} className={`${x.id === lead.etapa ? 'atual' : ''} ${x.id < lead.etapa! && !e!.saida ? 'feita' : ''} ${x.id === lead.etapa && x.saida ? 'saida' + x.id : ''}`}>
                {x.id}. {x.nome}
              </span>
            ))}
          </div>
        ) : (
          <div className="etapas-barra">
            {colunasLivres.map((c) => <span key={c.chave} className={c.chave === lead.etapa_id ? 'atual' : ''} style={c.chave === lead.etapa_id ? { background: c.cor } : undefined}>{c.nome}</span>)}
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 12 }}>
          <span className="sub" style={{ marginTop: 0 }}>Nesta etapa {tempoRelativo(lead.etapa_desde)}{e && e.prazoHoras !== null ? ` · alerta após ${e.prazoTexto} parado` : ''}</span>
          {al.parado && e && <span className="tag laranja"><b>Atenção:</b>&nbsp;{e.alerta}</span>}
          {al.followupVencido && <span className="tag vermelho">Follow-up vencido</span>}
          {al.semProximaAtividade && <span className="tag amarelo">Sem próxima atividade</span>}
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {lead.status === 'aberto' && !lead.rd_id && (
              <button className="btn peq" onClick={() => salvarParcial({ pausado: !lead.pausado })}>
                {lead.pausado ? <><PlayCircle size={14} /> Retomar</> : <><PauseCircle size={14} /> Pausar</>}
              </button>
            )}
            {padrao && !lead.rd_id && destinosPermitidos(lead).map((d) => (
              <button key={d} className={`btn peq ${d === lead.etapa! + 1 ? 'pri' : ''} ${d === 8 ? 'perigo' : ''}`} onClick={() => setModal({ mover: d })}>
                {d < lead.etapa! && lead.etapa! <= 5 ? '← ' : d === lead.etapa_anterior && lead.etapa === 8 ? 'Reabrir: ' : '→ '}
                {etapa(d).nome}
              </button>
            ))}
            {!padrao && !lead.rd_id && (
              <select className="inp" style={{ width: 'auto', padding: '5px 8px' }} value="" onChange={(ev) => { const c = colunasLivres.find((x) => x.chave === ev.target.value); if (c) setModal({ moverLivre: c }) }}>
                <option value="">Mover para… (atual: {atualLivre.nome})</option>
                {colunasLivres.filter((c) => c.chave !== lead.etapa_id).map((c) => <option key={c.chave} value={c.chave}>{c.nome}</option>)}
              </select>
            )}
          </span>
        </div>
      </div>

      <div className="ficha">
        <div className="card card-pad">
          <div className="abas">
            {([['resumo', 'Dados'], ['qualificacao', 'Qualificação'], ['timeline', 'Linha do tempo'], ['propostas', 'Propostas'], ['alteracoes', 'Histórico de alterações']] as [Aba, string][]).map(([k, t]) => (
              <button key={k} className={aba === k ? 'on' : ''} onClick={() => setAba(k)}>{t}</button>
            ))}
          </div>

          {aba === 'resumo' && (
            <div className="grid g2">
              <dl className="dados">
                <dt>Contato</dt><dd>{lead.nome}</dd>
                <dt>WhatsApp</dt><dd>{lead.whatsapp || lead.telefone || '—'}</dd>
                <dt>E-mail</dt><dd>{lead.email ? <a href={`mailto:${lead.email}`}>{lead.email}</a> : '—'}</dd>
                <dt>Cidade/UF</dt><dd>{[lead.cidade, lead.estado].filter(Boolean).join(' / ') || '—'}</dd>
                <dt>Setor</dt><dd>{lead.setor || '—'}</dd>
                <dt>Origem</dt><dd>{lead.origem || '—'}</dd>
                {lead.empresa && <><dt>Empresa</dt><dd>{lead.empresa}</dd></>}
              </dl>
              <dl className="dados">
                <dt>Vendedor</dt><dd>{nomeUsuario(lead.vendedor_id)}</dd>
                <dt>Qualificação</dt><dd>
                  <select className="inp" style={{ padding: '3px 6px', color: rotuloQualificacao(lead.qualificacao)?.cor }} disabled={!!lead.rd_id} value={lead.qualificacao ?? ''} onChange={(ev) => salvarParcial({ qualificacao: ev.target.value ? Number(ev.target.value) : null })}>
                    <option value="">Não informada</option>
                    {QUALIFICACOES.map((q) => <option key={q.valor} value={q.valor}>{q.valor} · {q.rotulo}</option>)}
                  </select>
                </dd>
                <dt>Previsão</dt><dd>
                  <input className="inp" type="date" style={{ padding: '3px 6px' }} disabled={!!lead.rd_id} value={lead.previsao_fechamento ?? ''} onChange={(ev) => salvarParcial({ previsao_fechamento: ev.target.value || null })} />
                </dd>
                <dt>Entrada</dt><dd>{fmtDataHora(lead.created_at)}</dd>
                <dt>Último contato</dt><dd>{fmtDataHora(lead.ultimo_contato)}</dd>
                <dt>Valor total</dt><dd><b>{fmtMoeda(lead.valor_estimado)}</b></dd>
              </dl>
              <div style={{ gridColumn: '1/-1' }}>
                <h3 style={{ marginBottom: 8 }}>Máquinas</h3>
                {maquinas.length === 0 ? <div className="sub">{lead.rd_id ? 'Nenhum produto nesta negociação no RD.' : 'Nenhuma máquina adicionada. Use “Editar” para incluir.'}</div> : (
                  <table className="tabela">
                    <thead><tr><th>Máquina</th><th className="num">Valor</th></tr></thead>
                    <tbody>{maquinas.map((m) => <tr key={m.id}><td>{m.maquina}</td><td className="num">{fmtMoeda(m.valor)}</td></tr>)}</tbody>
                  </table>
                )}
              </div>
              {lead.etapa === 7 && <div className="aviso-box larga" style={{ gridColumn: '1/-1' }}><b>Motivo da espera:</b> {lead.motivo_espera}</div>}
              {lead.status === 'perdido' && <div className="erro-box" style={{ gridColumn: '1/-1' }}><b>Motivo de perda:</b> {lead.justificativa_perda}{lead.anotacao_perda ? ` · ${lead.anotacao_perda}` : ''}</div>}
              <div style={{ gridColumn: '1/-1' }}>
                <h3 style={{ marginBottom: 8 }}>Proposta e fechamento</h3>
                <div className="grid g2">
                  {([
                    ['decidiu_compra', 'Cliente decidiu pela compra'],
                    ['dados_contrato_solicitados', 'Dados para contrato solicitados'],
                    ['pedido_assinado', 'Pedido assinado'],
                    ['pagamento_confirmado', 'Entrada paga ou financiamento aprovado'],
                  ] as [keyof Lead, string][]).map(([k, t]) => (
                    <label key={k} className="check">
                      <input type="checkbox" checked={!!lead[k]} disabled={lead.status !== 'aberto'} onChange={(ev) => salvarParcial({ [k]: ev.target.checked })} />
                      <span>{t}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {aba === 'qualificacao' && <Anotacao leadId={lead.id} aoSalvar={carregar} irParaTimeline={() => setAba('timeline')} />}

          {aba === 'timeline' && (
            <Timeline atividades={atividades} historico={historico} propostas={propostas} nomeUsuario={nomeUsuario} concluir={(t) => setModal({ concluir: t })} nomeEtapa={(n, id) => etapaDoLead({ etapa: n, etapa_id: id }).nome} />
          )}

          {aba === 'propostas' && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                <h3 style={{ flex: 1, margin: 0 }}>Máquinas e valores do cadastro</h3>
                <button className="btn peq" onClick={() => setModal('editar')}><Pencil size={14} /> Editar máquinas</button>
              </div>
              {maquinas.length === 0 ? (
                <div className="aviso-box" style={{ marginBottom: 16 }}>Nenhuma máquina cadastrada. Clique em “Editar máquinas” para adicionar as máquinas e os valores da proposta.</div>
              ) : (
                <div className="tabela-wrap" style={{ marginBottom: 16 }}>
                  <table className="tabela">
                    <thead><tr><th>Máquina</th><th className="num">Valor</th></tr></thead>
                    <tbody>
                      {maquinas.map((m) => <tr key={m.id}><td>{m.maquina}</td><td className="num">{fmtMoeda(m.valor)}</td></tr>)}
                      <tr><td><b>Total da proposta</b></td><td className="num"><b>{fmtMoeda(maquinas.reduce((t, m) => t + Number(m.valor || 0), 0))}</b></td></tr>
                    </tbody>
                  </table>
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                <h3 style={{ flex: 1, margin: 0 }}>Propostas enviadas ({propostas.length})</h3>
                <button className="btn pri peq" disabled={maquinas.length === 0} onClick={() => setModal('proposta')}><FilePlus2 size={15} /> Registrar envio da proposta</button>
              </div>
              {propostas.length === 0 ? <div className="vazio">Nenhum envio registrado ainda.</div> : (
                <div className="tabela-wrap">
                  <table className="tabela">
                    <thead><tr><th>Enviada em</th><th>Máquinas</th><th className="num">Valor</th><th>Por</th></tr></thead>
                    <tbody>
                      {propostas.map((p) => (
                        <tr key={p.id}><td>{fmtData(p.enviada_em + 'T12:00:00')}</td><td style={{ whiteSpace: 'pre-wrap' }}>{[p.configuracao || p.produto, p.observacoes].filter(Boolean).join('\n')}</td><td className="num">{fmtMoeda(p.valor)}</td><td>{nomeUsuario(p.usuario_id)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {aba === 'alteracoes' && (
            alteracoes.length === 0 ? <div className="vazio">Nenhuma alteração registrada.</div> : (
              <ul className="timeline">
                {alteracoes.map((a) => (
                  <li key={a.id}>
                    <div className="quando">{fmtDataHora(a.created_at)} · {nomeUsuario(a.usuario_id)}</div>
                    {Object.entries(a.alteracoes).map(([k, v]) => (
                      <div key={k}><b>{NOMES_CAMPOS[k] ?? k}:</b> {valorLegivel(k, v.de, nomeUsuario)} → {valorLegivel(k, v.para, nomeUsuario)}</div>
                    ))}
                  </li>
                ))}
              </ul>
            )
          )}
        </div>

        <div className="grid">
          <div className="card card-pad">
            <h2>Próximas atividades</h2>
            {pendentes.length === 0 ? <div className="aviso-box">Nenhuma atividade programada. Todo negócio aberto deve ter uma próxima tarefa com data.</div> : (
              <ul className="timeline">
                {pendentes.map((t) => (
                  <li key={t.id} className="tarefa">
                    <div className="quando" style={new Date(t.agendada_para!) < new Date() ? { color: 'var(--vermelho)', fontWeight: 600 } : undefined}>
                      {fmtDataHora(t.agendada_para)} · {TIPOS_ATIVIDADE[t.tipo]}
                    </div>
                    <div>{t.descricao}</div>
                    <button className="btn peq" style={{ marginTop: 4 }} onClick={() => setModal({ concluir: t })}><Check size={14} /> Concluir</button>
                  </li>
                ))}
              </ul>
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              <button className="btn pri peq" onClick={() => setModal('registrar')}><MessageSquarePlus size={15} /> Registrar contato</button>
              <button className="btn peq" onClick={() => setModal('agendar')}><CalendarPlus size={15} /> Agendar follow-up</button>
            </div>
          </div>
          {ehGestao && (
            <div className="card card-pad">
              <h2>Gestão</h2>
              <div className="sub" style={{ marginBottom: 10 }}>Responsável: <b>{nomeUsuario(lead.vendedor_id)}</b></div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {!lead.rd_id && <button className="btn peq" onClick={() => setModal('transferir')}><Repeat size={15} /> Transferir oportunidade</button>}
                {ehAdmin && <button className="btn peq perigo" onClick={excluir}><Trash2 size={15} /> Excluir</button>}
              </div>
            </div>
          )}
        </div>
      </div>

      {modal === 'editar' && <LeadForm lead={lead} aoFechar={fechar} aoSalvar={salvo} />}
      {modal === 'registrar' && <AtividadeForm leadId={lead.id} modo="registrar" aoFechar={fechar} aoSalvar={salvo} />}
      {modal === 'agendar' && <AtividadeForm leadId={lead.id} modo="agendar" aoFechar={fechar} aoSalvar={salvo} />}
      {modal === 'proposta' && <PropostaForm lead={lead} maquinas={maquinas} aoFechar={fechar} aoSalvar={salvo} />}
      {modal && typeof modal === 'object' && 'moverLivre' in modal && <MoverEtapaLivre lead={lead} destino={modal.moverLivre} aoFechar={fechar} aoMover={salvo} />}
      {modal && typeof modal === 'object' && 'mover' in modal && <MoverEtapa lead={lead} destino={modal.mover} aoFechar={fechar} aoMover={salvo} />}
      {modal && typeof modal === 'object' && 'concluir' in modal && <ConcluirTarefa tarefa={modal.concluir} aoFechar={fechar} aoSalvar={salvo} />}
      {modal === 'transferir' && (
        <Transferir atual={lead.vendedor_id} usuarios={usuarios.filter((u) => u.ativo)} aoFechar={fechar} aoSalvar={async (novo) => { await salvarParcial({ vendedor_id: novo }); fechar() }} />
      )}
    </>
  )
}

function valorLegivel(campo: string, v: unknown, nomeUsuario: (id: string) => string): string {
  if (v === null || v === undefined || v === '') return '—'
  if (campo === 'vendedor_id') return nomeUsuario(String(v))
  if (campo === 'etapa') return etapa(Number(v))?.nome ?? String(v)
  if (campo === 'classificacao') return CLASSIFICACOES[String(v)]?.label ?? String(v)
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não'
  if (Array.isArray(v)) return v.join(', ') || '—'
  if (typeof v === 'object') return 'atualizadas'
  return String(v)
}

function Anotacao({ leadId, aoSalvar, irParaTimeline }: { leadId: string; aoSalvar: () => Promise<void> | void; irParaTimeline: () => void }) {
  const [texto, setTexto] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState(false)

  async function adicionar() {
    if (!texto.trim()) return
    setErro('')
    setSalvando(true)
    const { error } = await supabase.from('atividades').insert({ lead_id: leadId, tipo: 'nota', descricao: texto.trim(), concluida_em: new Date().toISOString() })
    setSalvando(false)
    if (error) return setErro(mensagemErro(error))
    setTexto('')
    setOk(true)
    setTimeout(() => setOk(false), 2500)
    await aoSalvar()
  }

  return (
    <div className="grid" style={{ maxWidth: 680 }}>
      <label className="campo">
        <span>Anotação</span>
        <textarea className="inp" style={{ minHeight: 120 }} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: trabalha com móveis planejados, corta hoje na seccionadora, quer máquina até março, decisão com o sócio…" />
      </label>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="btn pri" onClick={adicionar} disabled={!texto.trim() || salvando}>{salvando ? 'Salvando…' : 'Adicionar anotação'}</button>
        {ok && <span className="tag verde">Anotação adicionada à linha do tempo</span>}
        <button className="btn link" onClick={irParaTimeline}>Ver linha do tempo →</button>
      </div>
      {erro && <div className="erro-box">{erro}</div>}
    </div>
  )
}

function Timeline({ atividades, historico, propostas, nomeUsuario, concluir, nomeEtapa }: {
  atividades: Atividade[]; historico: HistoricoEtapa[]; propostas: Proposta[]; nomeUsuario: (id: string) => string; concluir: (t: Atividade) => void
  nomeEtapa: (n: number | null, id: string | null) => string
}) {
  type Item = { data: string; tipo: 'atividade' | 'etapa' | 'proposta' | 'tarefa'; titulo: string; texto?: string | null; por: string | null; tarefa?: Atividade }
  const itens: Item[] = [
    ...atividades.map((a): Item => a.concluida_em
      ? { data: a.concluida_em, tipo: 'atividade', titulo: TIPOS_ATIVIDADE[a.tipo], texto: a.descricao, por: a.usuario_id }
      : { data: a.created_at, tipo: 'tarefa', titulo: `${TIPOS_ATIVIDADE[a.tipo]} agendada para ${fmtDataHora(a.agendada_para)}`, texto: a.descricao, por: a.usuario_id, tarefa: a }),
    ...historico.map((h): Item => ({ data: h.created_at, tipo: 'etapa', titulo: h.de || h.de_etapa_id ? `${nomeEtapa(h.de, h.de_etapa_id)} → ${nomeEtapa(h.para, h.para_etapa_id)}` : `Entrou em ${nomeEtapa(h.para, h.para_etapa_id)}`, texto: h.observacao, por: h.usuario_id })),
    ...propostas.map((p): Item => ({ data: p.created_at, tipo: 'proposta', titulo: `Proposta: ${p.produto} · ${fmtMoeda(p.valor)}`, texto: p.configuracao, por: p.usuario_id })),
  ].sort((a, b) => b.data.localeCompare(a.data))

  if (!itens.length) return <div className="vazio">Sem histórico.</div>
  return (
    <ul className="timeline">
      {itens.map((i, k) => (
        <li key={k} className={i.tipo === 'etapa' ? 'etapa' : i.tipo === 'tarefa' ? 'tarefa' : ''}>
          <div className="quando">{fmtDataHora(i.data)} · {i.por ? nomeUsuario(i.por) : 'Sistema'}</div>
          <div><b>{i.titulo}</b></div>
          {i.texto && <div style={{ whiteSpace: 'pre-wrap' }}>{i.texto}</div>}
          {i.tarefa && !i.tarefa.concluida_em && <button className="btn peq" style={{ marginTop: 4 }} onClick={() => concluir(i.tarefa!)}><Check size={14} /> Concluir</button>}
        </li>
      ))}
    </ul>
  )
}

function Transferir({ atual, usuarios, aoFechar, aoSalvar }: { atual: string; usuarios: { id: string; nome: string }[]; aoFechar: () => void; aoSalvar: (id: string) => void }) {
  const [novo, setNovo] = useState(atual)
  return (
    <Modal titulo="Transferir oportunidade" aoFechar={aoFechar} rodape={<><button className="btn" onClick={aoFechar}>Cancelar</button><button className="btn pri" disabled={novo === atual} onClick={() => aoSalvar(novo)}>Transferir</button></>}>
      <label className="campo">
        <span>Novo vendedor responsável</span>
        <select className="inp" value={novo} onChange={(e) => setNovo(e.target.value)}>
          {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </select>
      </label>
      <p className="sub">As tarefas pendentes continuam no lead. A transferência fica registrada no histórico de alterações.</p>
    </Modal>
  )
}
