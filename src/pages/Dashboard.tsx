import { useEffect, useMemo, useRef, useState } from 'react'
import { FileDown } from 'lucide-react'
import { exportarElementoPDF } from '../lib/pdf'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Filtros, { aplicarFiltros, descreverFiltros, type ValoresFiltro } from '../components/Filtros'
import { useAuth, useNomeUsuario } from '../lib/auth'
import { alertasDoLead, carregarLeads, carregarPropostas, carregarTarefasPendentes, proximasPorLead } from '../lib/data'
import { ETAPAS, maquinasDoLead } from '../lib/funil'
import { fmtMoeda, fmtNum, fmtPct } from '../lib/format'
import { mensagemErro } from '../lib/supabase'
import type { Atividade, Lead, Proposta } from '../lib/types'

const hoje = () => new Date().toLocaleDateString('sv-SE')
const inicioMes = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toLocaleDateString('sv-SE') }

export default function Dashboard() {
  const { perfil, ehGestao } = useAuth()
  const nomeUsuario = useNomeUsuario()
  const area = useRef<HTMLDivElement>(null)
  const [gerando, setGerando] = useState(false)

  async function pdf() {
    if (!area.current) return
    setGerando(true)
    try {
      await exportarElementoPDF(area.current, 'Dashboard comercial', `${ehGestao ? 'Toda a equipe' : `Vendedor: ${perfil?.nome}`} · ${descreverFiltros(filtros, nomeUsuario)}`)
    } catch (e) {
      setErro(`Não foi possível gerar o PDF: ${mensagemErro(e)}`)
    } finally {
      setGerando(false)
    }
  }
  const [leads, setLeads] = useState<Lead[] | null>(null)
  const [tarefas, setTarefas] = useState<Atividade[]>([])
  const [propostas, setPropostas] = useState<Proposta[]>([])
  const [erro, setErro] = useState('')
  const [filtros, setFiltros] = useState<ValoresFiltro>({ de: inicioMes(), ate: hoje() })

  useEffect(() => {
    Promise.all([carregarLeads(), carregarTarefasPendentes(), carregarPropostas()])
      .then(([l, t, p]) => { setLeads(l); setTarefas(t); setPropostas(p) })
      .catch((e) => setErro(mensagemErro(e)))
  }, [])

  const k = useMemo(() => {
    if (!leads) return null
    const semPeriodo = { ...filtros, de: undefined, ate: undefined }
    const doPeriodo = aplicarFiltros(leads, filtros)           // leads recebidos no período
    const atuais = aplicarFiltros(leads, semPeriodo)            // situação atual (sem filtro de data)
    const de = filtros.de ? new Date(filtros.de + 'T00:00:00') : null
    const ate = filtros.ate ? new Date(filtros.ate + 'T23:59:59') : null
    const noPeriodo = (d: string | null) => !!d && (!de || new Date(d) >= de) && (!ate || new Date(d) <= ate)
    const proximas = proximasPorLead(tarefas)
    const comProposta = new Set(propostas.map((p) => p.lead_id))
    const vendas = atuais.filter((l) => l.status === 'ganho' && noPeriodo(l.fechado_em))
    const vendasCoorte = doPeriodo.filter((l) => l.status === 'ganho').length
    const abertos = atuais.filter((l) => l.status === 'aberto')
    return {
      total: doPeriodo.length,
      emAtendimento: doPeriodo.filter((l) => l.status === 'aberto' && l.etapa !== 1).length,
      qualificados: doPeriodo.filter((l) => l.etapa ? [3, 4, 5, 6, 7].includes(l.etapa) : l.status !== 'perdido').length,
      desqualificados: doPeriodo.filter((l) => l.status === 'perdido').length,
      propostas: doPeriodo.filter((l) => comProposta.has(l.id)).length,
      vendas: vendas.length,
      conversao: doPeriodo.length ? vendasCoorte / doPeriodo.length : 0,
      valorAberto: abertos.reduce((s, l) => s + Number(l.valor_estimado || 0), 0),
      valorVendido: vendas.reduce((s, l) => s + Number(l.valor_estimado || 0), 0),
      semAtendimento: atuais.filter((l) => l.etapa === 1).length,
      retornoAtrasado: atuais.filter((l) => alertasDoLead(l, proximas.get(l.id)).followupVencido).length,
      porEtapa: ETAPAS.map((e) => ({ nome: `${e.id}. ${e.nome}`, qtd: doPeriodo.filter((l) => l.etapa === e.id).length, cor: e.cor })),
      porOrigem: agrupar(doPeriodo, (l) => l.origem || 'Não informada'),
      porProduto: agruparMaquinas(doPeriodo),
    }
  }, [leads, tarefas, propostas, filtros])

  if (erro) return <div className="erro-box">{erro}</div>
  if (!k) return <div className="carregando">Carregando indicadores…</div>

  return (
    <>
      <div className="cabecalho">
        <div style={{ marginRight: 'auto' }}>
          <h1>Olá, {perfil?.nome?.split(' ')[0]}</h1>
          <div className="sub">{ehGestao ? 'Indicadores de toda a equipe comercial' : 'Seus indicadores'}</div>
        </div>
        <button className="btn" onClick={pdf} disabled={gerando}><FileDown size={16} /> {gerando ? 'Gerando PDF…' : 'Exportar PDF'}</button>
        <Link className="btn pri" to="/funil">Abrir funil</Link>
      </div>
      <Filtros valores={filtros} mudar={setFiltros} campos={['de', 'ate', 'vendedor', 'produto', 'origem', 'etapa']} />

      <div ref={area} className="area-pdf">
      <div className="kpis" style={{ marginBottom: 16 }}>
        <Kpi t="Leads recebidos" v={fmtNum(k.total)} />
        <Kpi t="Em atendimento" v={fmtNum(k.emAtendimento)} />
        <Kpi t="Qualificados" v={fmtNum(k.qualificados)} />
        <Kpi t="Desqualificados" v={fmtNum(k.desqualificados)} />
        <Kpi t="Com proposta enviada" v={fmtNum(k.propostas)} />
        <Kpi t="Vendas fechadas" v={fmtNum(k.vendas)} destaque />
        <Kpi t="Taxa de conversão" v={fmtPct(k.conversao)} />
        <Kpi t="Em aberto (valor)" v={fmtMoeda(k.valorAberto)} />
        <Kpi t="Vendido (valor)" v={fmtMoeda(k.valorVendido)} destaque />
        <Kpi t="Sem atendimento" v={fmtNum(k.semAtendimento)} alerta={k.semAtendimento > 0} link="/agenda" />
        <Kpi t="Retorno atrasado" v={fmtNum(k.retornoAtrasado)} alerta={k.retornoAtrasado > 0} link="/agenda" />
      </div>

      <div className="grid g2">
        <div className="card card-pad">
          <h2>Leads por etapa do funil</h2>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={k.porEtapa} layout="vertical" margin={{ left: 20, right: 20 }}>
              <CartesianGrid horizontal={false} stroke="#eef1ef" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
              <YAxis type="category" dataKey="nome" width={130} tick={{ fontSize: 12 }} />
              <Tooltip formatter={(v) => [v, 'Leads']} />
              <Bar dataKey="qtd" radius={[0, 4, 4, 0]}>{k.porEtapa.map((e) => <Cell key={e.nome} fill={e.cor} />)}</Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card card-pad">
          <h2>Leads por origem</h2>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={k.porOrigem} margin={{ right: 10 }}>
              <CartesianGrid vertical={false} stroke="#eef1ef" />
              <XAxis dataKey="nome" tick={{ fontSize: 11 }} interval={0} angle={-20} textAnchor="end" height={60} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip formatter={(v) => [v, 'Leads']} />
              <Bar dataKey="qtd" fill="#0f7a43" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card card-pad">
          <h2>Máquinas mais procuradas</h2>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={k.porProduto} margin={{ right: 10 }}>
              <CartesianGrid vertical={false} stroke="#eef1ef" />
              <XAxis dataKey="nome" tick={{ fontSize: 11 }} interval={0} angle={-20} textAnchor="end" height={70} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip formatter={(v) => [v, 'Leads']} />
              <Bar dataKey="qtd" fill="#c9a000" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card card-pad">
          <h2>Como ler os números</h2>
          <ul className="sub" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.7 }}>
            <li>Leads, atendimento, qualificados, desqualificados e propostas: leads <b>recebidos no período</b>.</li>
            <li>Vendas e valor vendido: negócios <b>fechados no período</b>.</li>
            <li>Conversão: dos leads recebidos no período, quantos já viraram venda.</li>
            <li>Valor em aberto, sem atendimento e retorno atrasado: <b>situação de agora</b>.</li>
          </ul>
        </div>
      </div>
      </div>
    </>
  )
}

function agrupar(leads: Lead[], chave: (l: Lead) => string) {
  const m = new Map<string, number>()
  for (const l of leads) m.set(chave(l), (m.get(chave(l)) ?? 0) + 1)
  return [...m.entries()].map(([nome, qtd]) => ({ nome, qtd })).sort((a, b) => b.qtd - a.qtd)
}

function agruparMaquinas(leads: Lead[]) {
  const m = new Map<string, number>()
  for (const l of leads) for (const q of maquinasDoLead(l.maquina_interesse)) m.set(q, (m.get(q) ?? 0) + 1)
  return [...m.entries()].map(([nome, qtd]) => ({ nome, qtd })).sort((a, b) => b.qtd - a.qtd).slice(0, 10)
}

function Kpi({ t, v, alerta, destaque, link }: { t: string; v: string; alerta?: boolean; destaque?: boolean; link?: string }) {
  const c = (
    <div className={`card kpi ${alerta ? 'alerta' : ''} ${destaque ? 'destaque' : ''}`}>
      <small>{t}</small>
      <b>{v}</b>
    </div>
  )
  return link ? <Link to={link} style={{ textDecoration: 'none', color: 'inherit' }}>{c}</Link> : c
}
