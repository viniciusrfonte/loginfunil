import { useMemo, useState } from 'react'
import { ExternalLink, FileSpreadsheet, FileText, Folder, FolderOpen, Video } from 'lucide-react'
import { linkDrive, MATERIAL, PASTA_DRIVE, type ItemMaterial } from '../lib/material'

const ICONE_SECAO = [FileText, FileSpreadsheet, Video, FolderOpen]

function Icone({ i }: { i: ItemMaterial }) {
  if (i.tipo === 'pasta') return <Folder size={18} color="#a16207" />
  if (i.tipo === 'planilha') return <FileSpreadsheet size={18} color="#15803d" />
  return <FileText size={18} color="#b91c1c" />
}

export default function MaterialApoio() {
  const [busca, setBusca] = useState('')
  const [secao, setSecao] = useState<number | null>(null)

  const secoes = useMemo(() => {
    const b = busca.trim().toLowerCase()
    return MATERIAL.map((s, k) => ({ ...s, k, itens: s.itens.filter((i) => !b || i.nome.toLowerCase().includes(b) || (i.grupo ?? '').toLowerCase().includes(b)) }))
      .filter((s) => (secao === null || s.k === secao) && s.itens.length > 0)
  }, [busca, secao])

  return (
    <>
      <div className="cabecalho">
        <div style={{ marginRight: 'auto' }}>
          <h1>Material de apoio</h1>
          <div className="sub">Catálogos, tabelas, vídeos e materiais de feira para usar no atendimento.</div>
        </div>
        <a className="btn" href={PASTA_DRIVE} target="_blank" rel="noopener"><ExternalLink size={16} /> Abrir pasta no Drive</a>
      </div>

      <div className="kpis" style={{ marginBottom: 14 }}>
        {MATERIAL.map((s, k) => {
          const Ic = ICONE_SECAO[k] ?? FolderOpen
          return (
            <button key={s.titulo} className="card kpi" style={{ textAlign: 'left', cursor: 'pointer', outline: secao === k ? '2px solid var(--verde-2)' : undefined }} onClick={() => setSecao(secao === k ? null : k)}>
              <small style={{ display: 'flex', gap: 6, alignItems: 'center' }}><Ic size={15} /> {s.titulo}</small>
              <b>{s.itens.length}</b>
            </button>
          )
        })}
      </div>

      <div className="filtros">
        <input className="inp" style={{ minWidth: 260 }} placeholder="Buscar máquina ou material…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        {(busca || secao !== null) && <button className="btn peq" onClick={() => { setBusca(''); setSecao(null) }}>Mostrar tudo</button>}
      </div>

      {secoes.length === 0 && <div className="card vazio">Nenhum material encontrado.</div>}
      <div className="grid">
        {secoes.map((s) => {
          const grupos = [...new Set(s.itens.map((i) => i.grupo ?? ''))]
          return (
            <section key={s.titulo} className="card card-pad">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <h2 style={{ margin: 0, flex: 1 }}>{s.titulo}</h2>
                <a className="btn peq" href={`https://drive.google.com/drive/folders/${s.pastaId}`} target="_blank" rel="noopener"><ExternalLink size={14} /> Pasta</a>
              </div>
              <p className="sub" style={{ marginTop: 0 }}>{s.descricao}</p>
              {grupos.map((g) => (
                <div key={g} style={{ marginTop: 10 }}>
                  {g && <h3 style={{ color: 'var(--verde)', fontSize: 12, textTransform: 'uppercase', letterSpacing: '.4px', marginBottom: 6 }}>{g}</h3>}
                  <div className="material-grid">
                    {s.itens.filter((i) => (i.grupo ?? '') === g).map((i) => (
                      <a key={i.id} className="material-item" href={linkDrive(i)} target="_blank" rel="noopener">
                        <Icone i={i} />
                        <span>{i.nome}</span>
                        <ExternalLink size={13} className="material-seta" />
                      </a>
                    ))}
                  </div>
                </div>
              ))}
            </section>
          )
        })}
      </div>
    </>
  )
}
