import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

/** Botão com borda arredondada que abre um painel (base dos 4 filtros do topo). */
export default function Dropdown({
  icone,
  rotulo,
  children,
  largura = 300,
  ativo,
}: {
  icone: ReactNode
  rotulo: ReactNode
  children: (fechar: () => void) => ReactNode
  largura?: number
  ativo?: boolean
}) {
  const [aberto, setAberto] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false) }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false)
    document.addEventListener('mousedown', fora)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc) }
  }, [aberto])

  return (
    <div className="dd" ref={ref}>
      <button type="button" className={`dd-botao ${aberto ? 'aberto' : ''} ${ativo ? 'ativo' : ''}`} onClick={() => setAberto(!aberto)} aria-expanded={aberto}>
        <span className="dd-icone">{icone}</span>
        <span className="dd-rotulo">{rotulo}</span>
        <ChevronDown size={16} className="dd-seta" />
      </button>
      {aberto && <div className="dd-painel" style={{ width: largura }}>{children(() => setAberto(false))}</div>}
    </div>
  )
}

export function SecaoTitulo({ children }: { children: ReactNode }) {
  return <div className="dd-secao">{children}</div>
}

export function Opcao({ selecionada, onClick, icone, children }: { selecionada?: boolean; onClick: () => void; icone?: ReactNode; children: ReactNode }) {
  return (
    <button type="button" className={`dd-opcao ${selecionada ? 'on' : ''}`} onClick={onClick}>
      {icone && <span className="dd-opcao-icone">{icone}</span>}
      <span>{children}</span>
    </button>
  )
}
