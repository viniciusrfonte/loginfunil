import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { DndContext, DragOverlay, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core'
import { Columns3, Download, List, Plus } from 'lucide-react'
import Cartao from '../components/Cartao'
import FilterBar from '../components/filtros/FilterBar'
import LeadForm from '../components/LeadForm'
import MoverEtapa from '../components/MoverEtapa'
import MoverEtapaLivre from '../components/MoverEtapaLivre'
import { useAuth, useNomeUsuario } from '../lib/auth'
import { alertasDoLead } from '../lib/data'
import { movimentoPermitido } from '../lib/funil'
import { FUNIL_PADRAO_ID, useFunis, type Coluna } from '../lib/funis'
import {
  FILTROS_PADRAO, getDeals, getResumo, gravarLocal, lerDaUrl, lerLocal, paraUrl, rotuloQualificacao,
  type DealFilters, type ResumoColuna,
} from '../lib/filtros'
import { fmtData, fmtDataHora, fmtMoeda } from '../lib/format'
import { exportarExcel } from '../lib/excel'
import { mensagemErro } from '../lib/supabase'
import type { Lead } from '../lib/types'

const POR_COLUNA = 30
const POR_PAGINA = 50

export default function Negociacoes() {
  const { perfil } = useAuth()
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const { colunasDe, funis, carregado } = useFunis()
  const [filtros, setFiltros] = useState<DealFilters>(() => lerDaUrl(params) ?? lerLocal(perfil!.id) ?? FILTROS_PADRAO)
  const [salvoId, setSalvoId] = useState<string | null>(null)
  const [resumo, setResumo] = useState<Map<string, ResumoColuna> | null>(null)
  const [versao, setVersao] = useState(0)
  const [erro, setErro] = useState('')
  const [novo, setNovo] = useState(false)
  const visao = params.get('visao') === 'lista' ? 'lista' : 'kanban'

  // Funil escolhido pode ter sido desativado
  useEffect(() => {
    if (carregado && !funis.some((f) => f.id === filtros.funil_id && f.ativo)) setFiltros((f) => ({ ...f, funil_id: FUNIL_PADRAO_ID }))
  }, [carregado, funis, filtros.funil_id])

  // Guarda os filtros na URL e no navegador
  useEffect(() => {
    const p = new URLSearchParams(params)
    const t = paraUrl(filtros)
    if (t === '{}') p.delete('f'); else p.set('f', t)
    if (p.toString() !== params.toString()) setParams(p, { replace: true })
    gravarLocal(perfil!.id, filtros)
  }, [filtros]) // eslint-disable-line react-hooks/exhaustive-deps

  const recarregar = useCallback(() => setVersao((v) => v + 1), [])

  useEffect(() => {
    let ativo = true
    setResumo(null)
    getResumo(filtros).then((r) => ativo && setResumo(r)).catch((e) => ativo && setErro(mensagemErro(e)))
    return () => { ativo = false }
  }, [filtros, versao])

  const total = resumo ? [...resumo.values()].reduce((s, r) => s + r.quantidade, 0) : null
  const colunas = colunasDe(filtros.funil_id)

  function trocarVisao(v: 'kanban' | 'lista') {
    const p = new URLSearchParams(params)
    if (v === 'lista') p.set('visao', 'lista'); else p.delete('visao')
    setParams(p, { replace: true })
  }

  return (
    <>
      <div className="cabecalho">
        <h1 style={{ marginRight: 0 }}>Negociações</h1>
        <div className="alternar">
          <button className={visao === 'kanban' ? 'on' : ''} onClick={() => trocarVisao('kanban')} title="Kanban"><Columns3 size={16} /></button>
          <button className={visao === 'lista' ? 'on' : ''} onClick={() => trocarVisao('lista')} title="Lista"><List size={16} /></button>
        </div>
        <span style={{ marginRight: 'auto' }} />
        <button className="btn pri" onClick={() => setNovo(true)}><Plus size={16} /> Criar</button>
      </div>

      <FilterBar filtros={filtros} total={total} mudar={setFiltros} salvoId={salvoId} setSalvoId={setSalvoId} />
      {erro && <div className="erro-box" style={{ marginBottom: 12 }}>{erro}</div>}

      {visao === 'kanban'
        ? <Kanban key={filtros.funil_id} filtros={filtros} colunas={colunas} resumo={resumo} versao={versao} recarregar={recarregar} />
        : <Lista filtros={filtros} total={total} versao={versao} />}

      {novo && <LeadForm funilId={filtros.funil_id} aoFechar={() => setNovo(false)} aoSalvar={(id) => { setNovo(false); nav(`/leads/${id}`) }} />}
    </>
  )
}

// =====================================================================
//  KANBAN
// =====================================================================
function Kanban({ filtros, colunas, resumo, versao, recarregar }: { filtros: DealFilters; colunas: Coluna[]; resumo: Map<string, ResumoColuna> | null; versao: number; recarregar: () => void }) {
  const [arrastando, setArrastando] = useState<Lead | null>(null)
  const [mover, setMover] = useState<{ lead: Lead; destino: Coluna } | null>(null)
  const nomeUsuario = useNomeUsuario()
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }))
  const chaveFiltros = JSON.stringify(filtros) + versao
  const padrao = filtros.funil_id === FUNIL_PADRAO_ID

  function fim(ev: DragEndEvent) {
    const lead = arrastando
    setArrastando(null)
    if (!lead || !ev.over) return
    const destino = colunas.find((c) => `col-${c.chave}` === ev.over!.id)
    const atual = lead.etapa ? String(lead.etapa) : lead.etapa_id
    if (!destino || destino.chave === atual) return
    if (lead.rd_id) return alert('Esta negociação foi copiada do RD Station. Mova-a no RD: a mudança aparece aqui na próxima conferência.')
    setMover({ lead, destino })
  }

  if (colunas.length === 0) return <div className="card vazio">Este funil ainda não tem etapas. Configure em Configurações → Funis.</div>

  return (
    <DndContext sensors={sensores} onDragStart={(ev: DragStartEvent) => setArrastando((ev.active.data.current as { lead: Lead }).lead)} onDragEnd={fim} onDragCancel={() => setArrastando(null)}>
      <div className="kanban">
        {colunas.map((c) => (
          <ColunaKanban key={c.chave + chaveFiltros} coluna={c} filtros={filtros} resumo={resumo?.get(c.chave)} arrastando={arrastando} padrao={padrao} nomeUsuario={nomeUsuario} />
        ))}
      </div>
      <DragOverlay>
        {arrastando && (
          <div className="cartao-overlay" style={{ width: 256 }}>
            <Cartao lead={arrastando} alertas={alertasDoLead(arrastando, undefined)} vendedor={nomeUsuario(arrastando.vendedor_id)} />
          </div>
        )}
      </DragOverlay>
      {mover && padrao && <MoverEtapa lead={mover.lead} destino={mover.destino.padrao!} aoFechar={() => setMover(null)} aoMover={() => { setMover(null); recarregar() }} />}
      {mover && !padrao && <MoverEtapaLivre lead={mover.lead} destino={mover.destino} aoFechar={() => setMover(null)} aoMover={() => { setMover(null); recarregar() }} />}
    </DndContext>
  )
}

function CartaoArrastavel({ lead, children }: { lead: Lead; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: lead.id, data: { lead }, disabled: lead.etapa === 6 })
  const nav = useNavigate()
  return (
    <div ref={setNodeRef} {...listeners} {...attributes} className={isDragging ? 'arrastando' : ''} onClick={() => nav(`/leads/${lead.id}`)}>
      {children}
    </div>
  )
}

/** Coluna com carregamento por partes (rolagem infinita). */
function ColunaKanban({ coluna, filtros, resumo, arrastando, padrao, nomeUsuario }: {
  coluna: Coluna; filtros: DealFilters; resumo?: ResumoColuna; arrastando: Lead | null; padrao: boolean; nomeUsuario: (id: string) => string
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `col-${coluna.chave}` })
  const [itens, setItens] = useState<Lead[]>([])
  const [carregando, setCarregando] = useState(false)
  const [fim, setFim] = useState(false)
  const sentinela = useRef<HTMLDivElement>(null)

  const carregarMais = useCallback(async () => {
    if (carregando || fim) return
    setCarregando(true)
    try {
      const novos = await getDeals(filtros, coluna.chave, POR_COLUNA, itens.length)
      setItens((x) => [...x, ...novos])
      if (novos.length < POR_COLUNA) setFim(true)
    } catch {
      setFim(true)
    } finally {
      setCarregando(false)
    }
  }, [carregando, fim, filtros, coluna.chave, itens.length])

  useEffect(() => {
    const el = sentinela.current
    if (!el) return
    const obs = new IntersectionObserver((e) => { if (e[0].isIntersecting) carregarMais() }, { rootMargin: '200px' })
    obs.observe(el)
    return () => obs.disconnect()
  }, [carregarMais])

  const bloqueada = !!arrastando && padrao && String(arrastando.etapa) !== coluna.chave && !movimentoPermitido(arrastando, coluna.padrao!)
  const qtd = resumo?.quantidade ?? 0

  return (
    <section ref={setNodeRef} className={`coluna ${coluna.saida ? 'saida' : ''} ${isOver && !bloqueada ? 'sobre' : ''} ${bloqueada ? 'bloqueada' : ''}`}>
      <div className="coluna-topo">
        <div className="linha">
          <span className="ponto" style={{ background: coluna.cor }} />
          <b>{coluna.nome} <span className="coluna-qtd">({qtd.toLocaleString('pt-BR')})</span></b>
        </div>
        <small className="coluna-valor">{fmtMoeda(resumo?.valor ?? 0).replace(/\s/g, ' ')}</small>
      </div>
      <div className="coluna-corpo">
        {itens.map((l) => (
          <CartaoArrastavel key={l.id} lead={l}>
            <Cartao lead={l} alertas={alertasDoLead(l, undefined)} vendedor={nomeUsuario(l.vendedor_id)} />
          </CartaoArrastavel>
        ))}
        {!fim && <div ref={sentinela} className="sentinela">{carregando ? 'Carregando…' : <button className="btn peq" onClick={carregarMais}>Carregar mais</button>}</div>}
        {fim && itens.length === 0 && <div className="vazio" style={{ padding: 16 }}>Nenhuma negociação</div>}
      </div>
    </section>
  )
}

// =====================================================================
//  LISTA
// =====================================================================
function Lista({ filtros, total, versao }: { filtros: DealFilters; total: number | null; versao: number }) {
  const nav = useNavigate()
  const nomeUsuario = useNomeUsuario()
  const { etapaDoLead } = useFunis()
  const [pagina, setPagina] = useState(0)
  const [itens, setItens] = useState<Lead[] | null>(null)
  const [exportando, setExportando] = useState(false)
  const chave = JSON.stringify(filtros)

  useEffect(() => setPagina(0), [chave])
  useEffect(() => {
    let ativo = true
    setItens(null)
    getDeals(filtros, null, POR_PAGINA, pagina * POR_PAGINA).then((d) => ativo && setItens(d)).catch(() => ativo && setItens([]))
    return () => { ativo = false }
  }, [chave, pagina, versao]) // eslint-disable-line react-hooks/exhaustive-deps

  const paginas = total ? Math.ceil(total / POR_PAGINA) : 1

  const linhaExcel = useMemo(() => (l: Lead) => ({
    Negociação: l.nome, Empresa: l.empresa, WhatsApp: l.whatsapp || l.telefone, 'E-mail': l.email, Cidade: l.cidade, Estado: l.estado,
    Setor: l.setor, Origem: l.origem, Máquinas: l.maquina_interesse, 'Valor total': l.valor_estimado, Etapa: etapaDoLead(l).nome,
    Status: l.pausado ? 'Pausado' : l.status === 'ganho' ? 'Vendido' : l.status === 'perdido' ? 'Perdido' : 'Em andamento',
    Responsável: nomeUsuario(l.vendedor_id), Qualificação: rotuloQualificacao(l.qualificacao)?.rotulo ?? '',
    'Previsão de fechamento': l.previsao_fechamento ? fmtData(l.previsao_fechamento + 'T12:00:00') : '',
    'Próxima tarefa': fmtDataHora(l.proxima_tarefa_em), 'Último contato': fmtDataHora(l.ultimo_contato), Criada: fmtData(l.created_at),
    'Motivo de perda': l.justificativa_perda,
  }), [etapaDoLead, nomeUsuario])

  async function exportar() {
    setExportando(true)
    try {
      const todos: Lead[] = []
      for (let off = 0; ; off += 500) {
        const p = await getDeals(filtros, null, 500, off)
        todos.push(...p)
        if (p.length < 500) break
      }
      exportarExcel(`negociacoes-rhino-${new Date().toLocaleDateString('sv-SE')}`, [{ nome: 'Negociações', linhas: todos.map(linhaExcel) }])
    } finally {
      setExportando(false)
    }
  }

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
        <button className="btn peq" onClick={exportar} disabled={exportando || !total}><Download size={14} /> {exportando ? 'Exportando…' : 'Exportar Excel'}</button>
      </div>
      <div className="card">
        {!itens ? <div className="carregando">Carregando…</div> : itens.length === 0 ? <div className="vazio">Nenhuma negociação com estes filtros.</div> : (
          <div className="tabela-wrap">
            <table className="tabela">
              <thead>
                <tr><th>Negociação</th><th>WhatsApp</th><th>Etapa</th><th>Máquinas</th><th className="num">Valor</th><th>Responsável</th><th>Qualificação</th><th>Próxima tarefa</th><th>Criada</th></tr>
              </thead>
              <tbody>
                {itens.map((l) => {
                  const e = etapaDoLead(l)
                  const a = alertasDoLead(l, undefined)
                  const q = rotuloQualificacao(l.qualificacao)
                  return (
                    <tr key={l.id} className="clica" onClick={() => nav(`/leads/${l.id}`)}>
                      <td><b>{l.nome}</b>{l.pausado && <span className="tag" style={{ marginLeft: 6 }}>Pausado</span>}<div className="sub" style={{ marginTop: 0 }}>{l.cidade}{l.estado ? `/${l.estado}` : ''}</div></td>
                      <td>{l.whatsapp || l.telefone || '—'}</td>
                      <td><span className="tag"><span className="ponto" style={{ background: e.cor }} />{e.nome}</span></td>
                      <td>{l.maquina_interesse ? l.maquina_interesse.split('; ').join(', ') : '—'}</td>
                      <td className="num">{fmtMoeda(l.valor_estimado)}</td>
                      <td>{nomeUsuario(l.vendedor_id)}</td>
                      <td>{q ? <span style={{ color: q.cor }} title={q.rotulo}>{'★'.repeat(q.valor)}</span> : '—'}</td>
                      <td style={a.followupVencido ? { color: 'var(--vermelho)', fontWeight: 600 } : undefined}>{fmtDataHora(l.proxima_tarefa_em)}</td>
                      <td>{fmtData(l.created_at)}</td>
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
    </>
  )
}
