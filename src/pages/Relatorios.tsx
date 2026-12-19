import { useEffect, useMemo, useState } from 'react'
import { Download, FileDown } from 'lucide-react'
import { exportarTabelasPDF } from '../lib/pdf'
import Filtros, { aplicarFiltros, descreverFiltros, type ValoresFiltro } from '../components/Filtros'
import { useAuth, useNomeUsuario } from '../lib/auth'
import { carregarHistorico, carregarLeads } from '../lib/data'
import { ETAPAS, JUSTIFICATIVAS, maquinasDoLead, prazoEstourado } from '../lib/funil'
import { fmtMoeda, fmtPct } from '../lib/format'
import { exportarExcel } from '../lib/excel'
import { mensagemErro } from '../lib/supabase'
import type { HistoricoEtapa, Lead } from '../lib/types'

type Linha = Record<string, string | number>
interface Relatorio { id: string; titulo: string; colunas: string[]; linhas: Linha[]; formatos?: Record<string, 'moeda' | 'pct' | 'dias'> }

const dias = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 86400000

export default function Relatorios() {
  const { usuarios } = useAuth()
  const [leads, setLeads] = useState<Lead[] | null>(null)
  const [hist, setHist] = useState<HistoricoEtapa[]>([])
  const [erro, setErro] = useState('')
  const [filtros, setFiltros] = useState<ValoresFiltro>({})
  const [gerando, setGerando] = useState(false)
  const nomeUsuario = useNomeUsuario()

  useEffect(() => {
    Promise.all([carregarLeads(), carregarHistorico()])
      .then(([l, h]) => { setLeads(l); setHist(h) })
      .catch((e) => setErro(mensagemErro(e)))
  }, [])

  const relatorios = useMemo<Relatorio[]>(() => {
    if (!leads) return []
    const ls = aplicarFiltros(leads, filtros)
    const ganhos = ls.filter((l) => l.status === 'ganho')
    const conv = (n: number, d: number) => (d ? n / d : 0)
    const tempoMedio = (g: Lead[]) => (g.length ? g.reduce((s, l) => s + dias(l.created_at, l.fechado_em ?? l.updated_at), 0) / g.length : 0)

    // Maior etapa do caminho principal que cada lead já alcançou
    const maxEtapa = new Map<string, number>()
    for (const h of hist) if (h.para && h.para <= 6) maxEtapa.set(h.lead_id, Math.max(maxEtapa.get(h.lead_id) ?? 1, h.para))
    for (const l of ls) if (l.etapa && l.etapa <= 6) maxEtapa.set(l.id, Math.max(maxEtapa.get(l.id) ?? 1, l.etapa))
    const alcancou = (n: number) => ls.filter((l) => l.etapa && (maxEtapa.get(l.id) ?? 1) >= n).length

    const porVendedor: Linha[] = usuarios.map((u) => {
      const d = ls.filter((l) => l.vendedor_id === u.id)
      const g = d.filter((l) => l.status === 'ganho')
      return {
        Vendedor: u.nome, Leads: d.length, 'Em aberto': d.filter((l) => l.status === 'aberto').length, Vendas: g.length,
        Desqualificados: d.filter((l) => l.status === 'perdido').length, Conversão: conv(g.length, d.length),
        'Valor vendido': g.reduce((s, l) => s + Number(l.valor_estimado || 0), 0), 'Tempo médio de fechamento': tempoMedio(g),
      }
    }).filter((r) => (r.Leads as number) > 0)

    const etapasConv: Linha[] = ETAPAS.filter((e) => e.id >= 2 && e.id <= 6).map((e) => ({
      Passagem: `${ETAPAS[e.id - 2].nome} → ${e.nome}`, 'Chegaram na anterior': alcancou(e.id - 1), Avançaram: alcancou(e.id), Conversão: conv(alcancou(e.id), alcancou(e.id - 1)),
    }))

    const perdidos = ls.filter((l) => l.status === 'perdido')
    const motivos: Linha[] = JUSTIFICATIVAS.map(([j]) => ({ Motivo: j, Quantidade: perdidos.filter((l) => l.justificativa_perda === j).length, '% das perdas': conv(perdidos.filter((l) => l.justificativa_perda === j).length, perdidos.length) }))
      .filter((r) => (r.Quantidade as number) > 0).sort((a, b) => (b.Quantidade as number) - (a.Quantidade as number))

    const agrupa = (chave: (l: Lead) => string, rotulo: string): Linha[] => {
      const m = new Map<string, Lead[]>()
      for (const l of ls) m.set(chave(l), [...(m.get(chave(l)) ?? []), l])
      return [...m.entries()].map(([k, d]) => {
        const g = d.filter((l) => l.status === 'ganho')
        return { [rotulo]: k, Leads: d.length, Vendas: g.length, Conversão: conv(g.length, d.length), 'Valor vendido': g.reduce((s, l) => s + Number(l.valor_estimado || 0), 0) }
      }).sort((a, b) => (b.Leads as number) - (a.Leads as number))
    }

    const porMaquina: Linha[] = (() => {
      const m = new Map<string, Lead[]>()
      for (const l of ls) for (const q of maquinasDoLead(l.maquina_interesse)) m.set(q, [...(m.get(q) ?? []), l])
      return [...m.entries()].map(([k, d]) => {
        const g = d.filter((l) => l.status === 'ganho')
        return { Máquina: k, Leads: d.length, Vendas: g.length, Conversão: conv(g.length, d.length) }
      }).sort((a, b) => (b.Leads as number) - (a.Leads as number))
    })()

    const meses = new Map<string, { leads: number; vendas: number; valor: number }>()
    const chaveMes = (d: string) => d.slice(0, 7)
    for (const l of ls) {
      const m = meses.get(chaveMes(l.created_at)) ?? { leads: 0, vendas: 0, valor: 0 }
      m.leads++
      meses.set(chaveMes(l.created_at), m)
    }
    for (const l of ganhos) if (l.fechado_em) {
      const m = meses.get(chaveMes(l.fechado_em)) ?? { leads: 0, vendas: 0, valor: 0 }
      m.vendas++
      m.valor += Number(l.valor_estimado || 0)
      meses.set(chaveMes(l.fechado_em), m)
    }
    const periodo: Linha[] = [...meses.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([k, v]) => ({
      Mês: `${k.slice(5)}/${k.slice(0, 4)}`, 'Leads recebidos': v.leads, 'Vendas fechadas': v.vendas, 'Valor vendido': v.valor,
    }))

    const parados: Linha[] = ETAPAS.filter((e) => e.prazoHoras !== null).map((e) => {
      const d = ls.filter((l) => l.etapa === e.id)
      const p = d.filter((l) => prazoEstourado(l))
      return { Etapa: e.nome, 'Alerta após': e.prazoTexto, 'Ação esperada': e.alerta ?? '', 'Negócios na etapa': d.length, 'Parados além do prazo': p.length, 'Valor parado': p.reduce((s, l) => s + Number(l.valor_estimado || 0), 0) }
    })

    const lista: Relatorio[] = [
      { id: 'vend', titulo: 'Desempenho por vendedor', colunas: ['Vendedor', 'Leads', 'Em aberto', 'Vendas', 'Desqualificados', 'Conversão', 'Valor vendido', 'Tempo médio de fechamento'], linhas: porVendedor, formatos: { Conversão: 'pct', 'Valor vendido': 'moeda', 'Tempo médio de fechamento': 'dias' } },
      { id: 'etapas', titulo: 'Conversão entre as etapas do funil', colunas: ['Passagem', 'Chegaram na anterior', 'Avançaram', 'Conversão'], linhas: etapasConv, formatos: { Conversão: 'pct' } },
      { id: 'tempo', titulo: 'Tempo médio de fechamento', colunas: ['Vendas', 'Tempo médio de fechamento'], linhas: [{ Vendas: ganhos.length, 'Tempo médio de fechamento': tempoMedio(ganhos) }], formatos: { 'Tempo médio de fechamento': 'dias' } },
      { id: 'perda', titulo: 'Motivos de perda', colunas: ['Motivo', 'Quantidade', '% das perdas'], linhas: motivos, formatos: { '% das perdas': 'pct' } },
      { id: 'prod', titulo: 'Máquinas mais procuradas', colunas: ['Máquina', 'Leads', 'Vendas', 'Conversão'], linhas: porMaquina, formatos: { Conversão: 'pct' } },
      { id: 'orig', titulo: 'Origem dos leads e conversão', colunas: ['Origem', 'Leads', 'Vendas', 'Conversão', 'Valor vendido'], linhas: agrupa((l) => l.origem || 'Não informada', 'Origem').sort((a, b) => (b.Conversão as number) - (a.Conversão as number)), formatos: { Conversão: 'pct', 'Valor vendido': 'moeda' } },
      { id: 'mes', titulo: 'Desempenho por período (mês)', colunas: ['Mês', 'Leads recebidos', 'Vendas fechadas', 'Valor vendido'], linhas: periodo, formatos: { 'Valor vendido': 'moeda' } },
      { id: 'parados', titulo: 'Oportunidades paradas em cada etapa', colunas: ['Etapa', 'Alerta após', 'Ação esperada', 'Negócios na etapa', 'Parados além do prazo', 'Valor parado'], linhas: parados, formatos: { 'Valor parado': 'moeda' } },
    ]
    return lista
  }, [leads, hist, filtros, usuarios])

  function formatar(r: Relatorio, c: string, v: string | number) {
    const f = r.formatos?.[c]
    if (typeof v !== 'number') return v
    if (f === 'moeda') return fmtMoeda(v)
    if (f === 'pct') return fmtPct(v)
    if (f === 'dias') return `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} dias`
    return v.toLocaleString('pt-BR')
  }

  async function pdf(lista: Relatorio[], titulo: string) {
    setGerando(true)
    try {
      await exportarTabelasPDF(titulo, `Filtros: ${descreverFiltros(filtros, nomeUsuario)} · O período considera a data de entrada do lead.`,
        lista.map((r) => ({ titulo: r.titulo, colunas: r.colunas, linhas: r.linhas.map((l) => r.colunas.map((c) => formatar(r, c, l[c]) ?? '')) })))
    } catch (e) {
      setErro(`Não foi possível gerar o PDF: ${mensagemErro(e)}`)
    } finally {
      setGerando(false)
    }
  }
  const pdfTudo = () => pdf(relatorios, 'Relatórios gerenciais')

  function paraExcel(r: Relatorio) {
    return {
      nome: r.titulo,
      linhas: r.linhas.map((l) => Object.fromEntries(r.colunas.map((c) => {
        const v = l[c]
        const f = r.formatos?.[c]
        return [c + (f === 'pct' ? ' (%)' : f === 'dias' ? ' (dias)' : ''), typeof v === 'number' && f === 'pct' ? Math.round(v * 1000) / 10 : typeof v === 'number' && f === 'dias' ? Math.round(v * 10) / 10 : v]
      }))),
    }
  }

  if (erro) return <div className="erro-box">{erro}</div>
  if (!leads) return <div className="carregando">Carregando relatórios…</div>

  return (
    <>
      <div className="cabecalho">
        <div style={{ marginRight: 'auto' }}>
          <h1>Relatórios gerenciais</h1>
          <div className="sub">O filtro de período considera a data de entrada do lead.</div>
        </div>
        <button className="btn" disabled={gerando} onClick={pdfTudo}><FileDown size={16} /> {gerando ? 'Gerando PDF…' : 'Exportar tudo em PDF'}</button>
        <button className="btn pri" onClick={() => exportarExcel(`relatorios-rhino-${new Date().toLocaleDateString('sv-SE')}`, relatorios.map(paraExcel))}>
          <Download size={16} /> Exportar tudo para Excel
        </button>
      </div>
      <Filtros valores={filtros} mudar={setFiltros} campos={['de', 'ate', 'vendedor', 'produto', 'origem']} />
      <div className="grid">
        {relatorios.map((r) => (
          <div key={r.id} className="card card-pad">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <h2 style={{ margin: 0, flex: 1 }}>{r.titulo}</h2>
              <button className="btn peq" onClick={() => pdf([r], r.titulo)}><FileDown size={14} /> PDF</button>
              <button className="btn peq" onClick={() => exportarExcel(r.titulo, [paraExcel(r)])}><Download size={14} /> Excel</button>
            </div>
            {r.linhas.length === 0 ? <div className="vazio">Sem dados no filtro atual.</div> : (
              <div className="tabela-wrap">
                <table className="tabela">
                  <thead><tr>{r.colunas.map((c, i) => <th key={c} className={i > 0 ? 'num' : ''}>{c}</th>)}</tr></thead>
                  <tbody>
                    {r.linhas.map((l, k) => (
                      <tr key={k}>{r.colunas.map((c, i) => <td key={c} className={i > 0 ? 'num' : ''}>{formatar(r, c, l[c])}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  )
}
