import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowLeft, ArrowUp, Lock, Plus, Trash2 } from 'lucide-react'
import Modal from '../components/Modal'
import { supabase, mensagemErro } from '../lib/supabase'
import { COLUNAS_PADRAO, useFunis, type Funil, type FunilEtapa } from '../lib/funis'

const CORES = ['#64748b', '#0e7490', '#1d4ed8', '#7c3aed', '#c2410c', '#a16207', '#15803d', '#b91c1c']
const TIPOS = { aberta: 'Em andamento', ganho: 'Venda (ganho)', perdido: 'Perda (exige justificativa)' }

type EtapaEd = Pick<FunilEtapa, 'nome' | 'cor' | 'tipo'> & { id?: string }

export default function ConfigurarFunis({ embutido }: { embutido?: boolean }) {
  const { funis, etapas, recarregar } = useFunis()
  const [editar, setEditar] = useState<Funil | 'novo' | null>(null)
  const [erro, setErro] = useState('')

  async function excluirFunil(f: Funil) {
    if (!confirm(`Excluir o funil "${f.nome}"? Só é possível excluir funis sem negociações. Se ele tiver negociações, use "Editar etapas" e desmarque "Funil ativo".`)) return
    setErro('')
    const { error } = await supabase.from('funis').delete().eq('id', f.id)
    if (error) setErro(mensagemErro(error)); else recarregar()
  }

  return (
    <>
      <div className="cabecalho">
        {!embutido && <Link to="/funil" className="btn link" aria-label="Voltar"><ArrowLeft size={20} /></Link>}
        <div style={{ marginRight: 'auto' }}>
          {embutido ? <h2>Meus funis</h2> : <h1>Configurar funis</h1>}
          <div className="sub">Crie funis com etapas próprias (por exemplo, Laser ou Pós-venda). O Funil Padrão segue o Método Rhino e não pode ser alterado aqui.</div>
        </div>
        <button className="btn pri" onClick={() => setEditar('novo')}><Plus size={16} /> Adicionar novo funil</button>
      </div>

      {erro && <div className="erro-box" style={{ marginBottom: 12 }}>{erro}</div>}
      <div className="grid">
        {funis.map((f) => {
          const cols = f.padrao ? COLUNAS_PADRAO.map((c) => ({ nome: c.nome, cor: c.cor })) : etapas.filter((e) => e.funil_id === f.id).sort((a, b) => a.ordem - b.ordem)
          return (
            <div key={f.id} className="card card-pad">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, flex: 1 }}>
                  {f.nome} {f.padrao && <span className="tag verde"><Lock size={11} /> Método Rhino</span>} {!f.ativo && <span className="tag vermelho">Inativo</span>}
                </h2>
                {!f.padrao && <button className="btn peq" onClick={() => setEditar(f)}>Editar etapas</button>}
                {!f.padrao && <button className="btn peq perigo" onClick={() => excluirFunil(f)}>Excluir</button>}
              </div>
              <div className="etapas-barra" style={{ marginTop: 12 }}>
                {cols.map((c, i) => <span key={i} style={{ background: c.cor + '18', color: c.cor }}>{c.nome}</span>)}
                {cols.length === 0 && <span>Sem etapas</span>}
              </div>
            </div>
          )
        })}
      </div>

      {editar && (
        <EditorFunil
          funil={editar === 'novo' ? null : editar}
          etapas={editar === 'novo' ? [] : etapas.filter((e) => e.funil_id === editar.id).sort((a, b) => a.ordem - b.ordem)}
          aoFechar={() => setEditar(null)}
          aoSalvar={async () => { setEditar(null); await recarregar() }}
        />
      )}
    </>
  )
}

function EditorFunil({ funil, etapas, aoFechar, aoSalvar }: { funil: Funil | null; etapas: FunilEtapa[]; aoFechar: () => void; aoSalvar: () => void }) {
  const [nome, setNome] = useState(funil?.nome ?? '')
  const [ativo, setAtivo] = useState(funil?.ativo ?? true)
  const [lista, setLista] = useState<EtapaEd[]>(
    etapas.length ? etapas.map((e) => ({ id: e.id, nome: e.nome, cor: e.cor, tipo: e.tipo })) : [
      { nome: 'Novo lead', cor: CORES[0], tipo: 'aberta' },
      { nome: 'Em negociação', cor: CORES[2], tipo: 'aberta' },
      { nome: 'Vendido', cor: CORES[6], tipo: 'ganho' },
      { nome: 'Perdido', cor: CORES[7], tipo: 'perdido' },
    ],
  )
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  const set = (i: number, campo: keyof EtapaEd, v: string) => setLista(lista.map((e, k) => (k === i ? { ...e, [campo]: v } : e)))
  const mover = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= lista.length) return
    const n = [...lista]; [n[i], n[j]] = [n[j], n[i]]; setLista(n)
  }

  async function salvar() {
    setErro('')
    if (!nome.trim()) return setErro('Dê um nome ao funil.')
    const validas = lista.filter((e) => e.nome.trim())
    if (validas.length === 0) return setErro('Crie pelo menos uma etapa.')
    if (validas[0].tipo !== 'aberta') return setErro('A primeira etapa precisa ser do tipo "Em andamento": é nela que as negociações novas entram.')
    setSalvando(true)
    try {
      let id = funil?.id
      if (funil) {
        const { error } = await supabase.from('funis').update({ nome: nome.trim(), ativo }).eq('id', funil.id)
        if (error) throw error
      } else {
        const { data, error } = await supabase.from('funis').insert({ nome: nome.trim(), ativo, ordem: 10 }).select('id').single()
        if (error) throw error
        id = data.id
      }
      // Remove etapas apagadas (o banco recusa se houver negociações nelas)
      const manter = new Set(validas.filter((e) => e.id).map((e) => e.id))
      for (const e of etapas) if (!manter.has(e.id)) {
        const { error } = await supabase.from('funil_etapas').delete().eq('id', e.id)
        if (error) throw error
      }
      for (const [ordem, e] of validas.entries()) {
        const dados = { funil_id: id, nome: e.nome.trim(), cor: e.cor, tipo: e.tipo, ordem }
        const { error } = e.id ? await supabase.from('funil_etapas').update(dados).eq('id', e.id) : await supabase.from('funil_etapas').insert(dados)
        if (error) throw error
      }
      aoSalvar()
    } catch (err) {
      setErro(mensagemErro(err))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Modal titulo={funil ? `Editar funil: ${funil.nome}` : 'Novo funil'} aoFechar={aoFechar} largo rodape={<><button className="btn" onClick={aoFechar}>Cancelar</button><button className="btn pri" disabled={salvando} onClick={salvar}>{salvando ? 'Salvando…' : 'Salvar funil'}</button></>}>
      <div className="grid">
        <div className="form-grid">
          <label className="campo obrig"><span>Nome do funil</span><input className="inp" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: LASER, Pós-venda" autoFocus /></label>
          <label className="check" style={{ alignSelf: 'end', paddingBottom: 8 }}><input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} /><span>Funil ativo (aparece no seletor de funis)</span></label>
        </div>
        <div>
          <h3 style={{ marginBottom: 8 }}>Etapas (na ordem do Kanban)</h3>
          <div className="grid" style={{ gap: 8 }}>
            {lista.map((e, i) => (
              <div key={e.id ?? `n${i}`} className="etapa-editor">
                <div className="etapa-ordem">
                  <button type="button" className="btn link" disabled={i === 0} onClick={() => mover(i, -1)} aria-label="Subir"><ArrowUp size={15} /></button>
                  <button type="button" className="btn link" disabled={i === lista.length - 1} onClick={() => mover(i, 1)} aria-label="Descer"><ArrowDown size={15} /></button>
                </div>
                <input className="inp" value={e.nome} onChange={(ev) => set(i, 'nome', ev.target.value)} placeholder="Nome da etapa" />
                <select className="inp" value={e.tipo} onChange={(ev) => set(i, 'tipo', ev.target.value)}>
                  {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <div className="cores">
                  {CORES.map((c) => <button key={c} type="button" className={`cor ${e.cor === c ? 'on' : ''}`} style={{ background: c }} onClick={() => set(i, 'cor', c)} aria-label={`Cor ${c}`} />)}
                </div>
                <button type="button" className="btn peq perigo" onClick={() => setLista(lista.filter((_, k) => k !== i))} aria-label="Excluir etapa"><Trash2 size={14} /></button>
              </div>
            ))}
          </div>
          <button type="button" className="btn peq" style={{ marginTop: 10 }} onClick={() => setLista([...lista, { nome: '', cor: CORES[1], tipo: 'aberta' }])}><Plus size={14} /> Adicionar etapa</button>
        </div>
        <div className="aviso-box">
          Nos funis criados aqui, o vendedor pode mover a negociação para qualquer etapa. As regras de avanço do Método Rhino valem só no Funil Padrão. Uma etapa com negociações não pode ser excluída: mova as negociações antes.
        </div>
        {erro && <div className="erro-box">{erro}</div>}
      </div>
    </Modal>
  )
}
