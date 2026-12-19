import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Download, Plus } from 'lucide-react'
import Filtros, { aplicarFiltros, type ValoresFiltro } from '../components/Filtros'
import LeadForm from '../components/LeadForm'
import { useNomeUsuario } from '../lib/auth'
import { alertasDoLead, carregarLeads, carregarTarefasPendentes, proximasPorLead } from '../lib/data'
import { CLASSIFICACOES, etapa } from '../lib/funil'
import { fmtData, fmtDataHora, fmtMoeda } from '../lib/format'
import { exportarExcel } from '../lib/excel'
import { mensagemErro } from '../lib/supabase'
import type { Atividade, Lead } from '../lib/types'

const POR_PAGINA = 50

export default function Leads() {
  const [params] = useSearchParams()
  const [leads, setLeads] = useState<Lead[] | null>(null)
  const [tarefas, setTarefas] = useState<Atividade[]>([])
  const [erro, setErro] = useState('')
  const [filtros, setFiltros] = useState<ValoresFiltro>(() => ({ etapa: params.get('etapa') ?? undefined }))
  const [pagina, setPagina] = useState(0)
  const [novo, setNovo] = useState(false)
  const nav = useNavigate()
  const nomeUsuario = useNomeUsuario()

  useEffect(() => {
    Promise.all([carregarLeads(), carregarTarefasPendentes()])
      .then(([l, t]) => { setLeads(l); setTarefas(t) })
      .catch((e) => setErro(mensagemErro(e)))
  }, [])

  const proximas = useMemo(() => proximasPorLead(tarefas), [tarefas])
  const filtrados = useMemo(() => aplicarFiltros(leads ?? [], filtros), [leads, filtros])
  useEffect(() => setPagina(0), [filtros])

  function exportar() {
    exportarExcel(`leads-rhino-${new Date().toISOString().slice(0, 10)}`, [{
      nome: 'Leads',
      linhas: filtrados.map((l) => ({
        Nome: l.nome, Empresa: l.empresa, WhatsApp: l.whatsapp || l.telefone, 'E-mail': l.email, Cidade: l.cidade, Estado: l.estado,
        Setor: l.setor, Origem: l.origem, Máquinas: l.maquina_interesse, 'Valor total': l.valor_estimado,
        Etapa: etapa(l.etapa).nome, Vendedor: nomeUsuario(l.vendedor_id), Classificação: l.classificacao ? CLASSIFICACOES[l.classificacao].label : '',
        Entrada: fmtData(l.created_at), 'Último contato': fmtDataHora(l.ultimo_contato), 'Próxima atividade': fmtDataHora(proximas.get(l.id)?.agendada_para),
        'Motivo de perda': l.justificativa_perda, 'Motivo da espera': l.motivo_espera,
      })),
    }])
  }

  if (erro) return <div className="erro-box">{erro}</div>
  if (!leads) return <div className="carregando">Carregando leads…</div>
  const pag = filtrados.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA)
  const paginas = Math.ceil(filtrados.length / POR_PAGINA)

  return (
    <>
      <div className="cabecalho">
        <div style={{ marginRight: 'auto' }}>
          <h1>Leads</h1>
          <div className="sub">{filtrados.length} de {leads.length} leads</div>
        </div>
        <button className="btn" onClick={exportar}><Download size={16} /> Exportar Excel</button>
        <button className="btn pri" onClick={() => setNovo(true)}><Plus size={16} /> Novo lead</button>
      </div>
      <Filtros valores={filtros} mudar={setFiltros} campos={['busca', 'de', 'ate', 'vendedor', 'produto', 'origem', 'etapa']} />
      <div className="card">
        {filtrados.length === 0 ? <div className="vazio">Nenhum lead encontrado. {leads.length === 0 && 'Cadastre o primeiro lead no botão “Novo lead”.'}</div> : (
          <div className="tabela-wrap">
            <table className="tabela">
              <thead>
                <tr><th>Cliente</th><th>Telefone</th><th>Etapa</th><th>Máquinas</th><th className="num">Valor</th><th>Vendedor</th><th>Entrada</th><th>Próxima atividade</th><th></th></tr>
              </thead>
              <tbody>
                {pag.map((l) => {
                  const p = proximas.get(l.id)
                  const a = alertasDoLead(l, p)
                  const e = etapa(l.etapa)
                  return (
                    <tr key={l.id} className="clica" onClick={() => nav(`/leads/${l.id}`)}>
                      <td><b>{l.nome}</b><div className="sub" style={{ marginTop: 0 }}>{l.empresa}</div></td>
                      <td>{l.whatsapp || l.telefone || '—'}</td>
                      <td><span className="tag"><span className="ponto" style={{ background: e.cor }} />{e.nome}</span></td>
                      <td>{l.maquina_interesse ? l.maquina_interesse.split('; ').join(', ') : '—'}</td>
                      <td className="num">{fmtMoeda(l.valor_estimado)}</td>
                      <td>{nomeUsuario(l.vendedor_id)}</td>
                      <td>{fmtData(l.created_at)}</td>
                      <td style={a.followupVencido ? { color: 'var(--vermelho)', fontWeight: 600 } : undefined}>{p ? fmtDataHora(p.agendada_para) : '—'}</td>
                      <td>
                        {a.followupVencido && <span className="tag vermelho">Vencido</span>}
                        {a.parado && <span className="tag laranja">{etapa(l.etapa).alerta}</span>}
                        {!a.followupVencido && a.semProximaAtividade && <span className="tag amarelo">Sem tarefa</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {paginas > 1 && (
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 12, alignItems: 'center' }}>
          <button className="btn peq" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}>Anterior</button>
          <span className="sub" style={{ marginTop: 0 }}>Página {pagina + 1} de {paginas}</span>
          <button className="btn peq" disabled={pagina >= paginas - 1} onClick={() => setPagina(pagina + 1)}>Próxima</button>
        </div>
      )}
      {novo && <LeadForm aoFechar={() => setNovo(false)} aoSalvar={(id) => nav(`/leads/${id}`)} />}
    </>
  )
}
