import { useMemo, useState } from 'react'
import { Check, Copy, ExternalLink, FileSpreadsheet, FileText, Folder, Megaphone, Search, Video } from 'lucide-react'
import { linkDrive, MATERIAL, PASTA_DRIVE, type ItemMaterial } from '../lib/material'

/** Ícone e dica de uso de cada seção (mesma ordem de MATERIAL). */
const SECOES_INFO = [
  { icone: FileText, cor: '#b91c1c', quando: 'Envie o catálogo da máquina que o cliente quer conhecer, logo depois de entender a necessidade (etapa Em andamento).' },
  { icone: FileSpreadsheet, cor: '#15803d', quando: 'Use para simular parcelas e condições no cartão antes de montar a proposta.' },
  { icone: Video, cor: '#1d4ed8', quando: 'Mostre a máquina trabalhando: envie o vídeo do modelo que o cliente procura.' },
  { icone: Megaphone, cor: '#a16207', quando: 'Material de feira e QR codes das unidades para divulgação.' },
]

function IconeItem({ i }: { i: ItemMaterial }) {
  if (i.tipo === 'pasta') return <Folder size={18} color="#1d4ed8" />
  if (i.tipo === 'planilha') return <FileSpreadsheet size={18} color="#15803d" />
  return <FileText size={18} color="#b91c1c" />
}

function LinhaItem({ i }: { i: ItemMaterial }) {
  const [copiado, setCopiado] = useState(false)
  const link = linkDrive(i)
  async function copiar() {
    try {
      await navigator.clipboard.writeText(link)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 1800)
    } catch {
      window.prompt('Copie o link:', link)
    }
  }
  return (
    <li className="mat-item">
      <IconeItem i={i} />
      <a className="mat-nome" href={link} target="_blank" rel="noopener">{i.nome}</a>
      <button className={`mat-acao ${copiado ? 'ok' : ''}`} onClick={copiar} title="Copiar o link para enviar ao cliente">
        {copiado ? <><Check size={14} /> Copiado</> : <><Copy size={14} /> Copiar link</>}
      </button>
      <a className="mat-acao" href={link} target="_blank" rel="noopener" title="Abrir no Google Drive">
        <ExternalLink size={14} /> Abrir
      </a>
    </li>
  )
}

export default function MaterialApoio() {
  const [aba, setAba] = useState(0)
  const [busca, setBusca] = useState('')
  const termo = busca.trim().toLowerCase()

  // Com busca, procura em todas as seções; sem busca, mostra só a aba escolhida
  const resultado = useMemo(() => {
    const filtra = (itens: ItemMaterial[]) => itens.filter((i) => !termo || `${i.nome} ${i.grupo ?? ''}`.toLowerCase().includes(termo))
    return MATERIAL.map((s, k) => ({ ...s, k, itens: filtra(s.itens) })).filter((s) => (termo ? s.itens.length > 0 : s.k === aba))
  }, [termo, aba])

  return (
    <div className="material">
      <div className="cabecalho">
        <div style={{ marginRight: 'auto' }}>
          <h1>Material de apoio</h1>
          <div className="sub">Tudo o que você precisa enviar ao cliente, organizado por tipo.</div>
        </div>
        <a className="btn" href={PASTA_DRIVE} target="_blank" rel="noopener"><ExternalLink size={16} /> Pasta completa no Drive</a>
      </div>

      <ol className="mat-passos">
        <li><b>1</b><span>Escolha o tipo de material</span></li>
        <li><b>2</b><span>Encontre a máquina</span></li>
        <li><b>3</b><span>Clique em <i>Copiar link</i> e cole no WhatsApp do cliente</span></li>
      </ol>

      <div className="mat-busca">
        <Search size={16} />
        <input placeholder="Buscar em todo o material (ex.: 5000, laser, cartão)…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        {busca && <button className="btn link" onClick={() => setBusca('')}>Limpar</button>}
      </div>

      {!termo && (
        <div className="mat-abas" role="tablist">
          {MATERIAL.map((s, k) => {
            const Ic = SECOES_INFO[k]?.icone ?? Folder
            return (
              <button key={s.titulo} role="tab" aria-selected={aba === k} className={aba === k ? 'on' : ''} onClick={() => setAba(k)}>
                <Ic size={17} /> {s.titulo} <span>{s.itens.length}</span>
              </button>
            )
          })}
        </div>
      )}

      {resultado.length === 0 && <div className="card vazio">Nada encontrado para “{busca}”.</div>}

      {resultado.map((s) => {
        const info = SECOES_INFO[s.k]
        const grupos = [...new Set(s.itens.map((i) => i.grupo ?? ''))]
        return (
          <section key={s.titulo} className="card mat-secao">
            <div className="mat-secao-topo">
              <div>
                <h2>{s.titulo} <small>{s.itens.length} {s.itens.length === 1 ? 'item' : 'itens'}</small></h2>
                {info && <p className="mat-dica"><b>Quando usar:</b> {info.quando}</p>}
              </div>
              <a className="btn peq" href={`https://drive.google.com/drive/folders/${s.pastaId}`} target="_blank" rel="noopener"><Folder size={14} /> Abrir pasta</a>
            </div>
            <div className="mat-grupos">
              {grupos.map((g) => (
                <div key={g} className="mat-grupo">
                  {g && <h3>{g}</h3>}
                  <ul className="mat-lista">
                    {s.itens.filter((i) => (i.grupo ?? '') === g).map((i) => <LinhaItem key={i.id} i={i} />)}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
