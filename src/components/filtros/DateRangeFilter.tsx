import { useEffect, useRef, useState } from 'react'
import { CalendarDays, X } from 'lucide-react'
import { ATALHOS_PERIODO, textoPeriodo, type Periodo } from '../../lib/filtros'

/** Botão "Selecionar" com atalhos (Hoje, Esta semana…) e período personalizado. */
export default function DateRangeFilter({ rotulo, valor, mudar }: { rotulo: string; valor?: Periodo; mudar: (p?: Periodo) => void }) {
  const [aberto, setAberto] = useState(false)
  const [personalizado, setPersonalizado] = useState(false)
  const [de, setDe] = useState(valor?.de ?? '')
  const [ate, setAte] = useState(valor?.ate ?? '')
  const ref = useRef<HTMLDivElement>(null)
  const texto = textoPeriodo(valor)

  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false) }
    document.addEventListener('mousedown', fora)
    return () => document.removeEventListener('mousedown', fora)
  }, [aberto])

  return (
    <div className="campo-filtro" ref={ref}>
      <span className="campo-filtro-rotulo">{rotulo}</span>
      <div className="data-filtro">
        <button type="button" className={`btn peq data-botao ${texto ? 'preenchido' : ''}`} onClick={() => { setAberto(!aberto); setPersonalizado(false); setDe(valor?.de ?? ''); setAte(valor?.ate ?? '') }}>
          <CalendarDays size={15} /> {texto || 'Selecionar'}
        </button>
        {texto && <button type="button" className="btn link" aria-label={`Limpar ${rotulo}`} onClick={() => mudar(undefined)}><X size={15} /></button>}
        {aberto && (
          <div className="dd-painel data-painel">
            {!personalizado ? (
              <>
                {ATALHOS_PERIODO.map((a) => (
                  <button key={a.chave} type="button" className={`dd-opcao ${valor?.atalho === a.chave ? 'on' : ''}`} onClick={() => { mudar({ ...a.calcular(), atalho: a.chave }); setAberto(false) }}>
                    <span>{a.rotulo}</span>
                  </button>
                ))}
                <button type="button" className="dd-opcao" onClick={() => setPersonalizado(true)}><span>Período personalizado…</span></button>
              </>
            ) : (
              <div style={{ padding: 12 }} className="grid">
                <label className="campo"><span>De</span><input className="inp" type="date" value={de} onChange={(e) => setDe(e.target.value)} /></label>
                <label className="campo"><span>Até</span><input className="inp" type="date" value={ate} min={de || undefined} onChange={(e) => setAte(e.target.value)} /></label>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button type="button" className="btn peq" onClick={() => setPersonalizado(false)}>Voltar</button>
                  <button type="button" className="btn pri peq" disabled={!de && !ate} onClick={() => { mudar({ de: de || undefined, ate: ate || undefined }); setAberto(false) }}>Aplicar</button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
