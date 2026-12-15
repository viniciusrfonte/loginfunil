import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'

export default function Modal({
  titulo,
  aoFechar,
  children,
  rodape,
  largo,
}: {
  titulo: ReactNode
  aoFechar: () => void
  children: ReactNode
  rodape?: ReactNode
  largo?: boolean
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [aoFechar])

  return (
    <div className="fundo-modal" onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
      <div className={`modal ${largo ? 'largo' : ''}`} role="dialog" aria-modal="true">
        <div className="modal-topo">
          <h2>{titulo}</h2>
          <button className="btn link" onClick={aoFechar} aria-label="Fechar"><X size={20} /></button>
        </div>
        <div className="modal-corpo">{children}</div>
        {rodape && <div className="modal-rodape">{rodape}</div>}
      </div>
    </div>
  )
}
