import { useEffect, useState, type FormEvent } from 'react'
import Modal from './Modal'
import MaquinasEditor from './MaquinasEditor'
import { supabase, mensagemErro } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { carregarMaquinas, salvarMaquinas } from '../lib/data'
import { ESTADOS, ORIGENS, SETORES, type MaquinaLead } from '../lib/funil'
import { QUALIFICACOES } from '../lib/filtros'
import { FUNIL_PADRAO_ID, useFunis } from '../lib/funis'
import type { Lead } from '../lib/types'

type Campos = Pick<Lead, 'nome' | 'whatsapp' | 'email' | 'cidade' | 'estado' | 'setor' | 'origem' | 'previsao_fechamento'> & { qualificacao: string }
const VAZIO: Campos = { nome: '', whatsapp: '', email: '', cidade: '', estado: '', setor: '', origem: '', previsao_fechamento: '', qualificacao: '' }

/** Quando cada campo passa a ser obrigatório no Funil Padrão. */
const QUANDO: Partial<Record<keyof Campos | 'maquinas', string>> = {
  whatsapp: 'obrigatório em Qualificação',
  setor: 'obrigatório em Andamento',
  origem: 'obrigatório em Andamento',
  email: 'obrigatório em Proposta enviada',
  cidade: 'obrigatório em Proposta enviada',
  estado: 'obrigatório em Proposta enviada',
  maquinas: 'obrigatório em Proposta enviada',
}

export default function LeadForm({ lead, funilId = FUNIL_PADRAO_ID, aoFechar, aoSalvar }: { lead?: Lead; funilId?: string; aoFechar: () => void; aoSalvar: (id: string) => void }) {
  const { perfil } = useAuth()
  const { nomeFunil } = useFunis()
  const [f, setF] = useState<Campos>(() => {
    if (!lead) return { ...VAZIO }
    const c = { ...VAZIO }
    for (const k of Object.keys(VAZIO) as (keyof Campos)[]) c[k] = lead[k as keyof Lead] == null ? '' : String(lead[k as keyof Lead])
    if (!c.whatsapp && lead.telefone) c.whatsapp = lead.telefone
    return c
  })
  const [maquinas, setMaquinas] = useState<MaquinaLead[]>([])
  const [carregou, setCarregou] = useState(!lead)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (lead) carregarMaquinas(lead.id).then((m) => { setMaquinas(m); setCarregou(true) }).catch((e) => setErro(mensagemErro(e)))
  }, [lead])

  const set = (k: keyof Campos, v: string) => setF((x) => ({ ...x, [k]: v }))

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    if (!f.nome?.trim()) return setErro('Informe o nome do contato.')
    setSalvando(true)
    try {
      const dados: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(f)) dados[k] = typeof v === 'string' ? v.trim() || null : v
      dados.qualificacao = f.qualificacao ? Number(f.qualificacao) : null
      let id = lead?.id
      if (lead) {
        const { error } = await supabase.from('leads').update(dados).eq('id', lead.id)
        if (error) throw error
      } else {
        // Vendedor responsável = quem está cadastrando
        const { data, error } = await supabase.from('leads').insert({ ...dados, vendedor_id: perfil!.id, funil_id: funilId }).select('id').single()
        if (error) throw error
        id = data.id
      }
      await salvarMaquinas(id!, maquinas)
      aoSalvar(id!)
    } catch (err) {
      setErro(mensagemErro(err))
    } finally {
      setSalvando(false)
    }
  }

  const rotulo = (texto: string, k: keyof Campos | 'maquinas', obrig = false) => (
    <span>
      {texto}{obrig && <b style={{ color: 'var(--vermelho)' }}> *</b>}
      {QUANDO[k] && <small style={{ color: 'var(--mut)', fontWeight: 400 }}> · {QUANDO[k]}</small>}
    </span>
  )
  const Txt = (k: keyof Campos, tipo = 'text') => <input className="inp" type={tipo} value={f[k] ?? ''} onChange={(e) => set(k, e.target.value)} />
  const Sel = (k: keyof Campos, opcoes: string[]) => (
    <select className="inp" value={f[k] ?? ''} onChange={(e) => set(k, e.target.value)}>
      <option value="">Selecione…</option>
      {opcoes.map((o) => <option key={o}>{o}</option>)}
    </select>
  )

  return (
    <Modal
      titulo={lead ? 'Editar lead' : 'Novo lead'}
      aoFechar={aoFechar}
      largo
      rodape={
        <>
          <button className="btn" type="button" onClick={aoFechar}>Cancelar</button>
          <button className="btn pri" form="form-lead" disabled={salvando || !carregou}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </>
      }
    >
      <form id="form-lead" onSubmit={salvar}>
        <fieldset>
          <legend>Dados do cliente</legend>
          <div className="form-grid">
            <label className="campo">{rotulo('Nome do contato', 'nome', true)}{Txt('nome')}</label>
            <label className="campo">{rotulo('WhatsApp', 'whatsapp')}{Txt('whatsapp', 'tel')}</label>
            <label className="campo">{rotulo('E-mail', 'email')}{Txt('email', 'email')}</label>
            <label className="campo">{rotulo('Cidade', 'cidade')}{Txt('cidade')}</label>
            <label className="campo">{rotulo('Estado', 'estado')}{Sel('estado', ESTADOS)}</label>
            <label className="campo">{rotulo('Setor de atuação', 'setor')}{Sel('setor', SETORES)}</label>
            <label className="campo">{rotulo('Origem do lead', 'origem')}{Sel('origem', ORIGENS)}</label>
            <label className="campo"><span>Qualificação</span>
              <select className="inp" value={f.qualificacao} onChange={(e) => set('qualificacao', e.target.value)}>
                <option value="">Não informada</option>
                {QUALIFICACOES.map((q) => <option key={q.valor} value={q.valor}>{q.valor} · {q.rotulo}</option>)}
              </select>
            </label>
            <label className="campo"><span>Previsão de fechamento</span>{Txt('previsao_fechamento', 'date')}</label>
          </div>
        </fieldset>
        <fieldset>
          <legend>Máquinas e valores</legend>
          <p className="sub" style={{ margin: '0 0 8px' }}>{rotulo('Adicione uma ou mais máquinas, cada uma com o seu valor', 'maquinas')}</p>
          {carregou ? <MaquinasEditor linhas={maquinas} mudar={setMaquinas} /> : <div className="sub">Carregando máquinas…</div>}
        </fieldset>
        {!lead && <p className="sub">Funil: <b>{nomeFunil(funilId)}</b> · Vendedor responsável: <b>{perfil?.nome}</b> (quem está cadastrando).</p>}
        {erro && <div className="erro-box">{erro}</div>}
      </form>
    </Modal>
  )
}
