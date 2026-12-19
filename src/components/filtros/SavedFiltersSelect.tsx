import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react'
import Modal from '../Modal'
import { useAuth } from '../../lib/auth'
import { supabase, mensagemErro } from '../../lib/supabase'
import { listarSalvos, PREDEFINIDOS, semVazios, type DealFilters, type FiltroSalvo } from '../../lib/filtros'

/** Guarda tudo menos o funil (o filtro salvo vale em qualquer funil). */
const paraSalvar = (f: DealFilters) => { const { funil_id: _, ...resto } = semVazios(f); return resto }

export default function SavedFiltersSelect({ selecionado, rascunho, aoEscolher }: {
  selecionado: string | null
  rascunho: DealFilters
  aoEscolher: (id: string | null, filtros: Partial<DealFilters> | null) => void
}) {
  const { perfil, ehAdmin } = useAuth()
  const [salvos, setSalvos] = useState<FiltroSalvo[]>([])
  const [aberto, setAberto] = useState(false)
  const [busca, setBusca] = useState('')
  const [modal, setModal] = useState<null | 'criar' | 'editar'>(null)
  const ref = useRef<HTMLDivElement>(null)

  const recarregar = () => listarSalvos().then(setSalvos).catch(() => setSalvos([]))
  useEffect(() => { recarregar() }, [])
  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false) }
    document.addEventListener('mousedown', fora)
    return () => document.removeEventListener('mousedown', fora)
  }, [aberto])

  const atual = salvos.find((s) => s.id === selecionado)
  const pre = PREDEFINIDOS.find((p) => p.id === selecionado)
  const rotulo = atual?.nome ?? pre?.nome ?? 'Nenhum'
  const b = busca.trim().toLowerCase()
  const podeEditar = !!atual && (atual.user_id === perfil?.id)
  const podeExcluir = !!atual && (atual.user_id === perfil?.id || ehAdmin)

  async function excluir() {
    if (!atual || !confirm(`Excluir o filtro salvo "${atual.nome}"?`)) return
    const { error } = await supabase.from('saved_filters').delete().eq('id', atual.id)
    if (error) return alert(mensagemErro(error))
    aoEscolher(null, null)
    recarregar()
  }

  return (
    <div className="salvos">
      <span className="campo-filtro-rotulo">Filtros salvos</span>
      <div className="salvos-linha">
        <div className="salvos-select" ref={ref}>
          <button type="button" className="dd-botao" onClick={() => setAberto(!aberto)}>
            <span className="dd-rotulo">{rotulo}</span>
            <ChevronDown size={16} className="dd-seta" />
          </button>
          {aberto && (
            <div className="dd-painel" style={{ width: '100%', minWidth: 300 }}>
              <div className="dd-busca"><input className="inp" placeholder="Pesquisar" value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus /></div>
              <div className="dd-rolagem" style={{ maxHeight: 320 }}>
                <div className="dd-secao">Filtros salvos</div>
                <button type="button" className={`dd-opcao ${!selecionado ? 'on' : ''}`} onClick={() => { aoEscolher(null, null); setAberto(false) }}><span>Nenhum</span></button>
                {salvos.filter((s) => s.nome.toLowerCase().includes(b)).map((s) => (
                  <button key={s.id} type="button" className={`dd-opcao ${s.id === selecionado ? 'on' : ''}`} onClick={() => { aoEscolher(s.id, s.filtros); setAberto(false) }}>
                    <span>{s.nome}{s.compartilhado && <small className="sub"> · equipe</small>}</span>
                  </button>
                ))}
                <div className="dd-secao">Filtros predefinidos</div>
                {PREDEFINIDOS.filter((p) => p.nome.toLowerCase().includes(b)).map((p) => (
                  <button key={p.id} type="button" className={`dd-opcao ${p.id === selecionado ? 'on' : ''}`} onClick={() => { aoEscolher(p.id, p.filtros()); setAberto(false) }}><span>{p.nome}</span></button>
                ))}
              </div>
            </div>
          )}
        </div>
        <button type="button" className="btn peq" title="Editar filtro salvo" disabled={!podeEditar} onClick={() => setModal('editar')}><Pencil size={14} /></button>
        <button type="button" className="btn peq perigo" title="Excluir filtro salvo" disabled={!podeExcluir} onClick={excluir}><Trash2 size={14} /></button>
        <button type="button" className="btn peq" onClick={() => setModal('criar')}><Plus size={14} /> Criar</button>
      </div>
      {modal && (
        <SalvarFiltro
          existente={modal === 'editar' ? atual : undefined}
          filtros={paraSalvar(rascunho)}
          aoFechar={() => setModal(null)}
          aoSalvar={async (id) => { setModal(null); await recarregar(); const s = (await listarSalvos()).find((x) => x.id === id); if (s) aoEscolher(s.id, s.filtros) }}
        />
      )}
    </div>
  )
}

function SalvarFiltro({ existente, filtros, aoFechar, aoSalvar }: { existente?: FiltroSalvo; filtros: Partial<DealFilters>; aoFechar: () => void; aoSalvar: (id: string) => void }) {
  const [nome, setNome] = useState(existente?.nome ?? '')
  const [compartilhado, setCompartilhado] = useState(existente?.compartilhado ?? false)
  const [atualizar, setAtualizar] = useState(true)
  const [erro, setErro] = useState('')

  async function salvar() {
    if (!nome.trim()) return setErro('Dê um nome ao filtro.')
    const dados: Record<string, unknown> = { nome: nome.trim(), compartilhado }
    if (!existente || atualizar) dados.filtros = filtros
    const res = existente
      ? await supabase.from('saved_filters').update(dados).eq('id', existente.id).select('id').single()
      : await supabase.from('saved_filters').insert(dados).select('id').single()
    if (res.error) return setErro(mensagemErro(res.error))
    aoSalvar(res.data.id)
  }

  return (
    <Modal titulo={existente ? 'Editar filtro salvo' : 'Salvar filtro'} aoFechar={aoFechar} rodape={<><button className="btn" onClick={aoFechar}>Cancelar</button><button className="btn pri" onClick={salvar}>Salvar</button></>}>
      <div className="grid">
        <label className="campo"><span>Nome do filtro</span><input className="inp" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: VENDAS DO MÊS" autoFocus /></label>
        {existente && <label className="check"><input type="checkbox" checked={atualizar} onChange={(e) => setAtualizar(e.target.checked)} /><span>Atualizar com a combinação de filtros atual</span></label>}
        <label className="check"><input type="checkbox" checked={compartilhado} onChange={(e) => setCompartilhado(e.target.checked)} /><span>Compartilhar com a equipe (todos os usuários veem este filtro)</span></label>
        <p className="sub" style={{ margin: 0 }}>O filtro guarda status, responsável, ordenação e os filtros do painel. Ele vale para qualquer funil.</p>
        {erro && <div className="erro-box">{erro}</div>}
      </div>
    </Modal>
  )
}
