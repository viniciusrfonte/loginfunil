import { AlertTriangle, CalendarClock, Clock, MessageCircle, PauseCircle, Phone, User } from 'lucide-react'
import type { Atividade, Lead } from '../lib/types'
import type { Alertas } from '../lib/data'
import { etapa } from '../lib/funil'
import { rotuloQualificacao } from '../lib/filtros'
import { fmtData, fmtDataHora, fmtMoeda, linkWhatsApp, tempoRelativo } from '../lib/format'

export default function Cartao({ lead, proxima, alertas, vendedor }: { lead: Lead; proxima?: Atividade; alertas: Alertas; vendedor: string }) {
  const zap = linkWhatsApp(lead.whatsapp || lead.telefone)
  const classe = lead.pausado ? 'pausado' : alertas.followupVencido || alertas.parado ? 'atrasado' : alertas.semProximaAtividade ? 'pendente' : ''
  const quando = proxima?.agendada_para ?? lead.proxima_tarefa_em
  const q = rotuloQualificacao(lead.qualificacao)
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
        {lead.maquina_interesse && <span>⚙ {lead.maquina_interesse.split('; ').join(' · ')}</span>}
        <span><User size={12} /> {lead.rd_id && lead.rd_responsavel && lead.rd_responsavel !== vendedor ? `${lead.rd_responsavel} (RD)` : vendedor}</span>
        <span><Clock size={12} /> Entrada {fmtData(lead.created_at)} · Último contato {tempoRelativo(lead.ultimo_contato)}</span>
        <span style={alertas.followupVencido ? { color: 'var(--vermelho)', fontWeight: 600 } : undefined}>
          <CalendarClock size={12} /> {quando ? `${fmtDataHora(quando)}${proxima?.descricao ? ` · ${proxima.descricao}` : ''}` : 'Sem próxima atividade'}
        </span>
      </div>
      <div className="rodape">
        <span className="valor">{lead.valor_estimado ? fmtMoeda(lead.valor_estimado) : ''}</span>
        <span style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {lead.rd_id && <span className="tag selo-rd" title={lead.rd_pendencias?.length ? 'Falta pelo Método Rhino: ' + lead.rd_pendencias.join(', ') : 'Copiado do RD Station'}>RD{lead.rd_pendencias?.length ? ` · falta ${lead.rd_pendencias.length}` : ''}</span>}
          {lead.pausado && <span className="tag"><PauseCircle size={11} /> Pausado</span>}
          {q && <span className="tag" style={{ color: q.cor }} title={q.rotulo}>{'★'.repeat(q.valor)}</span>}
          {alertas.followupVencido && <span className="tag vermelho"><AlertTriangle size={11} /> Follow-up vencido</span>}
          {alertas.parado && lead.etapa && <span className="tag laranja">{etapa(lead.etapa).alerta}</span>}
          {!alertas.followupVencido && alertas.semProximaAtividade && <span className="tag amarelo">Sem tarefa</span>}
        </span>
      </div>
    </div>
  )
}
