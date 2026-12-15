import { useState, type FormEvent } from 'react'
import Modal from './Modal'
import { supabase, mensagemErro } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { ESTADOS, ORIGENS, PRODUTOS, SETORES } from '../lib/funil'
import type { Lead } from '../lib/types'

type Campos = Pick<Lead, 'nome' | 'empresa' | 'cnpj' | 'telefone' | 'whatsapp' | 'email' | 'cidade' | 'estado' | 'setor' | 'origem' | 'produto_interesse' | 'maquina_interesse' | 'valor_estimado' | 'vendedor_id'>

const VAZIO: Campos = {
  nome: '', empresa: '', cnpj: '', telefone: '', whatsapp: '', email: '', cidade: '', estado: '',
  setor: '', origem: '', produto_interesse: '', maquina_interesse: '', valor_estimado: null, vendedor_id: '',
}

export default function LeadForm({ lead, aoFechar, aoSalvar }: { lead?: Lead; aoFechar: () => void; aoSalvar: (id: string) => void }) {
  const { perfil, usuarios, ehGestao } = useAuth()
  const [f, setF] = useState<Campos>(() => {
    if (!lead) return { ...VAZIO, vendedor_id: perfil!.id }
    const c = { ...VAZIO }
    for (const k of Object.keys(VAZIO) as (keyof Campos)[]) (c as Record<string, unknown>)[k] = lead[k] ?? (k === 'valor_estimado' ? null : '')
    return c
  })
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const vendedores = usuarios.filter((u) => u.ativo)

  const set = (k: keyof Campos, v: string | number | null) => setF((x) => ({ ...x, [k]: v }))

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    if (!f.nome.trim()) return setErro('Informe o nome do contato.')
    if (!f.telefone?.trim() && !f.whatsapp?.trim()) return setErro('Informe telefone ou WhatsApp.')
    setSalvando(true)
    const dados: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(f)) dados[k] = typeof v === 'string' ? v.trim() || null : v
    if (!ehGestao) delete dados.vendedor_id
    if (lead && dados.vendedor_id === lead.vendedor_id) delete dados.vendedor_id
    const res = lead
      ? await supabase.from('leads').update(dados).eq('id', lead.id).select('id').single()
      : await supabase.from('leads').insert({ ...dados, vendedor_id: ehGestao ? f.vendedor_id : perfil!.id }).select('id').single()
    setSalvando(false)
    if (res.error) return setErro(mensagemErro(res.error))
    aoSalvar(res.data.id)
  }

  const Sel = ({ k, opcoes }: { k: keyof Campos; opcoes: string[] }) => (
    <select className="inp" value={(f[k] as string) ?? ''} onChange={(e) => set(k, e.target.value)}>
      <option value="">Selecione…</option>
      {opcoes.map((o) => <option key={o}>{o}</option>)}
    </select>
  )
  const Txt = ({ k, tipo = 'text' }: { k: keyof Campos; tipo?: string }) => (
    <input className="inp" type={tipo} value={(f[k] as string) ?? ''} onChange={(e) => set(k, e.target.value)} />
  )

  return (
    <Modal
      titulo={lead ? 'Editar lead' : 'Novo lead'}
      aoFechar={aoFechar}
      largo
      rodape={
        <>
          <button className="btn" type="button" onClick={aoFechar}>Cancelar</button>
          <button className="btn pri" form="form-lead" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </>
      }
    >
      <form id="form-lead" onSubmit={salvar}>
        <fieldset>
          <legend>Dados do cliente</legend>
          <div className="form-grid">
            <label className="campo obrig"><span>Nome do contato</span>{Txt({ k: 'nome' })}</label>
            <label className="campo"><span>Empresa</span>{Txt({ k: 'empresa' })}</label>
            <label className="campo"><span>CNPJ</span>{Txt({ k: 'cnpj' })}</label>
            <label className="campo"><span>Telefone</span>{Txt({ k: 'telefone', tipo: 'tel' })}</label>
            <label className="campo"><span>WhatsApp</span>{Txt({ k: 'whatsapp', tipo: 'tel' })}</label>
            <label className="campo"><span>E-mail</span>{Txt({ k: 'email', tipo: 'email' })}</label>
            <label className="campo"><span>Cidade</span>{Txt({ k: 'cidade' })}</label>
            <label className="campo"><span>Estado</span>{Sel({ k: 'estado', opcoes: ESTADOS })}</label>
            <label className="campo"><span>Setor de atuação</span>{Sel({ k: 'setor', opcoes: SETORES })}</label>
          </div>
        </fieldset>
        <fieldset>
          <legend>Origem e interesse</legend>
          <div className="form-grid">
            <label className="campo"><span>Origem do lead</span>{Sel({ k: 'origem', opcoes: ORIGENS })}</label>
            <label className="campo"><span>Interesse</span>{Sel({ k: 'produto_interesse', opcoes: PRODUTOS })}</label>
            <label className="campo"><span>Máquina (modelo e configuração)</span>{Txt({ k: 'maquina_interesse' })}</label>
            <label className="campo">
              <span>Valor estimado (R$)</span>
              <input className="inp" type="number" min="0" step="100" value={f.valor_estimado ?? ''} onChange={(e) => set('valor_estimado', e.target.value === '' ? null : Number(e.target.value))} />
            </label>
            {ehGestao && (
              <label className="campo obrig">
                <span>Vendedor responsável</span>
                <select className="inp" value={f.vendedor_id} onChange={(e) => set('vendedor_id', e.target.value)} required>
                  {vendedores.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                </select>
              </label>
            )}
          </div>
        </fieldset>
        {erro && <div className="erro-box">{erro}</div>}
      </form>
    </Modal>
  )
}
