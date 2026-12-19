import { useAuth } from '../lib/auth'
import { ETAPAS, MAQUINAS, maquinasDoLead, ORIGENS } from '../lib/funil'
import type { Lead } from '../lib/types'

export interface ValoresFiltro {
  busca?: string
  vendedor?: string
  produto?: string
  origem?: string
  etapa?: string
  de?: string
  ate?: string
}

export function aplicarFiltros(leads: Lead[], f: ValoresFiltro, usarPeriodo = true) {
  const busca = f.busca?.trim().toLowerCase()
  const de = f.de ? new Date(f.de + 'T00:00:00') : null
  const ate = f.ate ? new Date(f.ate + 'T23:59:59') : null
  return leads.filter((l) => {
    if (f.vendedor && l.vendedor_id !== f.vendedor) return false
    if (f.produto && !maquinasDoLead(l.maquina_interesse).includes(f.produto)) return false
    if (f.origem && l.origem !== f.origem) return false
    if (f.etapa && String(l.etapa) !== f.etapa) return false
    if (usarPeriodo && de && new Date(l.created_at) < de) return false
    if (usarPeriodo && ate && new Date(l.created_at) > ate) return false
    if (busca) {
      const t = [l.nome, l.empresa, l.telefone, l.whatsapp, l.email, l.cidade, l.cnpj, l.maquina_interesse].join(' ').toLowerCase()
      if (!t.includes(busca)) return false
    }
    return true
  })
}

export default function Filtros({
  valores,
  mudar,
  campos,
}: {
  valores: ValoresFiltro
  mudar: (v: ValoresFiltro) => void
  campos: (keyof ValoresFiltro)[]
}) {
  const { usuarios, ehGestao } = useAuth()
  const set = (k: keyof ValoresFiltro, v: string) => mudar({ ...valores, [k]: v || undefined })
  const tem = (k: keyof ValoresFiltro) => campos.includes(k)
  return (
    <div className="filtros">
      {tem('busca') && <input className="inp" style={{ minWidth: 220 }} placeholder="Buscar nome, empresa, telefone…" value={valores.busca ?? ''} onChange={(e) => set('busca', e.target.value)} />}
      {tem('de') && (
        <label className="campo"><span>De</span><input className="inp" type="date" value={valores.de ?? ''} onChange={(e) => set('de', e.target.value)} /></label>
      )}
      {tem('ate') && (
        <label className="campo"><span>Até</span><input className="inp" type="date" value={valores.ate ?? ''} onChange={(e) => set('ate', e.target.value)} /></label>
      )}
      {tem('vendedor') && ehGestao && (
        <select className="inp" value={valores.vendedor ?? ''} onChange={(e) => set('vendedor', e.target.value)}>
          <option value="">Todos os vendedores</option>
          {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </select>
      )}
      {tem('produto') && (
        <select className="inp" value={valores.produto ?? ''} onChange={(e) => set('produto', e.target.value)}>
          <option value="">Todas as máquinas</option>
          {MAQUINAS.map((p) => <option key={p}>{p}</option>)}
        </select>
      )}
      {tem('origem') && (
        <select className="inp" value={valores.origem ?? ''} onChange={(e) => set('origem', e.target.value)}>
          <option value="">Todas as origens</option>
          {ORIGENS.map((p) => <option key={p}>{p}</option>)}
        </select>
      )}
      {tem('etapa') && (
        <select className="inp" value={valores.etapa ?? ''} onChange={(e) => set('etapa', e.target.value)}>
          <option value="">Todas as etapas</option>
          {ETAPAS.map((e) => <option key={e.id} value={e.id}>{e.id}. {e.nome}</option>)}
        </select>
      )}
      {Object.values(valores).some(Boolean) && <button className="btn peq" onClick={() => mudar({})}>Limpar filtros</button>}
    </div>
  )
}

/** Texto dos filtros aplicados (usado no cabeçalho dos PDFs). */
export function descreverFiltros(f: ValoresFiltro, nomeUsuario: (id: string) => string) {
  const d = (x?: string) => (x ? x.split('-').reverse().join('/') : '')
  const partes: string[] = []
  if (f.de || f.ate) partes.push(`Período: ${d(f.de) || 'início'} a ${d(f.ate) || 'hoje'}`)
  partes.push(`Vendedor: ${f.vendedor ? nomeUsuario(f.vendedor) : 'todos'}`)
  if (f.produto) partes.push(`Máquina: ${f.produto}`)
  if (f.origem) partes.push(`Origem: ${f.origem}`)
  if (f.etapa) partes.push(`Etapa: ${ETAPAS.find((e) => String(e.id) === f.etapa)?.nome ?? f.etapa}`)
  if (f.busca) partes.push(`Busca: ${f.busca}`)
  return partes.join(' · ')
}
