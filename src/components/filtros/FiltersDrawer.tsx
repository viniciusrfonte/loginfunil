import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import DateRangeFilter from './DateRangeFilter'
import SavedFiltersSelect from './SavedFiltersSelect'
import { MoneyInput, MultiAutocomplete } from './Campos'
import {
  CAMPOS_DATA, CAMPOS_VAZIOS, filtrosAtivos, getOpcoes, limparFiltros, ORIGENS_MARKETING, QUALIFICACOES, STATUS_OPCOES,
  type DealFilters, type StatusFiltro,
} from '../../lib/filtros'
import { ESTADOS, SETORES } from '../../lib/funil'

const ROTULOS_VAZIOS = Object.fromEntries(CAMPOS_VAZIOS.map((c) => [c.valor, c.rotulo]))

/** Painel lateral "Filtros". Os filtros só valem depois de "Aplicar filtros". */
export default function FiltersDrawer({ filtros, salvoId, aplicar, fechar }: {
  filtros: DealFilters
  salvoId: string | null
  aplicar: (f: DealFilters, salvoId: string | null) => void
  fechar: () => void
}) {
  const [r, setR] = useState<DealFilters>(filtros)
  const [salvo, setSalvo] = useState<string | null>(salvoId)
  const set = <K extends keyof DealFilters>(k: K, v: DealFilters[K]) => setR((x) => ({ ...x, [k]: v }))
  const n = filtrosAtivos(r).length

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && fechar()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [fechar])

  function escolherSalvo(id: string | null, f: Partial<DealFilters> | null) {
    setSalvo(id)
    if (f) setR({ ...limparFiltros(r), ...f, funil_id: r.funil_id })
  }

  return (
    <div className="gaveta-fundo" onMouseDown={(e) => e.target === e.currentTarget && fechar()}>
      <aside className="gaveta" role="dialog" aria-label="Filtros">
        <header className="gaveta-topo">
          <h2>Filtros {n > 0 && <span className="badge">{n}</span>}</h2>
          <button className="btn link" onClick={fechar} aria-label="Fechar"><X size={20} /></button>
        </header>

        <div className="gaveta-corpo">
          <SavedFiltersSelect selecionado={salvo} rascunho={r} aoEscolher={escolherSalvo} />

          <div className="gaveta-bloco">
            <label className="check"><input type="checkbox" checked={!!r.sem_tarefa} onChange={(e) => set('sem_tarefa', e.target.checked)} /><span>Ver apenas negociações sem tarefa</span></label>
            <label className="check" style={{ alignItems: 'center' }}>
              <input type="checkbox" checked={!!r.esfriando} onChange={(e) => set('esfriando', e.target.checked)} />
              <span>Ver apenas negociações esfriando (sem interação há</span>
              <input className="inp" type="number" min={1} max={365} style={{ width: 64, padding: '4px 6px' }} value={r.esfriando_dias ?? 7} onChange={(e) => set('esfriando_dias', Math.max(1, Number(e.target.value) || 7))} />
              <span>dias)</span>
            </label>
            <label className="check"><input type="checkbox" checked={!!r.origem_marketing} onChange={(e) => set('origem_marketing', e.target.checked)} /><span>Ver apenas negociações de origem Marketing/Site <small className="sub">({ORIGENS_MARKETING.join(', ')})</small></span></label>
            <label className="check"><input type="checkbox" checked={!!r.tarefas_atrasadas} onChange={(e) => set('tarefas_atrasadas', e.target.checked)} /><span>Ver apenas negociações com tarefas atrasadas</span></label>
          </div>

          <div className="gaveta-bloco">
            <div className="campo-filtro">
              <span className="campo-filtro-rotulo">Campos vazios</span>
              <MultiAutocomplete valores={r.campos_vazios ?? []} mudar={(v) => set('campos_vazios', v)} opcoes={CAMPOS_VAZIOS.map((c) => c.valor)} rotulos={ROTULOS_VAZIOS} placeholder="Selecione os campos" />
            </div>
            <div className="campo-filtro">
              <span className="campo-filtro-rotulo">Status da negociação</span>
              <select className="inp" value={r.status} onChange={(e) => set('status', e.target.value as StatusFiltro)}>
                {STATUS_OPCOES.map((s) => <option key={s.valor} value={s.valor}>{s.rotulo}</option>)}
              </select>
            </div>
            <div className="campo-filtro">
              <span className="campo-filtro-rotulo">Nome da negociação</span>
              <input className="inp" value={r.nome ?? ''} onChange={(e) => set('nome', e.target.value)} placeholder="Digite parte do nome" />
            </div>
            <div className="campo-filtro">
              <span className="campo-filtro-rotulo">Qualificação</span>
              <select className="inp" value={r.qualificacao ?? ''} onChange={(e) => set('qualificacao', e.target.value ? Number(e.target.value) : undefined)}>
                <option value="">Todas</option>
                {QUALIFICACOES.map((q) => <option key={q.valor} value={q.valor}>{q.valor} {q.rotulo}</option>)}
              </select>
            </div>
            <div className="campo-filtro">
              <span className="campo-filtro-rotulo">Valor total</span>
              <div className="faixa">
                <MoneyInput valor={r.valor_min} mudar={(v) => set('valor_min', v)} />
                <span>até</span>
                <MoneyInput valor={r.valor_max} mudar={(v) => set('valor_max', v)} />
              </div>
            </div>
            {CAMPOS_DATA.map((d) => (
              <DateRangeFilter key={d.chave} rotulo={d.rotulo} valor={r[d.chave]} mudar={(p) => set(d.chave, p)} />
            ))}
            <div className="campo-filtro">
              <span className="campo-filtro-rotulo">Empresa</span>
              <MultiAutocomplete valores={r.empresas ?? []} mudar={(v) => set('empresas', v)} buscar={(t) => getOpcoes('empresa', t)} />
            </div>
            <div className="campo-filtro">
              <span className="campo-filtro-rotulo">Campanha</span>
              <input className="inp" disabled placeholder="Disponível quando o campo Campanha for criado" />
            </div>
            <div className="campo-filtro">
              <span className="campo-filtro-rotulo">Fonte</span>
              <MultiAutocomplete valores={r.fontes ?? []} mudar={(v) => set('fontes', v)} buscar={(t) => getOpcoes('origem', t)} />
            </div>
            <div className="campo-filtro">
              <span className="campo-filtro-rotulo">Produto ou serviço</span>
              <MultiAutocomplete valores={r.produtos ?? []} mudar={(v) => set('produtos', v)} buscar={(t) => getOpcoes('produto', t)} />
            </div>
          </div>

          <h3 className="gaveta-titulo">Campos personalizados</h3>
          <div className="gaveta-bloco">
            <div className="campo-filtro"><span className="campo-filtro-rotulo">WhatsApp</span><input className="inp" value={r.whatsapp ?? ''} onChange={(e) => set('whatsapp', e.target.value)} placeholder="Parte do número" /></div>
            <div className="campo-filtro"><span className="campo-filtro-rotulo">Máquina(s)</span><input className="inp" value={r.maquinas_texto ?? ''} onChange={(e) => set('maquinas_texto', e.target.value)} placeholder="Ex.: 5000, laser" /></div>
            <div className="campo-filtro"><span className="campo-filtro-rotulo">Cidade</span><input className="inp" value={r.cidade ?? ''} onChange={(e) => set('cidade', e.target.value)} /></div>
            <div className="campo-filtro"><span className="campo-filtro-rotulo">E-mail</span><input className="inp" value={r.email ?? ''} onChange={(e) => set('email', e.target.value)} /></div>
            <div className="campo-filtro"><span className="campo-filtro-rotulo">Estado</span><MultiAutocomplete valores={r.estados ?? []} mudar={(v) => set('estados', v)} opcoes={ESTADOS} /></div>
            <div className="campo-filtro"><span className="campo-filtro-rotulo">Setor de atuação</span><MultiAutocomplete valores={r.setores ?? []} mudar={(v) => set('setores', v)} opcoes={SETORES} /></div>
          </div>
        </div>

        <footer className="gaveta-rodape">
          <button className="btn" onClick={() => { const l = limparFiltros(r); setR(l); setSalvo(null); aplicar(l, null) }}>Limpar filtros</button>
          <button className="btn pri" onClick={() => aplicar(r, salvo)}>Aplicar filtros</button>
        </footer>
      </aside>
    </div>
  )
}
