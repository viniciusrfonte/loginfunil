import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Link2, Loader2, PauseCircle, PlayCircle, PlugZap, RefreshCw, Zap } from 'lucide-react'
import { acaoRD, carregarIntegracao, FASES, type EstadoRD, type EtapaRD, type LogRD, type UsuarioRD } from '../lib/rd'
import { etapa } from '../lib/funil'
import { recarregarFunis, useFunis } from '../lib/funis'
import { useAuth } from '../lib/auth'
import { fmtDataHora, fmtNum, tempoRelativo } from '../lib/format'

type Teste = { funis: { nome: string; etapas: string[] }[]; ignorados?: string[]; usuarios: { nome: string; email: string }[]; negociacoes: number | null }

export default function IntegracaoRD() {
  const [estado, setEstado] = useState<EstadoRD | null>(null)
  const [etapas, setEtapas] = useState<EtapaRD[]>([])
  const [usuarios, setUsuarios] = useState<UsuarioRD[]>([])
  const [log, setLog] = useState<LogRD[]>([])
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [teste, setTeste] = useState<Teste | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [importando, setImportando] = useState(false)
  const parar = useRef(false)
  const { funis, colunasDe } = useFunis()
  const { usuarios: perfis } = useAuth()

  const carregar = () => carregarIntegracao().then((r) => { setEstado(r.estado); setEtapas(r.etapas); setUsuarios(r.usuarios); setLog(r.log) }).catch((e) => setErro(e.message))
  useEffect(() => { carregar(); return () => { parar.current = true } }, [])

  const fase = estado?.fase ?? 'parado'
  const ligada = !!estado?.ativo && fase !== 'parado'
  const emImportacao = ligada && fase !== 'concluido'
  const jaImportou = fase !== 'parado'

  async function executar(nome: string, f: () => Promise<void>) {
    setErro(''); setAviso(''); setOcupado(nome)
    try { await f() } catch (e) { setErro((e as Error).message) } finally { setOcupado(null); carregar() }
  }

  // Enquanto a tela estiver aberta, a importação anda sem esperar o agendador.
  async function continuarImportacao() {
    parar.current = false
    setImportando(true)
    try {
      for (let i = 0; i < 400 && !parar.current; i++) {
        const r = await acaoRD('continuar')
        await carregar()
        if (r.ok === false) { setErro(r.erro); break }
        if (!r.importacao && !r.ocupado) break
        if (r.ocupado) await new Promise((ok) => setTimeout(ok, 10_000))
      }
      recarregarFunis()
    } catch (e) { setErro((e as Error).message) } finally { setImportando(false) }
  }

  const nomeFunil = (id: string | null) => funis.find((f) => f.id === id)?.nome ?? '—'
  const nomeEtapa = (e: EtapaRD) => e.etapa ? `${e.etapa}. ${etapa(e.etapa).nome}` : colunasDe(e.funil_id ?? '').find((c) => c.chave === e.etapa_id)?.nome ?? '—'
  const porFunil = etapas.reduce<Record<string, EtapaRD[]>>((acc, e) => { (acc[e.rd_pipeline_id] ??= []).push(e); return acc }, {})
  const semUsuario = usuarios.filter((u) => !u.profile_id && u.ativo !== false)

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="card card-pad">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <PlugZap size={28} color="var(--verde)" />
          <div style={{ marginRight: 'auto' }}>
            <h2 style={{ margin: 0 }}>Integração com o RD Station CRM</h2>
            <div className="sub">Cópia só de ida do <b>FUNIL 2027</b>: as negociações desse funil no RD, com anotações e tarefas, aparecem aqui. Nada daqui é enviado para o RD.</div>
          </div>
          <span className={`tag ${ligada && fase === 'concluido' ? 'verde' : emImportacao ? 'amarelo' : ''}`} style={{ fontSize: 13 }}>
            {ligada && fase === 'concluido' ? <CheckCircle2 size={13} /> : emImportacao ? <Loader2 size={13} className="girar" /> : <PauseCircle size={13} />} {!ligada && jaImportou ? 'Pausada' : FASES[fase]}
          </span>
        </div>

        {erro && <div className="erro" style={{ marginTop: 12 }}>{erro}</div>}
        {aviso && <div className="aviso-box" style={{ marginTop: 12 }}>{aviso}</div>}
        {estado?.ultimo_erro && !erro && (
          <div className="erro" style={{ marginTop: 12 }}><AlertTriangle size={14} style={{ verticalAlign: -2 }} /> Último erro ({tempoRelativo(estado.ultimo_erro_em)}): {estado.ultimo_erro}</div>
        )}

        <div className="kpis" style={{ marginTop: 16 }}>
          <div className="card kpi"><small>Negociações copiadas</small><b>{fmtNum(estado?.negociacoes ?? 0)}</b></div>
          <div className="card kpi"><small>Anotações e interações</small><b>{fmtNum(estado?.anotacoes ?? 0)}</b></div>
          <div className="card kpi"><small>Tarefas</small><b>{fmtNum(estado?.tarefas ?? 0)}</b></div>
          <div className="card kpi"><small>Última conferência</small><b style={{ fontSize: 16 }}>{estado?.ultima_sincronizacao ? tempoRelativo(estado.ultima_sincronizacao) : '—'}</b></div>
        </div>

        {ligada && (
          <div className="sub" style={{ marginTop: 10 }}>
            {estado?.webhooks ? <><Zap size={13} style={{ verticalAlign: -2 }} /> Webhooks ligados: novidades do RD chegam na hora, e há uma conferência a cada 5 minutos.</> : 'Sem webhooks: o CRM confere o RD a cada 5 minutos.'}
            {estado?.inicio_importacao && <> · Importação iniciada em {fmtDataHora(estado.inicio_importacao)}{estado.fim_importacao ? `, concluída em ${fmtDataHora(estado.fim_importacao)}` : ''}.</>}
            {emImportacao && estado?.janela && <> · Lendo o mês de {new Date(estado.janela + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}.</>}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
          <button className="btn" disabled={!!ocupado} onClick={() => executar('testar', async () => setTeste(await acaoRD('testar')))}>
            {ocupado === 'testar' ? <Loader2 size={15} className="girar" /> : <Link2 size={15} />} Testar conexão
          </button>
          {!ligada ? (
            <button className="btn pri" disabled={!!ocupado} onClick={() => executar('ativar', async () => {
              if (!jaImportou && !confirm('Ligar a cópia do RD Station? As negociações do FUNIL 2027, com anotações e tarefas, serão copiadas para cá. Nada é alterado no RD.')) return
              const r = await acaoRD('ativar')
              if (r.aviso) setAviso(r.aviso)
              await carregar()
              continuarImportacao()
            })}>
              <PlayCircle size={15} /> {jaImportou ? 'Retomar cópia' : 'Ligar e importar'}
            </button>
          ) : (
            <>
              {emImportacao && (importando
                ? <button className="btn" onClick={() => { parar.current = true }}><Loader2 size={15} className="girar" /> Importando… (parar)</button>
                : <button className="btn pri" onClick={continuarImportacao}><RefreshCw size={15} /> Continuar importação agora</button>)}
              {fase === 'concluido' && (
                <button className="btn" disabled={!!ocupado} onClick={() => executar('continuar', async () => { const r = await acaoRD('continuar'); if (r.ok === false) throw new Error(r.erro); setAviso(r.ocupado ? 'Uma conferência já está em andamento.' : `Conferência feita: ${r.negociacoes ?? 0} negociação(ões), ${r.anotacoes ?? 0} anotação(ões) e ${r.tarefas ?? 0} tarefa(s) atualizadas.`) })}>
                  {ocupado === 'continuar' ? <Loader2 size={15} className="girar" /> : <RefreshCw size={15} />} Conferir agora
                </button>
              )}
              {!estado?.webhooks && fase === 'concluido' && (
                <button className="btn" disabled={!!ocupado} onClick={() => executar('webhooks', async () => { const r = await acaoRD('ativar'); setAviso(r.aviso ?? (r.webhooks ? 'Webhooks ligados.' : '')) })}>
                  <Zap size={15} /> Tentar ligar webhooks
                </button>
              )}
              <button className="btn perigo" disabled={!!ocupado} onClick={() => executar('pausar', async () => {
                if (!confirm('Pausar a cópia? As negociações já copiadas continuam aqui, mas param de ser atualizadas.')) return
                parar.current = true
                await acaoRD('pausar')
              })}>
                <PauseCircle size={15} /> Pausar cópia
              </button>
            </>
          )}
        </div>
        {emImportacao && !importando && <div className="sub" style={{ marginTop: 8 }}>A importação também continua sozinha, a cada 5 minutos, mesmo com esta tela fechada.</div>}
        {!ligada && jaImportou && (
          <div className="sub" style={{ marginTop: 8 }}>Cópia pausada. Ao ligar de novo, o CRM traz o que mudou no RD desde a última conferência.</div>
        )}
      </div>

      {teste && (
        <div className="card card-pad">
          <h3 style={{ marginTop: 0 }}><CheckCircle2 size={18} color="var(--verde)" style={{ verticalAlign: -3 }} /> Conexão com o RD funcionando</h3>
          <p className="sub">Será copiado: {teste.funis.map((f) => f.nome).join(', ')}{teste.negociacoes !== null ? `, com ${fmtNum(teste.negociacoes)} negociações` : ''}. Usuários no RD: {teste.usuarios.length}.{teste.ignorados?.length ? ` Ficam de fora: ${teste.ignorados.join(', ')}.` : ''}</p>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {teste.funis.map((f) => <li key={f.nome}><b>{f.nome}</b>: {f.etapas.join(' → ')}</li>)}
          </ul>
        </div>
      )}

      {etapas.length > 0 && (
        <div className="card card-pad">
          <h3 style={{ marginTop: 0 }}>Para onde vai cada etapa do RD</h3>
          <p className="sub">As etapas do FUNIL 2027 entram nas etapas de mesmo nome do Funil Padrão. Os outros funis do RD não são copiados.</p>
          <div className="tabela-rolagem">
            <table className="tabela">
              <thead><tr><th>Funil no RD</th><th>Etapa no RD</th><th>Funil aqui</th><th>Etapa aqui</th></tr></thead>
              <tbody>
                {Object.values(porFunil).flatMap((lista) => lista.map((e, i) => (
                  <tr key={e.rd_stage_id}>
                    <td>{i === 0 ? <b>{e.rd_funil_nome}</b> : ''}</td>
                    <td>{e.rd_etapa_nome}</td>
                    <td>{nomeFunil(e.funil_id)}</td>
                    <td>{nomeEtapa(e)}</td>
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
          <p className="sub">Negociações ganhas no RD vão para <b>6. Máquina vendida</b>; perdidas, para <b>8. Desqualificado</b> (com o motivo de perda do RD); congeladas ficam <b>pausadas</b>.</p>
        </div>
      )}

      {usuarios.length > 0 && (
        <div className="card card-pad">
          <h3 style={{ marginTop: 0 }}>Vendedores</h3>
          <p className="sub">O responsável no RD é ligado ao usuário daqui que tem o mesmo e-mail. Sem usuário com o mesmo e-mail, a negociação fica com o administrador e mostra o nome do responsável no RD.</p>
          {semUsuario.length > 0 && (
            <div className="aviso-box" style={{ margin: '8px 0' }}>
              {semUsuario.length} usuário(s) do RD sem conta aqui: {semUsuario.map((u) => u.nome).join(', ')}. Crie a conta em Configurações → Usuários com o mesmo e-mail do RD; na próxima conferência as negociações passam para ele.
            </div>
          )}
          <div className="tabela-rolagem">
            <table className="tabela">
              <thead><tr><th>Usuário no RD</th><th>E-mail</th><th>Usuário aqui</th></tr></thead>
              <tbody>
                {usuarios.map((u) => (
                  <tr key={u.rd_user_id}>
                    <td>{u.nome}{u.ativo === false ? ' (inativo no RD)' : ''}</td>
                    <td>{u.email}</td>
                    <td>{u.profile_id ? perfis.find((p) => p.id === u.profile_id)?.nome ?? 'Ligado' : <span className="tag amarelo">Sem conta</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {log.length > 0 && (
        <div className="card card-pad">
          <h3 style={{ marginTop: 0 }}>Registro</h3>
          {log.map((l) => (
            <div key={l.id} className="sub" style={{ color: l.nivel === 'erro' ? 'var(--vermelho)' : undefined }}>{fmtDataHora(l.created_at)} · {l.mensagem}</div>
          ))}
        </div>
      )}

      <div className="card card-pad">
        <h3 style={{ marginTop: 0 }}>Como funciona no período de teste</h3>
        <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
          <li>A equipe continua trabalhando <b>no RD</b>. Aqui você acompanha as mesmas negociações com os painéis, filtros e relatórios do CRM Rhino.</li>
          <li>As negociações copiadas mostram o selo <b>RD</b> e não podem ser editadas nem movidas aqui, porque a próxima conferência traria de volta o que está no RD.</li>
          <li>Cada negociação mostra <b>o que falta pelo Método Rhino</b> para a etapa em que está (ex.: WhatsApp, valor das máquinas, setor). Use isso para orientar a equipe.</li>
          <li>Anotações e tarefas criadas aqui ficam só aqui. As automações do CRM não agem sobre negociações copiadas.</li>
          <li>Negociação movida no RD para outro funil sai daqui na próxima atualização.</li>
          <li>Negociação excluída no RD some daqui na hora com webhooks ligados. Sem webhooks, ela continua aqui até ser excluída manualmente.</li>
        </ul>
      </div>
    </div>
  )
}
