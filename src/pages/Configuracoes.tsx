import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Ban, Columns3, Cog, Megaphone, Plus, Search, Trash2, Users, Wrench, Factory, PlugZap } from 'lucide-react'
import ConfigurarFunis from './ConfigurarFunis'
import Usuarios from './Usuarios'
import IntegracaoRD from './IntegracaoRD'
import { supabase, mensagemErro } from '../lib/supabase'
import { carregarOpcoes } from '../lib/opcoes'
import type { Opcao } from '../lib/funil'

type Aba = 'funis' | 'usuarios' | 'maquinas' | 'fontes' | 'motivos' | 'segmentos' | 'rd'

const LISTAS: Record<'maquinas' | 'fontes' | 'motivos' | 'segmentos', { tipo: Opcao['tipo']; titulo: string; singular: string; ajuda: string; comDescricao?: boolean }> = {
  maquinas: { tipo: 'maquina', titulo: 'Máquinas', singular: 'máquina', ajuda: 'Aparecem como sugestão no cadastro do lead e no filtro de máquinas.' },
  fontes: { tipo: 'origem', titulo: 'Fontes', singular: 'fonte', ajuda: 'De onde o lead veio. Aparecem no campo "Origem do lead" e nos filtros.' },
  motivos: { tipo: 'motivo_perda', titulo: 'Motivos de perda', singular: 'motivo', ajuda: 'Justificativas para desqualificar ou perder uma negociação. A descrição orienta o vendedor sobre quando usar.', comDescricao: true },
  segmentos: { tipo: 'setor', titulo: 'Segmentos', singular: 'segmento', ajuda: 'Setor de atuação do cliente. Obrigatório para entrar em Em andamento.' },
}

const ABAS: { chave: Aba; rotulo: string; icone: React.ReactNode }[] = [
  { chave: 'funis', rotulo: 'Funis', icone: <Columns3 size={16} /> },
  { chave: 'usuarios', rotulo: 'Usuários', icone: <Users size={16} /> },
  { chave: 'maquinas', rotulo: 'Máquinas', icone: <Wrench size={16} /> },
  { chave: 'fontes', rotulo: 'Fontes', icone: <Megaphone size={16} /> },
  { chave: 'motivos', rotulo: 'Motivos de perda', icone: <Ban size={16} /> },
  { chave: 'segmentos', rotulo: 'Segmentos', icone: <Factory size={16} /> },
  { chave: 'rd', rotulo: 'Integração RD Station', icone: <PlugZap size={16} /> },
]

export default function Configuracoes() {
  const [params, setParams] = useSearchParams()
  const aba = (ABAS.find((a) => a.chave === params.get('aba'))?.chave ?? 'funis') as Aba

  return (
    <>
      <div className="cabecalho">
        <div style={{ marginRight: 'auto' }}>
          <h1><Cog size={22} style={{ verticalAlign: -3 }} /> Painel de configurações</h1>
          <div className="sub">Funis, usuários, as listas usadas no cadastro das negociações e a integração com o RD Station.</div>
        </div>
      </div>
      <div className="config-abas" role="tablist">
        {ABAS.map((a) => (
          <button key={a.chave} role="tab" aria-selected={aba === a.chave} className={aba === a.chave ? 'on' : ''} onClick={() => setParams({ aba: a.chave }, { replace: true })}>
            {a.icone} {a.rotulo}
          </button>
        ))}
      </div>
      {aba === 'funis' && <ConfigurarFunis embutido />}
      {aba === 'usuarios' && <Usuarios embutido />}
      {aba === 'rd' && <IntegracaoRD />}
      {aba in LISTAS && <ListaOpcoes key={aba} {...LISTAS[aba as keyof typeof LISTAS]} />}
    </>
  )
}

function ListaOpcoes({ tipo, titulo, singular, ajuda, comDescricao }: { tipo: Opcao['tipo']; titulo: string; singular: string; ajuda: string; comDescricao?: boolean }) {
  const [itens, setItens] = useState<Opcao[] | null>(null)
  const [nome, setNome] = useState('')
  const [descricao, setDescricao] = useState('')
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  const carregar = () => carregarOpcoes().then((l) => setItens(l.filter((o) => o.tipo === tipo))).catch((e) => setErro(mensagemErro(e)))
  useEffect(() => { carregar() }, [tipo]) // eslint-disable-line react-hooks/exhaustive-deps

  async function adicionar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    if (!nome.trim()) return
    if (itens?.some((i) => i.nome.trim().toLowerCase() === nome.trim().toLowerCase())) return setErro(`Já existe ${singular === 'máquina' || singular === 'fonte' ? 'uma' : 'um'} ${singular} com esse nome.`)
    setSalvando(true)
    const ordem = Math.max(0, ...(itens ?? []).map((i) => i.ordem)) + 1
    const { error } = await supabase.from('opcoes').insert({ tipo, nome: nome.trim(), descricao: comDescricao ? descricao.trim() || null : null, ordem })
    setSalvando(false)
    if (error) return setErro(mensagemErro(error))
    setNome('')
    setDescricao('')
    carregar()
  }

  async function excluir(o: Opcao) {
    if (!confirm(`Excluir "${o.nome}"? As negociações que já usam esse valor continuam com ele; ele só deixa de aparecer nas opções.`)) return
    setErro('')
    const { error } = await supabase.from('opcoes').delete().eq('id', o.id)
    if (error) return setErro(mensagemErro(error))
    carregar()
  }

  const b = busca.trim().toLowerCase()
  const visiveis = (itens ?? []).filter((i) => !b || i.nome.toLowerCase().includes(b))

  return (
    <div className="card card-pad config-lista">
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0 }}>{titulo}</h2>
        <span className="sub" style={{ margin: 0 }}>{itens ? `${itens.length} ${itens.length === 1 ? 'item' : 'itens'}` : ''}</span>
      </div>
      <p className="sub" style={{ marginTop: 4 }}>{ajuda}</p>

      <form className="config-adicionar" onSubmit={adicionar}>
        <input className="inp" placeholder={`Nome ${singular === 'máquina' || singular === 'fonte' ? 'da' : 'do'} ${singular}`} value={nome} onChange={(e) => setNome(e.target.value)} />
        {comDescricao && <input className="inp" placeholder="Quando usar (opcional)" value={descricao} onChange={(e) => setDescricao(e.target.value)} />}
        <button className="btn pri" disabled={!nome.trim() || salvando}><Plus size={16} /> Adicionar</button>
      </form>
      {erro && <div className="erro-box" style={{ margin: '10px 0' }}>{erro}</div>}

      {(itens?.length ?? 0) > 8 && (
        <div className="mat-busca" style={{ margin: '12px 0 4px' }}>
          <Search size={16} />
          <input placeholder="Buscar…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
      )}

      {!itens ? <div className="carregando">Carregando…</div> : visiveis.length === 0 ? <div className="vazio">Nenhum item{b ? ' encontrado' : ''}.</div> : (
        <ul className="config-itens">
          {visiveis.map((o) => (
            <li key={o.id}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{o.nome}</b>
                {o.descricao && <div className="sub" style={{ marginTop: 2 }}>{o.descricao}</div>}
              </div>
              <button className="btn peq perigo" onClick={() => excluir(o)} title={`Excluir ${o.nome}`}><Trash2 size={14} /> Excluir</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
