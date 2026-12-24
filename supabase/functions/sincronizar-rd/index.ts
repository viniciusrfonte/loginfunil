// =====================================================================
//  Edge Function: sincronizar-rd
//  Cópia só de ida: RD Station CRM  →  CRM Rhino.
//
//  O que faz:
//   • Importação inicial (em etapas, continua de onde parou):
//       funis e usuários → negociações → anotações/interações → tarefas
//   • Conferência a cada 5 minutos (agendador do banco): traz o que mudou no RD.
//   • Webhooks (se o seu plano do RD tiver): a negociação chega na hora.
//
//  Segredo necessário (Supabase > Edge Functions > Secrets):
//    RD_TOKEN = token da API do RD Station CRM (seu nome > Perfil > Token)
//  Opcional:
//    FUNIL_RD = nome do funil do RD a copiar (padrão: FUNIL 2027).
//               Para mais de um, separe por ponto e vírgula.
//  Só as negociações desse funil são copiadas, com as anotações e tarefas delas.
//  Ao publicar a função, DESLIGUE a opção "Verify JWT" (o RD não envia login).
//  Quem chama é conferido aqui dentro: admin logado, ou o segredo da integração.
// =====================================================================

type Json = any // eslint-disable-line @typescript-eslint/no-explicit-any

export interface Banco {
  rpc(nome: string, args: Record<string, unknown>): Promise<Json>
  estado(): Promise<Json>
  salvarEstado(patch: Record<string, unknown>): Promise<void>
  config(): Promise<Json>
  salvarConfig(patch: Record<string, unknown>): Promise<void>
  log(nivel: 'info' | 'erro', mensagem: string): Promise<void>
  ehAdmin(authorization: string | null): Promise<boolean>
}

export interface Dependencias {
  banco: Banco
  token: string | undefined
  fetch: typeof fetch
  urlDaFuncao: string
  funis?: string
  agora?: () => number
  esperar?: (ms: number) => Promise<void>
  orcamentoMs?: number
}

const RD = 'https://crm.rdstation.com/api/v1'
const LIMITE = 200
const EVENTOS = ['crm_deal_created', 'crm_deal_updated', 'crm_deal_deleted', 'crm_task_created', 'crm_task_updated', 'crm_task_deleted']

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-segredo',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const dia = (d: Date) => d.toISOString().slice(0, 10)
const inicioDoMes = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1))
const proximoMes = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))

class ErroRD extends Error {
  status: number
  constructor(status: number, mensagem: string) { super(mensagem); this.status = status }
}

export function criarHandler(deps: Dependencias) {
  const agora = deps.agora ?? (() => Date.now())
  const esperar = deps.esperar ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)))
  const orcamento = deps.orcamentoMs ?? 45_000
  const db = deps.banco
  const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ')
  const nomesFunis = (deps.funis || 'FUNIL 2027').split(';').map(norm).filter(Boolean)
  let funisCopiados: Json[] = []

  // ---------- Chamadas ao RD (respeita o limite de 120 por minuto) ----------
  let ultimaChamada = 0
  async function rd(caminho: string, params: Record<string, string | number | undefined> = {}, init?: RequestInit): Promise<Json> {
    if (!deps.token) throw new ErroRD(0, 'Falta o segredo RD_TOKEN na função (Supabase > Edge Functions > Secrets).')
    const espera = ultimaChamada + 520 - agora()
    if (espera > 0) await esperar(espera)
    ultimaChamada = agora()
    const url = new URL(RD + caminho)
    url.searchParams.set('token', deps.token)
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') url.searchParams.set(k, String(v))
    for (let tentativa = 0; ; tentativa++) {
      const r = await deps.fetch(url.toString(), { ...init, headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(init?.headers ?? {}) } })
      if (r.status === 429 && tentativa < 2) { await esperar(20_000); continue }
      const texto = await r.text()
      if (!r.ok) {
        const msg = r.status === 401 ? 'O RD recusou o token (401). Confira o RD_TOKEN.' : `RD respondeu ${r.status} em ${caminho}: ${texto.slice(0, 200)}`
        throw new ErroRD(r.status, msg)
      }
      try { return texto ? JSON.parse(texto) : {} } catch { return {} }
    }
  }

  async function lerFunis() {
    const r = await rd('/deal_pipelines')
    const todos: Json[] = Array.isArray(r) ? r : (r.deal_pipelines ?? [])
    const escolhidos = todos.filter((f) => nomesFunis.includes(norm(String(f.name ?? ''))))
    if (!escolhidos.length) {
      throw new ErroRD(0, `Não encontrei no RD o funil "${(deps.funis || 'FUNIL 2027')}". Funis que existem lá: ${todos.map((f) => f.name).join(', ') || 'nenhum'}.`)
    }
    return { todos, escolhidos }
  }

  async function atualizarFunisEUsuarios() {
    const { escolhidos } = await lerFunis()
    funisCopiados = escolhidos
    await db.rpc('rd_aplicar_funis', { lista: escolhidos })
    let pagina = 1, total = 0
    for (;;) {
      const u = await rd('/users', { page: pagina, limit: LIMITE })
      const lista = u.users ?? (Array.isArray(u) ? u : [])
      total += await db.rpc('rd_aplicar_usuarios', { lista })
      if (lista.length < LIMITE) break
      pagina++
    }
    return total
  }

  async function aplicarNegociacaoPorId(id: string) {
    try {
      const d = await rd(`/deals/${encodeURIComponent(id)}`)
      await db.rpc('rd_aplicar_negociacao', { d })
    } catch (e) {
      if (e instanceof ErroRD && e.status === 404) await db.rpc('rd_excluir_negociacao', { rid: id })
      else throw e
    }
  }

  // ---------- Importação inicial: um passo por vez, guardando onde parou ----------
  async function passoImportacao(est: Json): Promise<Json> {
    if (est.fase === 'funis') {
      await atualizarFunisEUsuarios()
      return { fase: 'negociacoes', pagina: 1, cursor: null, funil_atual: 0 }
    }
    if (est.fase === 'negociacoes') {
      if (!funisCopiados.length) funisCopiados = (await lerFunis()).escolhidos
      const idx = Number(est.funil_atual ?? 0)
      const funil = funisCopiados[idx]
      const r = funil
        ? await rd('/deals', { page: est.cursor ? undefined : est.pagina, next_page: est.cursor ?? undefined, limit: LIMITE, order: 'created_at', direction: 'asc', deal_pipeline_id: funil.id })
        : { deals: [], has_more: false }
      const lista = r.deals ?? []
      const n = await db.rpc('rd_aplicar_negociacoes', { lista })
      const mais = r.has_more ?? lista.length === LIMITE
      if (!mais && idx + 1 < funisCopiados.length) {
        return { negociacoes: est.negociacoes + n, pagina: 1, cursor: null, funil_atual: idx + 1,
          primeira_data: [est.primeira_data, lista[0]?.created_at].filter(Boolean).sort()[0] ?? null }
      }
      if (!mais) {
        const primeira = est.primeira_data ?? lista[0]?.created_at ?? est.inicio_importacao ?? new Date(agora()).toISOString()
        return { negociacoes: est.negociacoes + n, fase: 'anotacoes', pagina: 1, cursor: null, primeira_data: primeira, janela: dia(inicioDoMes(new Date(primeira))) }
      }
      const patch: Json = { negociacoes: est.negociacoes + n, pagina: est.pagina + 1, cursor: r.next_page ?? null }
      if (est.pagina === 1 && lista[0]?.created_at) patch.primeira_data = [est.primeira_data, lista[0].created_at].filter(Boolean).sort()[0]
      return patch
    }
    if (est.fase === 'anotacoes' || est.fase === 'tarefas') {
      const inicio = new Date(est.janela + 'T00:00:00Z')
      const fim = proximoMes(inicio)
      const limiteFinal = est.fase === 'tarefas' ? new Date(agora() + 400 * 86_400_000) : new Date(agora() + 86_400_000)
      let lista: Json[] = [], mais = false, n = 0
      if (est.fase === 'anotacoes') {
        const r = await rd('/activities', { page: est.pagina, limit: LIMITE, start_date: dia(inicio), end_date: dia(new Date(fim.getTime() - 86_400_000)) })
        lista = r.activities ?? []
        mais = lista.length === LIMITE
        n = await db.rpc('rd_aplicar_atividades', { lista })
      } else {
        const r = await rd('/tasks', { page: est.pagina, limit: LIMITE, date_start: inicio.toISOString(), date_end: new Date(fim.getTime() - 1000).toISOString() })
        lista = r.tasks ?? []
        mais = r.has_more ?? lista.length === LIMITE
        n = await db.rpc('rd_aplicar_tarefas', { lista })
      }
      const contador = est.fase === 'anotacoes' ? { anotacoes: est.anotacoes + n } : { tarefas: est.tarefas + n }
      if (mais) return { ...contador, pagina: est.pagina + 1 }
      if (fim.getTime() <= limiteFinal.getTime()) return { ...contador, pagina: 1, janela: dia(fim) }
      if (est.fase === 'anotacoes') return { ...contador, fase: 'tarefas', pagina: 1, janela: dia(inicioDoMes(new Date(est.primeira_data ?? est.inicio_importacao))) }
      return { ...contador, fase: 'concluido', pagina: 1, janela: null, fim_importacao: new Date(agora()).toISOString(), ultima_sincronizacao: est.inicio_importacao }
    }
    return {}
  }

  // ---------- Conferência periódica: o que mudou desde a última vez ----------
  async function sincronizarMudancas(est: Json, ate: number) {
    const desde = new Date(new Date(est.ultima_sincronizacao ?? est.inicio_importacao ?? agora()).getTime() - 10 * 60_000)
    const inicioRodada = new Date(agora()).toISOString()
    await atualizarFunisEUsuarios()
    let negociacoes = 0, anotacoes = 0, tarefas = 0
    const mudaram: string[] = []
    for (let pagina = 1; pagina <= 25 && agora() < ate; pagina++) {
      const r = await rd('/deals', { page: pagina, limit: LIMITE, order: 'updated_at', direction: 'desc' })
      const lista: Json[] = r.deals ?? []
      const novas = lista.filter((d) => !d.updated_at || new Date(d.updated_at) >= desde)
      if (novas.length) {
        negociacoes += await db.rpc('rd_aplicar_negociacoes', { lista: novas })
        mudaram.push(...novas.map((d) => String(d.id ?? d._id)))
      }
      if (novas.length < lista.length || !(r.has_more ?? lista.length === LIMITE)) break
    }
    // anotações e interações do período
    for (let pagina = 1; agora() < ate; pagina++) {
      const r = await rd('/activities', { page: pagina, limit: LIMITE, start_date: dia(desde) })
      const lista = r.activities ?? []
      anotacoes += await db.rpc('rd_aplicar_atividades', { lista })
      if (lista.length < LIMITE) break
    }
    // tarefas das negociações que mudaram
    for (const id of mudaram.slice(0, 40)) {
      if (agora() >= ate) break
      const r = await rd('/tasks', { deal_id: id, limit: LIMITE })
      tarefas += await db.rpc('rd_aplicar_tarefas', { lista: r.tasks ?? [] })
    }
    // tarefas agendadas para os próximos dias (pega tarefa nova em negociação que não mudou)
    for (let pagina = 1; pagina <= 5 && agora() < ate; pagina++) {
      const r = await rd('/tasks', { page: pagina, limit: LIMITE, done: 'false', date_start: new Date(agora() - 7 * 86_400_000).toISOString(), date_end: new Date(agora() + 90 * 86_400_000).toISOString() })
      const lista = r.tasks ?? []
      tarefas += await db.rpc('rd_aplicar_tarefas', { lista })
      if (!(r.has_more ?? lista.length === LIMITE)) break
    }
    await db.salvarEstado({ ultima_sincronizacao: inicioRodada, negociacoes: est.negociacoes + negociacoes, anotacoes: est.anotacoes + anotacoes, tarefas: est.tarefas + tarefas, ultimo_erro: null })
    return { negociacoes, anotacoes, tarefas }
  }

  async function rodar(): Promise<Json> {
    const ate = agora() + orcamento
    const travou = await db.rpc('rd_travar', { segundos: Math.ceil(orcamento / 1000) + 30 })
    if (!travou) return { ok: true, ocupado: true }
    try {
      let est = await db.estado()
      if (est.fase === 'parado') return { ok: true, parado: true }
      if (est.fase !== 'concluido') {
        while (agora() < ate && est.fase !== 'concluido') {
          const patch = await passoImportacao(est)
          est = { ...est, ...patch }
          await db.salvarEstado({ ...patch, ultimo_erro: null })
        }
        return { ok: true, fase: est.fase, importacao: est.fase !== 'concluido' }
      }
      return { ok: true, fase: 'concluido', ...(await sincronizarMudancas(est, ate)) }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      await db.salvarEstado({ ultimo_erro: msg, ultimo_erro_em: new Date(agora()).toISOString() })
      await db.log('erro', msg)
      return { ok: false, erro: msg }
    } finally {
      await db.rpc('rd_destravar', {})
    }
  }

  // ---------- Webhook do RD ----------
  async function webhook(corpo: Json) {
    const evento = String(corpo.event_name ?? corpo.event_type ?? '')
    const doc = corpo.document ?? {}
    const id = String(doc.id ?? doc._id ?? '')
    if (!id) return { ok: true, ignorado: true }
    if (evento === 'crm_deal_deleted') await db.rpc('rd_excluir_negociacao', { rid: id })
    else if (evento === 'crm_deal_created' || evento === 'crm_deal_updated') await aplicarNegociacaoPorId(id)
    else if (evento === 'crm_task_deleted') await db.rpc('rd_excluir_tarefa', { tid: id })
    else if (evento === 'crm_task_created' || evento === 'crm_task_updated') await db.rpc('rd_aplicar_tarefas', { lista: [doc] })
    else return { ok: true, ignorado: true }
    return { ok: true }
  }

  async function registrarWebhooks(segredo: string) {
    const destino = `${deps.urlDaFuncao}?segredo=${encodeURIComponent(segredo)}`
    let existentes: Json[] = []
    try {
      const r = await rd('/webhooks')
      existentes = r.webhooks ?? (Array.isArray(r) ? r : [])
    } catch { /* lista indisponível: segue tentando criar */ }
    let criados = 0
    for (const ev of EVENTOS) {
      const ja = existentes.some((w) => (w.event_type ?? w.event_name) === ev && String(w.url ?? '').startsWith(deps.urlDaFuncao))
      if (ja) { criados++; continue }
      await rd('/webhooks', {}, { method: 'POST', body: JSON.stringify({ event_type: ev, http_method: 'POST', url: destino }) })
      criados++
    }
    return criados
  }

  async function removerWebhooks() {
    try {
      const r = await rd('/webhooks')
      const lista: Json[] = r.webhooks ?? (Array.isArray(r) ? r : [])
      for (const w of lista) {
        if (String(w.url ?? '').startsWith(deps.urlDaFuncao)) await rd(`/webhooks/${w.uuid ?? w.id}`, {}, { method: 'DELETE' })
      }
    } catch { /* sem webhooks */ }
  }

  // ---------- Entrada ----------
  return async function handler(req: Request): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
    if (req.method !== 'POST') return json({ erro: 'Use POST.' }, 405)
    const url = new URL(req.url)
    let corpo: Json = {}
    try { corpo = await req.json() } catch { corpo = {} }
    const cfg = (await db.config()) ?? {}
    const segredo = url.searchParams.get('segredo') ?? req.headers.get('x-segredo')
    const porSegredo = !!cfg.segredo && segredo === cfg.segredo

    // webhook do RD ou agendador do banco
    if (porSegredo) {
      if (!cfg.ativo) return json({ ok: true, parado: true })
      if (corpo.event_name || corpo.document) {
        try { return json(await webhook(corpo)) } catch (e) {
          const msg = e instanceof Error ? e.message : String(e)
          await db.log('erro', 'Webhook: ' + msg)
          return json({ ok: false, erro: msg }, 500)
        }
      }
      return json(await rodar())
    }

    if (!(await db.ehAdmin(req.headers.get('Authorization')))) return json({ erro: 'Apenas administradores ativos podem usar a integração.' }, 403)

    try {
      switch (corpo.acao) {
        case 'testar': {
          const { todos, escolhidos } = await lerFunis()
          const u = await rd('/users', { limit: LIMITE })
          let negociacoes: number | null = 0
          for (const f of escolhidos) {
            const d = await rd('/deals', { limit: 1, deal_pipeline_id: f.id })
            negociacoes = d.total == null || negociacoes == null ? null : negociacoes + Number(d.total)
          }
          return json({
            ok: true,
            funis: escolhidos.map((f: Json) => ({ nome: f.name, etapas: (f.deal_stages ?? []).map((s: Json) => s.name) })),
            ignorados: todos.filter((f) => !escolhidos.includes(f)).map((f) => f.name),
            usuarios: (u.users ?? []).map((x: Json) => ({ nome: x.name, email: x.email })),
            negociacoes,
          })
        }
        case 'ativar': {
          const novoSegredo = cfg.segredo || crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '')
          await db.salvarConfig({ url: deps.urlDaFuncao, segredo: novoSegredo, ativo: true, atualizado_em: new Date(agora()).toISOString() })
          const est = await db.estado()
          if (est.fase === 'parado') {
            await db.salvarEstado({ fase: 'funis', pagina: 1, cursor: null, janela: null, inicio_importacao: new Date(agora()).toISOString(), fim_importacao: null, negociacoes: 0, anotacoes: 0, tarefas: 0, ultimo_erro: null })
          }
          let webhooks = false, avisoWebhooks: string | null = null
          if (corpo.webhooks !== false) {
            try { webhooks = (await registrarWebhooks(novoSegredo)) === EVENTOS.length } catch (e) {
              avisoWebhooks = 'Não foi possível ligar os webhooks no RD (o plano pode não ter). A cópia segue pela conferência a cada 5 minutos. Detalhe: ' + (e instanceof Error ? e.message : String(e))
            }
          }
          await db.salvarEstado({ webhooks, ativo: true })
          await db.log('info', 'Integração ativada' + (webhooks ? ' com webhooks' : ' sem webhooks'))
          return json({ ok: true, webhooks, aviso: avisoWebhooks })
        }
        case 'continuar':
          return json(await rodar())
        case 'pausar':
          await db.salvarConfig({ ativo: false, atualizado_em: new Date(agora()).toISOString() })
          await removerWebhooks()
          await db.salvarEstado({ webhooks: false, ativo: false })
          await db.log('info', 'Integração pausada')
          return json({ ok: true })
        case 'reimportar':
          await db.salvarEstado({ fase: 'funis', pagina: 1, cursor: null, janela: null, inicio_importacao: new Date(agora()).toISOString(), fim_importacao: null, negociacoes: 0, anotacoes: 0, tarefas: 0, ultimo_erro: null })
          return json({ ok: true })
        default:
          return json({ erro: 'Ação desconhecida.' }, 400)
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      return json({ ok: false, erro: msg }, 200)
    }
  }
}

// ---------- Ligação com o Supabase (só roda dentro do Supabase) ----------
declare const Deno: Json
if (typeof Deno !== 'undefined' && Deno?.serve) {
  const { createClient } = await import('npm:@supabase/supabase-js@2')
  const url = Deno.env.get('SUPABASE_URL')!
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const falhou = (r: Json) => { if (r.error) throw new Error(r.error.message) ; return r.data }
  const banco: Banco = {
    rpc: async (nome, args) => falhou(await admin.rpc(nome, args)),
    estado: async () => falhou(await admin.from('rd_sync_estado').select('*').eq('id', 1).single()),
    salvarEstado: async (patch) => { falhou(await admin.from('rd_sync_estado').update({ ...patch, atualizado_em: new Date().toISOString() }).eq('id', 1)) },
    config: async () => falhou(await admin.from('rd_config').select('*').eq('id', 1).maybeSingle()),
    salvarConfig: async (patch) => { falhou(await admin.from('rd_config').upsert({ id: 1, ...patch })) },
    log: async (nivel, mensagem) => { await admin.from('rd_log').insert({ nivel, mensagem: mensagem.slice(0, 1000) }) },
    ehAdmin: async (authorization) => {
      const jwt = (authorization ?? '').replace(/^Bearer\s+/i, '')
      if (!jwt) return false
      const { data } = await admin.auth.getUser(jwt)
      if (!data?.user) return false
      const { data: p } = await admin.from('profiles').select('papel, ativo').eq('id', data.user.id).single()
      return !!p && p.ativo && p.papel === 'admin'
    },
  }
  Deno.serve(criarHandler({ banco, token: Deno.env.get('RD_TOKEN'), funis: Deno.env.get('FUNIL_RD'), fetch, urlDaFuncao: `${url}/functions/v1/sincronizar-rd` }))
}
