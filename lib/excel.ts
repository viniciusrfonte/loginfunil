import * as XLSX from 'xlsx'

export type Planilha = { nome: string; linhas: Record<string, unknown>[] }

/** Gera e baixa um arquivo Excel (.xlsx) com uma ou mais abas. */
export function exportarExcel(arquivo: string, planilhas: Planilha[]) {
  const wb = XLSX.utils.book_new()
  for (const p of planilhas) {
    const ws = XLSX.utils.json_to_sheet(p.linhas.length ? p.linhas : [{ '': 'Sem dados' }])
    const cab = Object.keys(p.linhas[0] ?? {})
    ws['!cols'] = cab.map((c) => ({ wch: Math.min(45, Math.max(c.length, ...p.linhas.map((l) => String(l[c] ?? '').length)) + 2) }))
    XLSX.utils.book_append_sheet(wb, ws, p.nome.slice(0, 31))
  }
  XLSX.writeFile(wb, arquivo.endsWith('.xlsx') ? arquivo : `${arquivo}.xlsx`)
}
