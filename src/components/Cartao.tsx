import { AlertTriangle, CalendarClock, Clock, MessageCircle, Phone, User } from 'lucide-react'
import type { Atividade, Lead } from '../lib/types'
import type { Alertas } from '../lib/data'
import { fmtData, fmtDataHora, fmtMoeda, linkWhatsApp, tempoRelativo } from '../lib/format'

export default function Cartao({ lead, proxima, alertas, vendedor }: { lead: Lead; proxima?: Atividade; alertas: Alertas; vendedor: string }) {
  const zap = linkWhatsApp(lead.whatsapp || lead.telefone)
  const classe = alertas.followupVencido || alertas.parado ? 'atrasado' : alertas.semProximaAtividade ? 'pendente' : ''
  return (
    <div className={`cartao ${classe}`}>
      <h3>{lead.nome}</h3>
      {lead.empresa && <div className="emp">{lead.empresa}</div>}
      <div className="linhas">
        {(lead.whatsapp || lead.telefone) && (
          <span>
            <Phone size={12} /> {lead.whatsapp || lead.telefone}
            {zap && (
              <a href={zap} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} title="Abrir WhatsApp" style={{ color: '#1fa855', display: 'inline-flex' }}>
                <MessageCircle size={14} />
              </a>
            )}
          </span>
        )}
        {(lead.produto_interesse || lead.maquina_interesse) && <span>⚙ {[lead.produto_interesse, lead.maquina_interesse].filter(Boolean).join(' · ')}</span>}
        <span><User size={12} /> {vendedor}</span>
        <span><Clock size={12} /> Entrada {fmtData(lead.created_at)} · Último contato {tempoRelativo(lead.ultimo_contato)}</span>
        <span style={alertas.followupVencido ? { color: 'var(--vermelho)', fontWeight: 600 } : undefined}>
          <CalendarClock size={12} /> {proxima ? `${fmtDataHora(proxima.agendada_para)} · ${proxima.descricao ?? ''}` : 'Sem próxima atividade'}
        </span>
      </div>
      <div className="rodape">
        <span className="valor">{lead.valor_estimado ? fmtMoeda(lead.valor_estimado) : ''}</span>
        <span style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {alertas.followupVencido && <span className="tag vermelho"><AlertTriangle size={11} /> Follow-up vencido</span>}
          {alertas.parado && <span className="tag laranja">Prazo da etapa</span>}
          {!alertas.followupVencido && alertas.semProximaAtividade && <span className="tag amarelo">Sem tarefa</span>}
        </span>
      </div>
    </div>
  )
}
