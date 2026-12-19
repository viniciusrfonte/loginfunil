import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'

/** Campo de moeda com máscara R$ 0,00 (valor em reais, ou undefined quando vazio). */
export function MoneyInput({ valor, mudar, placeholder }: { valor?: number; mudar: (v?: number) => void; placeholder?: string }) {
  const fmt = (v?: number) => (v == null ? '' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
  return (
    <input
      className="inp"
      inputMode="numeric"
      placeholder={placeholder ?? 'R$ 0,00'}
      value={fmt(valor)}
      onChange={(e) => {
        const dig = e.target.value.replace(/\D/g, '')
        mudar(dig ? Number(dig) / 100 : undefined)
      }}
    />
  )
}

/** Seleção múltipla com busca. Busca as opções no banco (buscar) ou numa lista fixa (opcoes). */
export function MultiAutocomplete({ valores, mudar, opcoes, buscar, placeholder, rotulos }: {
  valores: string[]
  mudar: (v: string[]) => void
  opcoes?: string[]
  buscar?: (texto: string) => Promise<string[]>
  placeholder?: string
  rotulos?: Record<string, string>
}) {
  const [texto, setTexto] = useState('')
  const [aberto, setAberto] = useState(false)
  const [lista, setLista] = useState<string[]>(opcoes ?? [])
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!aberto) return
    if (buscar) {
      const t = setTimeout(() => { buscar(texto).then(setLista).catch(() => setLista([])) }, 250)
      return () => clearTimeout(t)
    }
    const b = texto.trim().toLowerCase()
    setLista((opcoes ?? []).filter((o) => (rotulos?.[o] ?? o).toLowerCase().includes(b)))
  }, [texto, aberto, buscar, opcoes, rotulos])

  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false) }
    document.addEventListener('mousedown', fora)
    return () => document.removeEventListener('mousedown', fora)
  }, [aberto])

  const nome = (v: string) => rotulos?.[v] ?? v
  const disponiveis = lista.filter((o) => !valores.includes(o))

  return (
    <div className="multi" ref={ref}>
      <div className="multi-caixa" onClick={() => setAberto(true)}>
        {valores.map((v) => (
          <span key={v} className="chip">
            {nome(v)}
            <button type="button" aria-label={`Remover ${nome(v)}`} onClick={(e) => { e.stopPropagation(); mudar(valores.filter((x) => x !== v)) }}><X size={12} /></button>
          </span>
        ))}
        <input value={texto} placeholder={valores.length ? '' : placeholder ?? 'Pesquisar…'} onFocus={() => setAberto(true)} onChange={(e) => setTexto(e.target.value)} />
      </div>
      {aberto && (
        <div className="dd-painel multi-painel">
          {disponiveis.length === 0 ? <div className="sub" style={{ padding: '8px 12px', margin: 0 }}>Nenhuma opção.</div> : disponiveis.map((o) => (
            <button key={o} type="button" className="dd-opcao" onClick={() => { mudar([...valores, o]); setTexto('') }}><span>{nome(o)}</span></button>
          ))}
        </div>
      )}
    </div>
  )
}
