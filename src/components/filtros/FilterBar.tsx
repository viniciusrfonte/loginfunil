import { useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import FunnelSelect from './FunnelSelect'
import OwnerSelect from './OwnerSelect'
import StatusSelect from './StatusSelect'
import SortSelect from './SortSelect'
import FiltersDrawer from './FiltersDrawer'
import ActiveFilterChips from './ActiveFilterChips'
import { filtrosAtivos, type DealFilters } from '../../lib/filtros'

/** Barra de filtros rápidos + botão "Filtros (N)" + chips. */
export default function FilterBar({ filtros, total, mudar, salvoId, setSalvoId }: {
  filtros: DealFilters
  total: number | null
  mudar: (f: DealFilters) => void
  salvoId: string | null
  setSalvoId: (id: string | null) => void
}) {
  const [gaveta, setGaveta] = useState(false)
  const n = filtrosAtivos(filtros).length
  return (
    <div className="barra-filtros">
      <div className="barra-dropdowns">
        <FunnelSelect valor={filtros.funil_id} mudar={(id) => mudar({ ...filtros, funil_id: id })} />
        <OwnerSelect responsavel={filtros.responsavel} responsaveis={filtros.responsaveis} mudar={(responsavel, responsaveis) => mudar({ ...filtros, responsavel, responsaveis })} />
        <StatusSelect valor={filtros.status} mudar={(status) => mudar({ ...filtros, status })} />
        <SortSelect valor={filtros.ordem} mudar={(ordem) => mudar({ ...filtros, ordem })} />
      </div>
      <div className="barra-linha2">
        <button className="btn-filtros" onClick={() => setGaveta(true)}>
          <SlidersHorizontal size={16} /> Filtros ({n})
        </button>
        <ActiveFilterChips filtros={filtros} total={total} mudar={(f) => { setSalvoId(null); mudar(f) }} />
      </div>
      {gaveta && (
        <FiltersDrawer
          filtros={filtros}
          salvoId={salvoId}
          fechar={() => setGaveta(false)}
          aplicar={(f, id) => { setSalvoId(id); mudar(f); setGaveta(false) }}
        />
      )}
    </div>
  )
}
