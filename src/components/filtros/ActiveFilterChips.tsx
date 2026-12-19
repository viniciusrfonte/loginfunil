import { X } from 'lucide-react'
import { filtrosAtivos, type DealFilters } from '../../lib/filtros'

export default function ActiveFilterChips({ filtros, total, mudar }: { filtros: DealFilters; total: number | null; mudar: (f: DealFilters) => void }) {
  const ativos = filtrosAtivos(filtros)
  return (
    <div className="chips">
      <span className="chip total">{total === null ? '…' : total.toLocaleString('pt-BR')} {total === 1 ? 'Negociação' : 'Negociações'}</span>
      {ativos.map((a) => (
        <span key={a.rotulo} className="chip">
          {a.rotulo}
          <button type="button" aria-label={`Remover filtro ${a.rotulo}`} onClick={() => mudar(a.remover(filtros))}><X size={13} /></button>
        </span>
      ))}
    </div>
  )
}
