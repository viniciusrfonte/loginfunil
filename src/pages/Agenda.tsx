import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, MessageCircle } from 'lucide-react'
import ConcluirTarefa from '../components/ConcluirTarefa'
import { useAuth, useNomeUsuario } from '../lib/auth'
import { alertasDoLead, carregarLeads, carregarTarefasPendentes, proximasPorLead } from '../lib/data'
import { etapa, TIPOS_ATIVIDADE } from '../lib/funil'
import { useFunis } from '../lib/funis'
import { fimDoDia, fmtDataHora, linkWhatsApp, tempoRelativo } from '../lib/format'
import { mensagemErro } from '../lib/supabase'
import type { Atividade, Lead } from '../lib/types'

type Secao = 'vencidos' | 'hoje' | 'proximos' | 'sem_contato' | 'sem_tarefa' | 'parados'

export default function Agenda() {
  const { ehGestao, perfil, usuarios } = useAuth()
  const nomeUsuario = useNomeUsuario()
  const { etapaDoLead } = useFunis()
  const nav = useNavigate()
  const [leads, setLeads] = useState<Lead[] | null>(null)
  const [tarefas, setTarefas] = useState<Atividade[]>([])
  const [erro, setErro] = useState('')
  const [secao, setSecao] = useState<Secao>('vencidos')
  const [vendedor, setVendedor] = useState('')
  const [concluir, setConcluir] = useState<Atividade | null>(null)

  const carregar = useCallback(() => {
    Promise.all([carregarLeads(), carregarTarefasPendentes()])
      .then(([l, t]) => { setLeads(l); setTarefas(t) })
      .catch((e) => setErro(mensagemErro(e)))
  }, [])
  useEffect(() => { carregar() }, [carregar])

  const mapa = useMemo(() => new Map((leads ?? []).map((l) => [l.id, l])), [leads])
  const proximas = useMemo(() => proximasPorLead(tarefas), [tarefas])

  const dados = useMemo(() => {
    const agora = new Date()
    const filtroV = (l?: Lead) => !!l && (!vendedor || l.vendedor_id === vendedor)
    const ts = tarefas.filter((t) => filtroV(mapa.get(t.lead_id)))
    const ls = (leads ?? []).filter((l) => filtroV(l) && l.status === 'aberto')
    const em7 = new Date(fimDoDia().getTime() + 7 * 86400000)
    return {
      vencidos: ts.filter((t) => new Date(t.agendada_para!) < agora),
      hoje: ts.filter((t) => { const d = new Date(t.agendada_para!); return d >= agora && d <= fimDoDia() }),
      proximos: ts.filter((t) => { const d = new Date(t.agendada_para!); return d > fimDoDia() && d <= em7 }),
      sem_contato: ls.filter((l) => l.etapa === 1),
      sem_tarefa: ls.filter((l) => !proximas.get(l.id)),
      parados: ls.filter((l) => alertasDoLead(l, proximas.get(l.id)).parado),
    }
  }, [tarefas, leads, mapa, proximas, vendedor])

  if (erro) return <div className="erro-box">{erro}</div>
  if (!leads) return <div className="carregando">Carregando…</div>

  const abas: [Secao, string, boolean][] = [
    ['vencidos', 'Follow-ups vencidos', true],
    ['hoje', 'Hoje', false],
    ['proximos', 'Próximos 7 dias', false],
    ['sem_contato', 'Sem primeiro atendimento', true],
    ['sem_tarefa', 'Sem próxima atividade', true],
    ['parados', 'Precisam de ação', true],
  ]

  const linhaTarefa = (t: Atividade) => {
    const l = mapa.get(t.lead_id)!
    const zap = linkWhatsApp(l.whatsapp || l.telefone)
    const vencida = new Date(t.agendada_para!) < new Date()
    return (
      <tr key={t.id} className="clica" onClick={() => nav(`/leads/${l.id}`)}>
        <td style={vencida ? { color: 'var(--vermelho)', fontWeight: 600 } : undefined}>{fmtDataHora(t.agendada_para)}<div className="sub" style={{ marginTop: 0 }}>{tempoRelativo(t.agendada_para)}</div></td>
        <td>{TIPOS_ATIVIDADE[t.tipo]}</td>
        <td>{t.descricao}</td>
        <td><b>{l.nome}</b><div className="sub" style={{ marginTop: 0 }}>{l.empresa}</div></td>
        <td>{etapaDoLead(l).nome}</td>
        {ehGestao && <td>{nomeUsuario(l.vendedor_id)}</td>}
        <td onClick={(e) => e.stopPropagation()} style={{ whiteSpace: 'nowrap' }}>
          {zap && <a className="btn peq zap" href={zap} target="_blank" rel="noopener" title="WhatsApp"><MessageCircle size={14} /></a>}{' '}
          <button className="btn peq" onClick={() => setConcluir(t)}><Check size={14} /> Concluir</button>
        </td>
      </tr>
    )
  }

  const linhaLead = (l: Lead) => {
    const p = proximas.get(l.id)
    return (
      <tr key={l.id} className="clica" onClick={() => nav(`/leads/${l.id}`)}>
        <td><b>{l.nome}</b><div className="sub" style={{ marginTop: 0 }}>{l.empresa}</div></td>
        <td>{l.whatsapp || l.telefone || '—'}</td>
        <td>{etapaDoLead(l).nome}<div className="sub" style={{ marginTop: 0 }}>na etapa {tempoRelativo(l.etapa_desde)}</div>{alertasDoLead(l, p).parado && l.etapa && <span className="tag laranja" style={{ marginTop: 4 }}>{etapa(l.etapa).alerta}</span>}</td>
        <td>{tempoRelativo(l.ultimo_contato)}</td>
        <td>{p ? fmtDataHora(p.agendada_para) : '—'}</td>
        {ehGestao && <td>{nomeUsuario(l.vendedor_id)}</td>}
      </tr>
    )
  }

  const ehTarefas = secao === 'vencidos' || secao === 'hoje' || secao === 'proximos'
  const lista = dados[secao]

  return (
    <>
      <div className="cabecalho">
        <div style={{ marginRight: 'auto' }}>
          <h1>Follow-ups e alertas</h1>
          <div className="sub">{ehGestao ? 'Toda a equipe' : `Agenda de ${perfil?.nome}`}</div>
        </div>
        {ehGestao && (
          <select className="inp" style={{ width: 'auto' }} value={vendedor} onChange={(e) => setVendedor(e.target.value)}>
            <option value="">Todos os vendedores</option>
            {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </select>
        )}
      </div>

      <div className="kpis" style={{ marginBottom: 16 }}>
        {abas.map(([k, t, alerta]) => (
          <button key={k} className={`card kpi ${alerta && dados[k].length > 0 ? 'alerta' : ''}`} style={{ textAlign: 'left', cursor: 'pointer', outline: secao === k ? '2px solid var(--verde-2)' : undefined }} onClick={() => setSecao(k)}>
            <small>{t}</small>
            <b>{dados[k].length}</b>
          </button>
        ))}
      </div>

      <div className="card">
        {lista.length === 0 ? <div className="vazio">Nada por aqui. 👍</div> : (
          <div className="tabela-wrap">
            <table className="tabela">
              <thead>
                {ehTarefas
                  ? <tr><th>Quando</th><th>Tipo</th><th>Descrição</th><th>Cliente</th><th>Etapa</th>{ehGestao && <th>Vendedor</th>}<th></th></tr>
                  : <tr><th>Cliente</th><th>Telefone</th><th>Etapa</th><th>Último contato</th><th>Próxima atividade</th>{ehGestao && <th>Vendedor</th>}</tr>}
              </thead>
              <tbody>{ehTarefas ? (lista as Atividade[]).map(linhaTarefa) : (lista as Lead[]).map(linhaLead)}</tbody>
            </table>
          </div>
        )}
      </div>
      {concluir && <ConcluirTarefa tarefa={concluir} aoFechar={() => setConcluir(null)} aoSalvar={() => { setConcluir(null); carregar() }} />}
    </>
  )
}

