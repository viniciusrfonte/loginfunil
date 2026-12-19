import { ExternalLink, FileSpreadsheet, FileText, FolderOpen, Megaphone, Video } from 'lucide-react'
import { linkPasta, PASTAS, type PastaMaterial } from '../lib/material'

const ICONES: Record<PastaMaterial['icone'], { icone: typeof FileText; cor: string; fundo: string }> = {
  catalogo: { icone: FileText, cor: '#b91c1c', fundo: '#fdecec' },
  tabela: { icone: FileSpreadsheet, cor: '#15803d', fundo: '#e7f3ec' },
  video: { icone: Video, cor: '#1d4ed8', fundo: '#e8eefc' },
  outros: { icone: Megaphone, cor: '#a16207', fundo: '#fff7d1' },
}

export default function MaterialApoio() {
  return (
    <div className="material">
      <div className="cabecalho">
        <div style={{ marginRight: 'auto' }}>
          <h1>Material de apoio</h1>
          <div className="sub">Clique numa pasta para abrir no Google Drive. O conteúdo está sempre atualizado.</div>
        </div>
      </div>

      <ol className="mat-passos">
        <li><b>1</b><span>Abra a pasta do material</span></li>
        <li><b>2</b><span>Encontre o arquivo da máquina</span></li>
        <li><b>3</b><span>No Drive, use <i>Compartilhar → Copiar link</i> e cole no WhatsApp do cliente</span></li>
      </ol>

      <div className="pastas">
        {PASTAS.map((p) => {
          const { icone: Ic, cor, fundo } = ICONES[p.icone]
          return (
            <a key={p.titulo} className="pasta card" href={linkPasta(p.id)} target="_blank" rel="noopener">
              <span className="pasta-icone" style={{ background: fundo, color: cor }}><Ic size={28} /></span>
              <span className="pasta-texto">
                <b className="pasta-titulo">{p.titulo}</b>
                <span>{p.descricao}</span>
                <small><b>Quando usar:</b> {p.quandoUsar}</small>
              </span>
              <span className="pasta-abrir"><FolderOpen size={16} /> Abrir pasta <ExternalLink size={13} /></span>
            </a>
          )
        })}
      </div>
    </div>
  )
}
