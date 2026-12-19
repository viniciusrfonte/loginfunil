// =====================================================================
//  MATERIAL DE APOIO — atalhos para as pastas fixas do Google Drive.
//  O conteúdo de cada pasta é sempre o que estiver no Drive: incluir,
//  renomear ou excluir arquivos lá já vale para todos, sem mexer no CRM.
//  Para trocar uma pasta: no Drive, abra a pasta e copie o trecho do
//  endereço depois de /folders/ (é o "id" abaixo).
// =====================================================================

export const LINK_TREINAMENTO = 'https://funildevendasrhino.vercel.app/#inicio'

export interface PastaMaterial {
  titulo: string
  descricao: string
  quandoUsar: string
  id: string
  icone: 'catalogo' | 'tabela' | 'video' | 'outros'
}

export const linkPasta = (id: string) => `https://drive.google.com/drive/folders/${id}`

/** Pasta principal (INTERFORM). Na raiz ficam promoções e QR codes. */
export const PASTA_PRINCIPAL = '1DLCeF-9l-t6Vm4aOIl2RHjVUsAAFttOl'

export const PASTAS: PastaMaterial[] = [
  {
    titulo: 'Catálogos',
    descricao: 'Catálogos em PDF de todas as máquinas: Router CNC, Laser, RCB, mesa de corte e letra caixa.',
    quandoUsar: 'Envie o catálogo da máquina depois de entender a necessidade do cliente (etapa Em andamento).',
    id: '1KQgiae0cam5VCJyNNm245u9C2atoujpF',
    icone: 'catalogo',
  },
  {
    titulo: 'Tabelas de cálculos',
    descricao: 'Calculadoras e tabelas de cartão de crédito.',
    quandoUsar: 'Simule parcelas e condições de pagamento antes de montar a proposta.',
    id: '1KrR-w5M8GwWlDXrIjsW3E6-iw5qqwW6v',
    icone: 'tabela',
  },
  {
    titulo: 'Vídeos',
    descricao: 'Vídeos das máquinas trabalhando, organizados em pastas por modelo.',
    quandoUsar: 'Mostre a máquina em ação: envie o vídeo do modelo que o cliente procura.',
    id: '1GtBz0dm9s8yzRmb6EBErPtLeBoq-b2GF',
    icone: 'video',
  },
  {
    titulo: 'Promoções e QR codes',
    descricao: 'Pasta principal INTERFORM: promoções de feira e QR codes da matriz, da filial e do comércio.',
    quandoUsar: 'Material para feiras, eventos e divulgação.',
    id: PASTA_PRINCIPAL,
    icone: 'outros',
  },
]
