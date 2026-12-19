import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DndContext, DragOverlay, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core'
import { Plus } from 'lucide-react'
import Cartao from '../components/Cartao'
import Filtros, { aplicarFiltros, type ValoresFiltro } from '../components/Filtros'
import LeadForm from '../components/LeadForm'
import MoverEtapa from '../components/MoverEtapa'
import { useNomeUsuario } from '../lib/auth'
import { alertasDoLead, carregarLeads, carregarTarefasPendentes, proximasPorLead } from '../lib/data'
import { ETAPAS, movimentoPermitido, type Etapa } from '../lib/funil'
import { fmtMoeda } from '../lib/format'
import { mensagemErro } from '../lib/supabase'
import type { Atividade, Lead } from '../lib/types'

const LIMITE_FINAIS = 40 // cartões exibidos nas colunas finais (Vendida / Desqualificado)

function CartaoArrastavel({ lead, children }: { lead: Lead; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: lead.id, disabled: lead.etapa === 6 })
  const nav = useNavigate()
  return (
    <div ref={setNodeRef} {...listeners} {...attributes} className={isDragging ? 'arrastando' : ''} onClick={() => nav(`/leads/${lead.id}`)}>
      {children}
    </div>
  )
}

function Coluna({ e, leads, arrastando, children }: { e: Etapa; leads: Lead[]; arrastando: Lead | null; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `etapa-${e.id}` })
  const bloqueada = arrastando && arrastando.etapa !== e.id && !movimentoPermitido(arrastando, e.id)
  const total = leads.reduce((s, l) => s + Number(l.valor_estimado || 0), 0)
  return (
    <section ref={setNodeRef} className={`coluna ${e.saida ? 'saida' : ''} ${isOver && !bloqueada ? 'sobre' : ''} ${bloqueada ? 'bloqueada' : ''}`}>
      <div className="coluna-topo">
        <div className="linha">
          <span className="ponto" style={{ background: e.cor }} />
          <b>{e.id}. {e.nome}</b>
          <span className="tag">{leads.length}</span>
        </div>
        <small>{e.prazoHoras !== null ? `Alerta: ${e.prazoTexto} parado` : e.prazoTexto}{total > 0 ? ` · ${fmtMoeda(total)}` : ''}</small>
      </div>
      <div className="coluna-corpo">{children}</div>
    </section>
  )
}

export default function Funil() {
  const [leads, setLeads] = useState<Lead[] | null>(null)
  const [tarefas, setTarefas] = useState<Atividade[]>([])
  const [erro, setErro] = useState('')
  const [filtros, setFiltros] = useState<ValoresFiltro>({})
  const [arrastando, setArrastando] = useState<Lead | null>(null)
  const [mover, setMover] = useState<{ lead: Lead; destino: number } | null>(null)
  const [novo, setNovo] = useState(false)
  const nomeUsuario = useNomeUsuario()
  const nav = useNavigate()

  const carregar = useCallback(async () => {
    try {
      const [l, t] = await Promise.all([carregarLeads(), carregarTarefasPendentes()])
      setLeads(l)
      setTarefas(t)
    } catch (e) {
      setErro(mensagemErro(e))
    }
  }, [])
  useEffect(() => { carregar() }, [carregar])

  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }))
  const proximas = useMemo(() => proximasPorLead(tarefas), [tarefas])
  const filtrados = useMemo(() => aplicarFiltros(leads ?? [], filtros, false), [leads, filtros])

  function inicio(ev: DragStartEvent) {
    setArrastando(filtrados.find((l) => l.id === ev.active.id) ?? null)
  }
  function fim(ev: DragEndEvent) {
    const lead = arrastando
    setArrastando(null)
    if (!lead || !ev.over) return
    const destino = Number(String(ev.over.id).replace('etapa-', ''))
    if (destino === lead.etapa) return
    setMover({ lead, destino })
  }

  if (erro) return <div className="erro-box">{erro}</div>
  if (!leads) return <div className="carregando">Carregando funil…</div>

  return (
    <>
      <div className="cabecalho">
        <div style={{ marginRight: 'auto' }}>
          <h1>Funil de vendas</h1>
          <div className="sub">Arraste o cartão para mudar de etapa. O CRM confere os critérios do Funil Padrão antes de mover.</div>
        </div>
        <button className="btn pri" onClick={() => setNovo(true)}><Plus size={16} /> Novo lead</button>
      </div>
      <Filtros valores={filtros} mudar={setFiltros} campos={['busca', 'vendedor', 'produto', 'origem']} />

      <DndContext sensors={sensores} onDragStart={inicio} onDragEnd={fim} onDragCancel={() => setArrastando(null)}>
        <div className="kanban">
          {ETAPAS.map((e) => {
            let daEtapa = filtrados.filter((l) => l.etapa === e.id)
            const final = e.id === 6 || e.id === 8
            if (final) daEtapa = [...daEtapa].sort((a, b) => (b.fechado_em ?? '').localeCompare(a.fechado_em ?? ''))
            else daEtapa = [...daEtapa].sort((a, b) => a.etapa_desde.localeCompare(b.etapa_desde))
            const visiveis = final ? daEtapa.slice(0, LIMITE_FINAIS) : daEtapa
            return (
              <Coluna key={e.id} e={e} leads={daEtapa} arrastando={arrastando}>
                {visiveis.map((l) => (
                  <CartaoArrastavel key={l.id} lead={l}>
                    <Cartao lead={l} proxima={proximas.get(l.id)} alertas={alertasDoLead(l, proximas.get(l.id))} vendedor={nomeUsuario(l.vendedor_id)} />
                  </CartaoArrastavel>
                ))}
                {daEtapa.length > visiveis.length && (
                  <button className="btn peq" onClick={() => nav(`/leads?etapa=${e.id}`)}>Ver todos ({daEtapa.length})</button>
                )}
                {daEtapa.length === 0 && <div className="vazio" style={{ padding: 16 }}>Nenhum negócio</div>}
              </Coluna>
            )
          })}
        </div>
        <DragOverlay>
          {arrastando && (
            <div className="cartao-overlay" style={{ width: 256 }}>
              <Cartao lead={arrastando} proxima={proximas.get(arrastando.id)} alertas={alertasDoLead(arrastando, proximas.get(arrastando.id))} vendedor={nomeUsuario(arrastando.vendedor_id)} />
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {mover && <MoverEtapa lead={mover.lead} destino={mover.destino} aoFechar={() => setMover(null)} aoMover={() => { setMover(null); carregar() }} />}
      {novo && <LeadForm aoFechar={() => setNovo(false)} aoSalvar={(id) => { setNovo(false); nav(`/leads/${id}`) }} />}
    </>
  )
}
