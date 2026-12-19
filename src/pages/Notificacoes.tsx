import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, CheckCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { fmtDataHora } from '../lib/format'

interface Notificacao { id: string; titulo: string; mensagem: string | null; lead_id: string | null; lida: boolean; created_at: string }

export default function Notificacoes() {
  const { perfil } = useAuth()
  const [itens, setItens] = useState<Notificacao[] | null>(null)
  const nav = useNavigate()

  const carregar = () => supabase.from('notificacoes').select('*').order('created_at', { ascending: false }).limit(200).then(({ data }) => setItens((data ?? []) as Notificacao[]))
  useEffect(() => { carregar() }, [])

  async function marcarTodas() {
    await supabase.from('notificacoes').update({ lida: true }).eq('usuario_id', perfil!.id).eq('lida', false)
    carregar()
    window.dispatchEvent(new Event('notificacoes-lidas'))
  }

  async function abrir(n: Notificacao) {
    if (!n.lida) {
      await supabase.from('notificacoes').update({ lida: true }).eq('id', n.id)
      window.dispatchEvent(new Event('notificacoes-lidas'))
    }
    if (n.lead_id) nav(`/leads/${n.lead_id}`); else carregar()
  }

  const naoLidas = itens?.filter((n) => !n.lida).length ?? 0

  return (
    <>
      <div className="cabecalho">
        <div style={{ marginRight: 'auto' }}>
          <h1>Notificações</h1>
          <div className="sub">Avisos das automações e leads que você recebeu.</div>
        </div>
        <button className="btn" disabled={naoLidas === 0} onClick={marcarTodas}><CheckCheck size={16} /> Marcar todas como lidas</button>
      </div>
      <div className="card">
        {!itens ? <div className="carregando">Carregando…</div> : itens.length === 0 ? (
          <div className="vazio"><Bell size={28} /><br />Nenhuma notificação.</div>
        ) : (
          <ul className="notif-lista">
            {itens.map((n) => (
              <li key={n.id} className={n.lida ? '' : 'nova'} onClick={() => abrir(n)}>
                <span className="notif-ponto" />
                <div style={{ flex: 1 }}>
                  <b>{n.titulo}</b>
                  {n.mensagem && <div>{n.mensagem}</div>}
                  <div className="sub" style={{ marginTop: 2 }}>{fmtDataHora(n.created_at)}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}
