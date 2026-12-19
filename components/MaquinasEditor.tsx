import { Plus, Trash2 } from 'lucide-react'
import { MAQUINAS, type MaquinaLead } from '../lib/funil'
import { fmtMoeda } from '../lib/format'

/** Lista editável de máquinas do lead, cada uma com o seu valor. */
export default function MaquinasEditor({ linhas, mudar, desabilitado }: { linhas: MaquinaLead[]; mudar: (l: MaquinaLead[]) => void; desabilitado?: boolean }) {
  const set = (i: number, campo: keyof MaquinaLead, v: string) =>
    mudar(linhas.map((l, k) => (k !== i ? l : { ...l, [campo]: campo === 'valor' ? (v === '' ? null : Number(v)) : v })))
  const total = linhas.reduce((s, l) => s + Number(l.valor || 0), 0)

  return (
    <div className="grid" style={{ gap: 8 }}>
      <datalist id="lista-maquinas">{MAQUINAS.map((m) => <option key={m} value={m} />)}</datalist>
      {linhas.map((l, i) => (
        <div key={l.id ?? `n${i}`} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,2fr) minmax(0,1fr) auto', gap: 8 }}>
          <input className="inp" list="lista-maquinas" placeholder="Máquina (escolha ou digite)" value={l.maquina} disabled={desabilitado} onChange={(e) => set(i, 'maquina', e.target.value)} />
          <input className="inp" type="number" min="0" step="100" placeholder="Valor (R$)" value={l.valor ?? ''} disabled={desabilitado} onChange={(e) => set(i, 'valor', e.target.value)} />
          <button type="button" className="btn peq perigo" title="Remover máquina" disabled={desabilitado} onClick={() => mudar(linhas.filter((_, k) => k !== i))}>
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        {!desabilitado && (
          <button type="button" className="btn peq" onClick={() => mudar([...linhas, { maquina: '', valor: null }])}>
            <Plus size={14} /> Adicionar máquina
          </button>
        )}
        {linhas.length > 0 && <span className="sub" style={{ marginTop: 0 }}>Total: <b>{fmtMoeda(total)}</b></span>}
      </div>
    </div>
  )
}
