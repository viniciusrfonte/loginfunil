const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const numero = new Intl.NumberFormat('pt-BR')

export const fmtMoeda = (v: number | null | undefined) => (v === null || v === undefined ? '—' : moeda.format(Number(v)))
export const fmtNum = (v: number) => numero.format(v)
export const fmtPct = (v: number) => `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`

export function fmtData(v: string | Date | null | undefined) {
  if (!v) return '—'
  return new Date(v).toLocaleDateString('pt-BR')
}

export function fmtDataHora(v: string | Date | null | undefined) {
  if (!v) return '—'
  const d = new Date(v)
  return `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
}

export function tempoRelativo(v: string | null | undefined) {
  if (!v) return '—'
  const diff = Date.now() - new Date(v).getTime()
  const fut = diff < 0
  const abs = Math.abs(diff)
  const min = Math.round(abs / 60000)
  let txt: string
  if (min < 60) txt = `${min} min`
  else if (min < 60 * 24) txt = `${Math.round(min / 60)} h`
  else txt = `${Math.round(min / 1440)} d`
  return fut ? `em ${txt}` : `há ${txt}`
}

/** Valor para <input type="datetime-local"> */
export function paraInputDataHora(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

export function linkWhatsApp(numero: string | null | undefined) {
  if (!numero) return null
  let d = numero.replace(/\D/g, '')
  if (!d) return null
  if (d.length <= 11) d = '55' + d
  return `https://wa.me/${d}`
}

export function inicioDoDia(d = new Date()) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

export function fimDoDia(d = new Date()) {
  const x = new Date(d)
  x.setHours(23, 59, 59, 999)
  return x
}
