// =====================================================================
//  Exportação em PDF (Dashboard e Relatórios).
//  As bibliotecas só são carregadas quando o usuário clica em "Exportar PDF".
// =====================================================================
const VERDE: [number, number, number] = [11, 93, 51]
const AMARELO: [number, number, number] = [245, 196, 0]

const agora = () => new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const nomeArquivo = (t: string) => `${t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')}-${new Date().toLocaleDateString('sv-SE')}.pdf`

type Doc = import('jspdf').jsPDF

/** A fonte padrão do PDF não tem alguns símbolos; troca por equivalentes. */
const limpar = (t: string | number) =>
  String(t).replace(/→/g, '>').replace(/←/g, '<').replace(/∞/g, 'sem limite').replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
    .replace(/[^\x00-\xFF–—…•€·]/g, '')

function cabecalho(doc: Doc, titulo: string, subtitulo: string) {
  const w = doc.internal.pageSize.getWidth()
  doc.setFillColor(...VERDE)
  doc.rect(0, 0, w, 22, 'F')
  doc.setFillColor(...AMARELO)
  doc.roundedRect(10, 5, 12, 12, 2, 2, 'F')
  doc.setTextColor(...VERDE)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text('R', 16, 13, { align: 'center' })
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(14)
  doc.text(limpar(titulo), 27, 11)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.text(`Rhino Máquinas · CRM · gerado em ${agora()}`, 27, 17)
  doc.setTextColor(70, 82, 76)
  doc.setFontSize(9)
  const linhas = doc.splitTextToSize(limpar(subtitulo), w - 20)
  doc.text(linhas, 10, 29)
  return 29 + linhas.length * 4.2 + 2
}

function rodapes(doc: Doc) {
  const n = doc.getNumberOfPages()
  const w = doc.internal.pageSize.getWidth()
  const h = doc.internal.pageSize.getHeight()
  for (let i = 1; i <= n; i++) {
    doc.setPage(i)
    doc.setFontSize(8)
    doc.setTextColor(140, 150, 145)
    doc.text(`Página ${i} de ${n}`, w - 10, h - 6, { align: 'right' })
  }
}

/** Fotografa um trecho da tela (indicadores e gráficos) e gera o PDF, dividindo em páginas se precisar. */
export async function exportarElementoPDF(el: HTMLElement, titulo: string, subtitulo: string) {
  const [{ jsPDF }, html2canvas] = await Promise.all([import('jspdf'), import('html2canvas').then((m) => m.default)])
  const escala = 2
  // Pontos onde dá para cortar a página sem partir um cartão ao meio
  const base = el.getBoundingClientRect().top
  const cortes = [...el.querySelectorAll<HTMLElement>('.card, .kpis')].map((c) => Math.round((c.getBoundingClientRect().bottom - base) * escala) + 8 * escala)
  const canvas = await html2canvas(el, { scale: escala, backgroundColor: '#f3f5f4', useCORS: true, logging: false })
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const w = doc.internal.pageSize.getWidth()
  const h = doc.internal.pageSize.getHeight()
  const topo = cabecalho(doc, titulo, subtitulo)
  const larg = w - 20
  const pxPorMm = canvas.width / larg
  let y = 0
  let primeira = true
  while (y < canvas.height) {
    const inicio = primeira ? topo : 10
    const alturaMm = h - inicio - 12
    const max = Math.floor(alturaMm * pxPorMm)
    let fatia = Math.min(canvas.height - y, max)
    if (y + fatia < canvas.height) {
      const melhor = cortes.filter((c) => c > y + max * 0.3 && c <= y + max).sort((a, b) => b - a)[0]
      if (melhor) fatia = Math.min(melhor, canvas.height) - y
    }
    const parte = document.createElement('canvas')
    parte.width = canvas.width
    parte.height = fatia
    parte.getContext('2d')!.drawImage(canvas, 0, y, canvas.width, fatia, 0, 0, canvas.width, fatia)
    if (!primeira) doc.addPage()
    doc.addImage(parte.toDataURL('image/jpeg', 0.92), 'JPEG', 10, inicio, larg, fatia / pxPorMm)
    y += fatia
    primeira = false
  }
  rodapes(doc)
  doc.save(nomeArquivo(titulo))
}

export interface SecaoPDF { titulo: string; colunas: string[]; linhas: (string | number)[][] }

/** Gera um PDF com tabelas (texto nítido, quebra de página automática). */
export async function exportarTabelasPDF(titulo: string, subtitulo: string, secoes: SecaoPDF[]) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  let y = cabecalho(doc, titulo, subtitulo)
  const h = doc.internal.pageSize.getHeight()
  for (const s of secoes) {
    if (y > h - 40) { doc.addPage(); y = 14 }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11.5)
    doc.setTextColor(...VERDE)
    doc.text(limpar(s.titulo), 10, y + 4)
    autoTable(doc, {
      startY: y + 7,
      head: [s.colunas.map(limpar)],
      body: s.linhas.length ? s.linhas.map((l) => l.map(limpar)) : [[{ content: 'Sem dados no filtro atual.', colSpan: s.colunas.length }] as never],
      margin: { left: 10, right: 10 },
      styles: { fontSize: 8.5, cellPadding: 1.8, textColor: [28, 36, 32], lineColor: [223, 229, 226], lineWidth: 0.1 },
      headStyles: { fillColor: [231, 243, 236], textColor: VERDE, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [250, 251, 250] },
      columnStyles: Object.fromEntries(s.colunas.map((_, i) => [i, { halign: i === 0 ? 'left' : 'right' }])),
    })
    y = (doc as Doc & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10
  }
  rodapes(doc)
  doc.save(nomeArquivo(titulo))
}
