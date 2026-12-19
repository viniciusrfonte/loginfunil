import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarPlus, Check, FilePlus2, MessageCircle, MessageSquarePlus, Pencil, Phone, Repeat, Trash2 } from 'lucide-react'
import { supabase, mensagemErro } from '../lib/supabase'
import { useAuth, useNomeUsuario } from '../lib/auth'
import { alertasDoLead, carregarMaquinas, proximasPorLead } from '../lib/data'
import {
  CLASSIFICACOES, destinosPermitidos, ETAPAS, etapa, type MaquinaLead, PERGUNTAS_ANDAMENTO, PERGUNTAS_QUALIFICACAO, SINAIS_QUENTES, TIPOS_ATIVIDADE, type Pergunta,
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
  sinais_quentes: 'Sinais de lead quente', classificacao: 'Classificação', cliente_pediu_proposta: 'Pediu proposta', decidiu_compra: 'Decidiu compra',
  dados_contrato_solicitados: 'Dados de contrato solicitados', pedido_assinado: 'Pedido assinado', pagamento_confirmado: 'Pagamento/financiamento',
  motivo_espera: 'Motivo da espera', justificativa_perda: 'Justificativa', anotacao_perda: 'Anotação da perda',
}

type Aba = 'resumo' | 'qualificacao' | 'timeline' | 'propostas' | 'alteracoes'

export default function LeadFicha() {
  const { id } = useParams()
  const nav = useNavigate()
  const { ehGestao, ehAdmin, usuarios } = useAuth()
  const nomeUsuario = useNomeUsuario()
  const [lead, setLead] = useState<Lead | null>(null)
  const [atividades, setAtividades] = useState<Atividade[]>([])
  const [propostas, setPropostas] = useState<Proposta[]>([])
  const [historico, setHistorico] = useState<HistoricoEtapa[]>([])
  const [alteracoes, setAlteracoes] = useState<Alteracao[]>([])
  const [maquinas, setMaquinas] = useState<MaquinaLead[]>([])
  const [erro, setErro] = useState('')
  const [aba, setAba] = useState<Aba>('resumo')
  const [modal, setModal] = useState<null | 'editar' | 'registrar' | 'agendar' | 'proposta' | 'transferir' | { mover: number } | { concluir: Atividade }>(null)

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

  const e = etapa(lead.etapa)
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
    else nav('/leads')
  }

  return (
    <>
      <div className="cabecalho">
        <button className="btn link" onClick={() => nav(-1)} aria-label="Voltar"><ArrowLeft size={20} /></button>
        <div style={{ marginRight: 'auto', minWidth: 0 }}>
          <h1>{lead.nome}</h1>
          <div className="sub">{[lead.empresa, lead.cidade && `${lead.cidade}${lead.estado ? '/' + lead.estado : ''}`].filter(Boolean).join(' · ') || 'Sem empresa'}</div>
        </div>
        {zap && <a className="btn zap" href={zap} target="_blank" rel="noopener"><MessageCircle size={16} /> WhatsApp</a>}
        {lead.telefone && <a className="btn" href={`tel:${lead.telefone.replace(/[^\d+]/g, '')}`}><Phone size={16} /> Ligar</a>}
        <button className="btn" onClick={() => setModal('editar')}><Pencil size={16} /> Editar</button>
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="etapas-barra">
          {ETAPAS.filter((x) => !x.saida || x.id === lead.etapa).map((x) => (
            <span key={x.id} className={`${x.id === lead.etapa ? 'atual' : ''} ${x.id < lead.etapa && !e.saida ? 'feita' : ''} ${x.id === lead.etapa && x.saida ? 'saida' + x.id : ''}`}>
              {x.id}. {x.nome}
            </span>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 12 }}>
          <span className="sub" style={{ marginTop: 0 }}>Nesta etapa {tempoRelativo(lead.etapa_desde)}{e.prazoHoras !== null ? ` · alerta após ${e.prazoTexto} parado` : ''}</span>
          {al.parado && <span className="tag laranja"><b>Atenção:</b>&nbsp;{e.alerta}</span>}
          {al.followupVencido && <span className="tag vermelho">Follow-up vencido</span>}
          {al.semProximaAtividade && <span className="tag amarelo">Sem próxima atividade</span>}
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {destinosPermitidos(lead).map((d) => (
              <button key={d} className={`btn peq ${d === lead.etapa + 1 ? 'pri' : ''} ${d === 8 ? 'perigo' : ''}`} onClick={() => setModal({ mover: d })}>
                {d < lead.etapa && lead.etapa <= 5 ? '← ' : d === lead.etapa_anterior && lead.etapa === 8 ? 'Reabrir: ' : '→ '}
                {etapa(d).nome}
              </button>
            ))}
          </span>
        </div>
      </div>

      <div className="ficha">
        <div className="card card-pad">
          <div className="abas">
            {([['resumo', 'Dados'], ['qualificacao', 'Qualificação'], ['timeline', 'Linha do tempo'], ['propostas', `Propostas (${propostas.length})`], ['alteracoes', 'Histórico de alterações']] as [Aba, string][]).map(([k, t]) => (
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
                <dt>Classificação</dt><dd>{lead.classificacao ? <span className="tag" style={{ color: CLASSIFICACOES[lead.classificacao].cor }}>{CLASSIFICACOES[lead.classificacao].label}</span> : '—'}</dd>
                <dt>Entrada</dt><dd>{fmtDataHora(lead.created_at)}</dd>
                <dt>Último contato</dt><dd>{fmtDataHora(lead.ultimo_contato)}</dd>
                <dt>Valor total</dt><dd><b>{fmtMoeda(lead.valor_estimado)}</b></dd>
              </dl>
              <div style={{ gridColumn: '1/-1' }}>
                <h3 style={{ marginBottom: 8 }}>Máquinas</h3>
                {maquinas.length === 0 ? <div className="sub">Nenhuma máquina adicionada. Use “Editar” para incluir.</div> : (
                  <table className="tabela">
                    <thead><tr><th>Máquina</th><th className="num">Valor</th></tr></thead>
                    <tbody>{maquinas.map((m) => <tr key={m.id}><td>{m.maquina}</td><td className="num">{fmtMoeda(m.valor)}</td></tr>)}</tbody>
                  </table>
                )}
              </div>
              {lead.etapa === 7 && <div className="aviso-box larga" style={{ gridColumn: '1/-1' }}><b>Motivo da espera:</b> {lead.motivo_espera}</div>}
              {lead.etapa === 8 && <div className="erro-box" style={{ gridColumn: '1/-1' }}><b>Motivo de perda:</b> {lead.justificativa_perda}{lead.anotacao_perda ? ` · ${lead.anotacao_perda}` : ''}</div>}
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

          {aba === 'qualificacao' && <Qualificacao lead={lead} salvar={salvarParcial} />}

          {aba === 'timeline' && (
            <Timeline atividades={atividades} historico={historico} propostas={propostas} nomeUsuario={nomeUsuario} concluir={(t) => setModal({ concluir: t })} />
          )}

          {aba === 'propostas' && (
            <>
              <button className="btn pri peq" style={{ marginBottom: 12 }} onClick={() => setModal('proposta')}><FilePlus2 size={15} /> Registrar proposta</button>
              {propostas.length === 0 ? <div className="vazio">Nenhuma proposta registrada.</div> : (
                <div className="tabela-wrap">
                  <table className="tabela">
                    <thead><tr><th>Enviada em</th><th>Produto</th><th>Configuração</th><th className="num">Valor</th><th>Por</th></tr></thead>
                    <tbody>
                      {propostas.map((p) => (
                        <tr key={p.id}><td>{fmtData(p.enviada_em + 'T12:00:00')}</td><td>{p.produto}</td><td style={{ whiteSpace: 'pre-wrap' }}>{[p.configuracao, p.observacoes].filter(Boolean).join('\n') || '—'}</td><td className="num">{fmtMoeda(p.valor)}</td><td>{nomeUsuario(p.usuario_id)}</td></tr>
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
                <button className="btn peq" onClick={() => setModal('transferir')}><Repeat size={15} /> Transferir oportunidade</button>
                {ehAdmin && <button className="btn peq perigo" onClick={excluir}><Trash2 size={15} /> Excluir</button>}
              </div>
            </div>
          )}
        </div>
      </div>

      {modal === 'editar' && <LeadForm lead={lead} aoFechar={fechar} aoSalvar={salvo} />}
      {modal === 'registrar' && <AtividadeForm leadId={lead.id} modo="registrar" aoFechar={fechar} aoSalvar={salvo} />}
      {modal === 'agendar' && <AtividadeForm leadId={lead.id} modo="agendar" aoFechar={fechar} aoSalvar={salvo} />}
      {modal === 'proposta' && <PropostaForm lead={lead} aoFechar={fechar} aoSalvar={salvo} />}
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
  if (campo === 'etapa') return etapa(Number(v)).nome
  if (campo === 'classificacao') return CLASSIFICACOES[String(v)]?.label ?? String(v)
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não'
  if (Array.isArray(v)) return v.join(', ') || '—'
  if (typeof v === 'object') return 'atualizadas'
  return String(v)
}

function Qualificacao({ lead, salvar }: { lead: Lead; salvar: (d: Partial<Lead>) => Promise<void> }) {
  const [respostas, setRespostas] = useState<Record<string, string>>(lead.respostas ?? {})
  const [uso, setUso] = useState(lead.uso_maquina ?? '')
  const [salvando, setSalvando] = useState(false)
  const alterado = JSON.stringify(respostas) !== JSON.stringify(lead.respostas ?? {}) || uso !== (lead.uso_maquina ?? '')

  const bloco = (titulo: string, perguntas: Pergunta[]) => (
    <div style={{ marginBottom: 18 }}>
      <h3>{titulo}</h3>
      {perguntas.map((p) => (
        <div key={p.id} className="pergunta">
          <p>{p.texto}</p>
          <textarea className="inp" style={{ minHeight: 44 }} value={respostas[p.id] ?? ''} onChange={(e) => setRespostas({ ...respostas, [p.id]: e.target.value })} />
        </div>
      ))}
    </div>
  )

  async function gravar() {
    setSalvando(true)
    await salvar({ respostas, uso_maquina: uso.trim() || null })
    setSalvando(false)
  }

  const sinais = lead.sinais_quentes ?? []
  return (
    <div>
      <div className="grid g2" style={{ marginBottom: 16 }}>
        <div className="card card-pad" style={{ background: '#fafcfb' }}>
          <h3 style={{ marginBottom: 8 }}>Necessidade</h3>
          <label className="check">
            <input type="checkbox" checked={lead.necessidade_confirmada} onChange={(e) => salvar({ necessidade_confirmada: e.target.checked })} />
            <span>Cliente confirmou necessidade real de máquina</span>
          </label>
          <label className="campo" style={{ marginTop: 8 }}><span>Para que vai usar</span><input className="inp" value={uso} onChange={(e) => setUso(e.target.value)} /></label>
        </div>
        <div className="card card-pad" style={{ background: '#fafcfb' }}>
          <h3 style={{ marginBottom: 8 }}>Sinais de lead quente</h3>
          {SINAIS_QUENTES.map((s) => (
            <label key={s} className="check" style={{ marginBottom: 4 }}>
              <input type="checkbox" checked={sinais.includes(s)} onChange={(e) => salvar({ sinais_quentes: e.target.checked ? [...sinais, s] : sinais.filter((x) => x !== s) })} />
              <span>{s}</span>
            </label>
          ))}
        </div>
      </div>
      <div className="card card-pad" style={{ background: '#fafcfb', marginBottom: 16 }}>
        <h3 style={{ marginBottom: 8 }}>Classificação do lead</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {Object.entries(CLASSIFICACOES).map(([k, c]) => (
            <button key={k} className="btn peq" style={lead.classificacao === k ? { background: c.cor, borderColor: c.cor, color: '#fff' } : undefined} onClick={() => salvar({ classificacao: lead.classificacao === k ? null : (k as Lead['classificacao']) })}>
              {c.label}
            </button>
          ))}
        </div>
        <p className="sub" style={{ marginBottom: 0 }}>Classifique com base nas respostas abaixo (maturidade, interesse e capacidade de investimento).</p>
      </div>
      {bloco('Em qualificação: o básico', PERGUNTAS_QUALIFICACAO)}
      {bloco('Em andamento: entender o negócio', PERGUNTAS_ANDAMENTO)}
      <button className="btn pri" disabled={!alterado || salvando} onClick={gravar}>{salvando ? 'Salvando…' : 'Salvar respostas'}</button>
    </div>
  )
}

function Timeline({ atividades, historico, propostas, nomeUsuario, concluir }: {
  atividades: Atividade[]; historico: HistoricoEtapa[]; propostas: Proposta[]; nomeUsuario: (id: string) => string; concluir: (t: Atividade) => void
}) {
  type Item = { data: string; tipo: 'atividade' | 'etapa' | 'proposta' | 'tarefa'; titulo: string; texto?: string | null; por: string | null; tarefa?: Atividade }
  const itens: Item[] = [
    ...atividades.map((a): Item => a.concluida_em
      ? { data: a.concluida_em, tipo: 'atividade', titulo: TIPOS_ATIVIDADE[a.tipo], texto: a.descricao, por: a.usuario_id }
      : { data: a.created_at, tipo: 'tarefa', titulo: `${TIPOS_ATIVIDADE[a.tipo]} agendada para ${fmtDataHora(a.agendada_para)}`, texto: a.descricao, por: a.usuario_id, tarefa: a }),
    ...historico.map((h): Item => ({ data: h.created_at, tipo: 'etapa', titulo: h.de ? `${etapa(h.de).nome} → ${etapa(h.para).nome}` : `Entrou em ${etapa(h.para).nome}`, texto: h.observacao, por: h.usuario_id })),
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
