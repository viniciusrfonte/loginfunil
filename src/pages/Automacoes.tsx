import { useCallback, useEffect, useState } from 'react'
import { Bot, History, Pencil, Play, Plus, Sparkles, Trash2 } from 'lucide-react'
import Modal from '../components/Modal'
import { useAuth, useNomeUsuario } from '../lib/auth'
import { supabase, mensagemErro } from '../lib/supabase'
import { FUNIL_PADRAO_ID, useFunis } from '../lib/funis'
import { ORIGENS, SETORES } from '../lib/funil'
import { descreverRegra, interpretarComando, listarAutomacoes, type Automacao, type Interpretacao } from '../lib/automacoes'
import { fmtDataHora, tempoRelativo } from '../lib/format'

export default function Automacoes() {
  const [lista, setLista] = useState<Automacao[] | null>(null)
  const [erro, setErro] = useState('')
  const [editor, setEditor] = useState<Automacao | 'nova' | null>(null)
  const [historico, setHistorico] = useState<Automacao | null>(null)
  const [aviso, setAviso] = useState('')
  const { funis, nomeFunil, colunasDe } = useFunis()
  const destinos = funis.map((f) => ({ id: f.id, nome: f.nome, colunas: colunasDe(f.id) }))
  const { usuarios } = useAuth()

  const carregar = useCallback(() => {
    listarAutomacoes().then(setLista).catch((e) => setErro(mensagemErro(e)))
  }, [])
  useEffect(() => { carregar() }, [carregar])

  async function alternar(a: Automacao) {
    setLista((l) => l?.map((x) => (x.id === a.id ? { ...x, ativa: !a.ativa } : x)) ?? null)
    const { error } = await supabase.from('automacoes').update({ ativa: !a.ativa }).eq('id', a.id)
    if (error) { setErro(mensagemErro(error)); carregar() }
  }

  async function excluir(a: Automacao) {
    if (!confirm(`Excluir a automação "${a.nome}"? O histórico de execuções também será apagado.`)) return
    const { error } = await supabase.from('automacoes').delete().eq('id', a.id)
    if (error) setErro(mensagemErro(error)); else carregar()
  }

  async function executarAgora(a: Automacao) {
    setAviso('')
    const { data, error } = await supabase.rpc('executar_automacoes', { p_id: a.id })
    if (error) return setErro(mensagemErro(error))
    setAviso(`"${a.nome}": ${data === 0 ? 'nenhuma negociação atende à regra agora.' : `${data} ${data === 1 ? 'negociação recebeu' : 'negociações receberam'} as ações.`}`)
    carregar()
  }

  return (
    <>
      <div className="cabecalho">
        <div style={{ marginRight: 'auto' }}>
          <h1>Automações</h1>
          <div className="sub">Escreva o que você quer que o CRM faça sozinho. As automações ativas são verificadas a cada 15 minutos.</div>
        </div>
        <button className="btn pri" onClick={() => setEditor('nova')}><Plus size={16} /> Nova automação</button>
      </div>
      {erro && <div className="erro-box" style={{ marginBottom: 12 }}>{erro}</div>}
      {aviso && <div className="ok-box" style={{ marginBottom: 12 }}>{aviso}</div>}

      {!lista ? <div className="carregando">Carregando…</div> : lista.length === 0 ? (
        <div className="card vazio" style={{ padding: 40 }}>
          <Bot size={36} color="var(--verde-2)" />
          <h2 style={{ margin: '10px 0 6px' }}>Nenhuma automação criada</h2>
          <p className="sub">Clique em “Nova automação”, dê um nome e escreva o comando. Exemplo do tipo de coisa que dá para pedir:<br /><i>“Quando um lead ficar 1 dia sem contato em Em qualificação, criar uma tarefa de ligação para o vendedor.”</i></p>
        </div>
      ) : (
        <div className="grid">
          {lista.map((a) => (
            <div key={a.id} className={`card card-pad automacao ${a.ativa ? '' : 'desligada'}`}>
              <div className="automacao-topo">
                <button className={`interruptor ${a.ativa ? 'on' : ''}`} onClick={() => alternar(a)} role="switch" aria-checked={a.ativa} title={a.ativa ? 'Desativar' : 'Ativar'}>
                  <span />
                </button>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h2 style={{ margin: 0 }}>{a.nome}</h2>
                  <div className="sub" style={{ marginTop: 2 }}>{nomeFunil(a.funil_id)} · {a.ativa ? 'Ativa' : 'Desativada'} · executou {a.execucoes} {a.execucoes === 1 ? 'vez' : 'vezes'}{a.ultima_execucao ? ` · última ${tempoRelativo(a.ultima_execucao)}` : ''}</div>
                </div>
                <div className="automacao-acoes">
                  <button className="btn peq" onClick={() => executarAgora(a)} disabled={!a.ativa} title="Executar agora"><Play size={14} /> Executar agora</button>
                  <button className="btn peq" onClick={() => setHistorico(a)} title="Histórico"><History size={14} /></button>
                  <button className="btn peq" onClick={() => setEditor(a)} title="Editar"><Pencil size={14} /></button>
                  <button className="btn peq perigo" onClick={() => excluir(a)} title="Excluir"><Trash2 size={14} /></button>
                </div>
              </div>
              <p className="automacao-comando">“{a.comando}”</p>
              <dl className="regra">
                {descreverRegra(a.regra, colunasDe(a.funil_id), usuarios, destinos).map((l) => <div key={l.rotulo}><dt>{l.rotulo}</dt><dd>{l.texto}</dd></div>)}
              </dl>
            </div>
          ))}
        </div>
      )}

      {editor && <EditorAutomacao existente={editor === 'nova' ? null : editor} aoFechar={() => setEditor(null)} aoSalvar={() => { setEditor(null); carregar() }} />}
      {historico && <HistoricoAutomacao automacao={historico} aoFechar={() => setHistorico(null)} />}
    </>
  )
}

function EditorAutomacao({ existente, aoFechar, aoSalvar }: { existente: Automacao | null; aoFechar: () => void; aoSalvar: () => void }) {
  const { funis, colunasDe, nomeFunil } = useFunis()
  const { usuarios } = useAuth()
  const [nome, setNome] = useState(existente?.nome ?? '')
  const [funilId, setFunilId] = useState(existente?.funil_id ?? FUNIL_PADRAO_ID)
  const [comando, setComando] = useState(existente?.comando ?? '')
  const [resultado, setResultado] = useState<Interpretacao | null>(existente ? { entendeu: true, regra: existente.regra, nao_suportado: [], duvidas: [] } : null)
  const [comandoInterpretado, setComandoInterpretado] = useState(existente?.comando ?? '')
  const [interpretando, setInterpretando] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const colunas = colunasDe(funilId)
  const destinos = funis.map((f) => ({ id: f.id, nome: f.nome, colunas: colunasDe(f.id) }))
  const desatualizado = !!resultado && (comando.trim() !== comandoInterpretado.trim() || (existente && funilId !== existente.funil_id && comandoInterpretado === existente.comando))

  async function interpretar() {
    setErro('')
    setInterpretando(true)
    try {
      const r = await interpretarComando(comando, {
        funil: nomeFunil(funilId),
        etapas: colunas.map((c) => ({ chave: c.chave, nome: c.nome })),
        usuarios: usuarios.filter((u) => u.ativo).map((u) => ({ id: u.id, nome: u.nome, email: u.email, papel: u.papel })),
        origens: ORIGENS,
        setores: SETORES,
        funil_id: funilId,
        funis: destinos.filter((d) => d.id !== funilId).map((d) => ({ id: d.id, nome: d.nome, etapas: d.colunas.map((c) => ({ chave: c.chave, nome: c.nome })) })),
      })
      setResultado(r)
      setComandoInterpretado(comando)
    } catch (e) {
      setErro(mensagemErro(e))
    } finally {
      setInterpretando(false)
    }
  }

  async function salvar() {
    if (!nome.trim()) return setErro('Dê um nome à automação.')
    if (!resultado?.entendeu) return setErro('Interprete o comando antes de salvar.')
    setSalvando(true)
    const dados = { nome: nome.trim(), funil_id: funilId, comando: comando.trim(), regra: resultado.regra }
    const { error } = existente
      ? await supabase.from('automacoes').update(dados).eq('id', existente.id)
      : await supabase.from('automacoes').insert({ ...dados, ativa: true })
    setSalvando(false)
    if (error) return setErro(mensagemErro(error))
    aoSalvar()
  }

  return (
    <Modal
      titulo={existente ? 'Editar automação' : 'Nova automação'}
      aoFechar={aoFechar}
      largo
      rodape={
        <>
          <button className="btn" onClick={aoFechar}>Cancelar</button>
          <button className="btn pri" onClick={salvar} disabled={salvando || !resultado?.entendeu || desatualizado || !nome.trim()}>
            {salvando ? 'Salvando…' : existente ? 'Salvar alterações' : 'Salvar e ativar'}
          </button>
        </>
      }
    >
      <div className="grid">
        <div className="form-grid">
          <label className="campo obrig"><span>Nome da automação</span><input className="inp" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Redistribuir leads parados" autoFocus /></label>
          <label className="campo"><span>Funil</span>
            <select className="inp" value={funilId} onChange={(e) => setFunilId(e.target.value)}>
              {funis.filter((f) => f.ativo).map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
            </select>
          </label>
        </div>
        <label className="campo obrig">
          <span>Comando: o que o CRM deve fazer</span>
          <textarea className="inp" style={{ minHeight: 110 }} value={comando} onChange={(e) => setComando(e.target.value)}
            placeholder="Ex.: Quando um lead ficar 2 dias parado em Em qualificação, distribuir para outro vendedor em rodízio e avisar os gestores." />
        </label>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn pri" onClick={interpretar} disabled={interpretando || comando.trim().length < 5}><Sparkles size={16} /> {interpretando ? 'Interpretando…' : resultado ? 'Interpretar de novo' : 'Interpretar comando'}</button>
          <span className="sub" style={{ margin: 0 }}>A IA monta a regra e você confere antes de salvar. Nada é ativado sem a sua confirmação.</span>
        </div>

        {resultado && (
          <div className={`card card-pad ${desatualizado ? 'desatualizada' : ''}`} style={{ background: '#fafcfb' }}>
            <h3 style={{ marginBottom: 8 }}>O que o CRM vai fazer</h3>
            {desatualizado && <div className="aviso-box" style={{ marginBottom: 8 }}>O comando ou o funil mudou. Clique em “Interpretar de novo”.</div>}
            {resultado.entendeu ? (
              <dl className="regra">
                {descreverRegra(resultado.regra, colunas, usuarios, destinos).map((l) => <div key={l.rotulo}><dt>{l.rotulo}</dt><dd>{l.texto}</dd></div>)}
              </dl>
            ) : <div className="erro-box">Não deu para montar uma automação com esse comando. Tente descrever quando ela deve agir e o que deve fazer.</div>}
            {resultado.nao_suportado?.length > 0 && (
              <div className="aviso-box" style={{ marginTop: 10 }}><b>O CRM ainda não faz:</b> {resultado.nao_suportado.join(' · ')}</div>
            )}
            {resultado.duvidas?.length > 0 && (
              <div className="sub" style={{ marginTop: 10 }}><b>Suposições da IA:</b> {resultado.duvidas.join(' · ')}</div>
            )}
          </div>
        )}
        <details className="sub">
          <summary style={{ cursor: 'pointer' }}>O que as automações sabem fazer</summary>
          <p style={{ margin: '8px 0 0', lineHeight: 1.7 }}>
            <b>Quando:</b> negociação parada há X tempo · sem contato há X tempo · sem atividade há X tempo · tarefa atrasada · lead novo · entrou numa etapa · venda fechada · negociação perdida.<br />
            <b>Se:</b> etapa, origem, setor, estado, vendedor, faixa de valor, qualificação, sem tarefa, nunca contatado, máquina.<br />
            <b>Então:</b> distribuir em rodízio · transferir para um vendedor · criar tarefa · registrar anotação · avisar dentro do CRM · mudar qualificação · pausar · <b>copiar a negociação para outro funil</b> (escolhendo funil, etapa e responsável; leva dados, máquinas, valores e histórico, e cada negociação é copiada uma vez só).<br />
            Envio automático de WhatsApp ou e-mail depende de integração e ainda não está disponível.
          </p>
        </details>
        {erro && <div className="erro-box">{erro}</div>}
      </div>
    </Modal>
  )
}

function HistoricoAutomacao({ automacao, aoFechar }: { automacao: Automacao; aoFechar: () => void }) {
  const [itens, setItens] = useState<{ id: string; lead_id: string; resumo: string | null; created_at: string; leads: { nome: string } | null }[] | null>(null)
  const nomeUsuario = useNomeUsuario()
  useEffect(() => {
    supabase.from('automacao_execucoes').select('id, lead_id, resumo, created_at, leads(nome)').eq('automacao_id', automacao.id).order('created_at', { ascending: false }).limit(200)
      .then(({ data }) => setItens((data ?? []) as never))
  }, [automacao.id])
  return (
    <Modal titulo={`Histórico: ${automacao.nome}`} aoFechar={aoFechar} largo>
      <p className="sub" style={{ marginTop: 0 }}>Criada {automacao.criado_por ? `por ${nomeUsuario(automacao.criado_por)} ` : ''}em {fmtDataHora(automacao.created_at)}. Últimas 200 execuções.</p>
      {!itens ? <div className="carregando">Carregando…</div> : itens.length === 0 ? <div className="vazio">Ainda não executou.</div> : (
        <table className="tabela">
          <thead><tr><th>Quando</th><th>Negociação</th><th>O que fez</th></tr></thead>
          <tbody>{itens.map((i) => <tr key={i.id}><td>{fmtDataHora(i.created_at)}</td><td><a href={`/leads/${i.lead_id}`}>{i.leads?.nome ?? '—'}</a></td><td>{i.resumo}</td></tr>)}</tbody>
        </table>
      )}
    </Modal>
  )
}
