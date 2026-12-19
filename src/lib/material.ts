// =====================================================================
//  MATERIAL DE APOIO — mesma organização da pasta INTERFORM no Google Drive.
//  Para incluir um arquivo: no Drive, clique com o botão direito no arquivo,
//  "Compartilhar" > "Copiar link", e cole o ID (o trecho entre /d/ e /view)
//  em um novo item abaixo. Pastas usam o ID que aparece depois de /folders/.
// =====================================================================

export const PASTA_DRIVE = 'https://drive.google.com/drive/folders/1DLCeF-9l-t6Vm4aOIl2RHjVUsAAFttOl'
export const LINK_TREINAMENTO = 'https://funildevendasrhino.vercel.app/#inicio'

export interface ItemMaterial {
  nome: string
  id: string
  tipo: 'pdf' | 'planilha' | 'pasta'
  grupo?: string
}

export interface SecaoMaterial {
  titulo: string
  descricao: string
  pastaId: string
  itens: ItemMaterial[]
}

export const linkDrive = (i: ItemMaterial) =>
  i.tipo === 'pasta' ? `https://drive.google.com/drive/folders/${i.id}` : `https://drive.google.com/file/d/${i.id}/view`

const pdf = (nome: string, id: string, grupo?: string): ItemMaterial => ({ nome, id, tipo: 'pdf', grupo })
const pasta = (nome: string, id: string): ItemMaterial => ({ nome, id, tipo: 'pasta' })

export const MATERIAL: SecaoMaterial[] = [
  {
    titulo: 'Catálogos',
    descricao: 'Catálogos das máquinas para enviar ao cliente.',
    pastaId: '1KQgiae0cam5VCJyNNm245u9C2atoujpF',
    itens: [
      pdf('RMC 3000 plus', '1KhRN5JSQ7CtOniNKespqp5ps6aJrGOvo', 'Router CNC · 3000'),
      pdf('RMC 3000 EXPERT', '1ZmLnj_lUNNxnWPXiIB3TG3f70KKypo1o', 'Router CNC · 3000'),
      pdf('RMC 3000 EXPERT START', '1sxbmKtJ6o6GbtWW267g390lPmBmj61_-', 'Router CNC · 3000'),
      pdf('RMC 3000 EXPERT 2S', '1vBZ7PfRl1Uw8UxXXKpVPnYgDHGa4Gcot', 'Router CNC · 3000'),
      pdf('RMC 3000 EXPERT ATC Importada', '14fnGWjscWDrOz8ogiVIZP4mE4AAQpw0q', 'Router CNC · 3000'),
      pdf('RMC 3000 ABSOLUTE', '1tkkA2EG4DWzmUSbXHgv5Q7E61G0XT_Gs', 'Router CNC · 3000'),
      pdf('RMC 3000 ABSOLUTE ATC', '1p9IVuT2CQaSH8IaJSPWkqX6qpruzx1o9', 'Router CNC · 3000'),
      pdf('RMC PLUS PRO 3000', '1wGTHWBcsSYcDMyKwHgAKv0Yy5xAfFmhP', 'Router CNC · 3000'),
      pdf('RMC 5000 plus', '1qyuQdGYEVqXJb2QmxVpNkg4yetmJgfA7', 'Router CNC · 5000'),
      pdf('RMC 5000 2S plus', '1pRLe3r4YQUmS-ZjfZAZIV0MnpxumK_Qh', 'Router CNC · 5000'),
      pdf('RMC 5000 2S EXPERT', '1oPMFCfAuvbGjW8GtD24RhPFkGOk9aT4Q', 'Router CNC · 5000'),
      pdf('RMC 5000 2S EXPERT START', '1lZfLQuqtiTix_o1gWy_G2YcY7tDFsAMW', 'Router CNC · 5000'),
      pdf('RMC 5000 ABSOLUTE ATC', '1B_vfOlapoCD2zxuq8oJPQldICUAlDPzH', 'Router CNC · 5000'),
      pdf('RMC 5000 ABSOLUTE 2S ATC', '1BKY9SnLqTvK7O_Q3ZtL_cng512e41-VG', 'Router CNC · 5000'),
      pdf('RMC 5000 ABSOLUTE 2S – Novo 2026', '1vk8Dl0m6ipQ4Iq4NfHw7O878_0eQAqbz', 'Router CNC · 5000'),
      pdf('RMC PLUS PRO 5000 2S', '1SB6gttW3zG32Jgzq8p2DdyOpa_h2cDHO', 'Router CNC · 5000'),
      pdf('RCB 5G', '1jnjncGy17KD9rTxdVrlUfY1Ot5AoRBsy', 'RCB e mesa de corte'),
      pdf('RCB 6G', '1h4Ef720ImEZbihtbsW2muTlhNX4YgeVv', 'RCB e mesa de corte'),
      pdf('RCB 7G', '1hYTW9Hwg_GQQIwyFfeD41fHB0YadHXt4', 'RCB e mesa de corte'),
      pdf('RhinoCut 1625 – Mesa de Corte', '1X8ojZnTbmLGjJEDs8WYHCk_urRrLtaEK', 'RCB e mesa de corte'),
      pdf('RML 1310 – Laser CO2', '1Zgo8A7TR5WGN24L51jeB4xVeVfUlxJYG', 'Laser'),
      pdf('RML 1325 – Laser CO2', '1hcTg-oWidl32EfW1u3kfHOnnMS2gP_l0', 'Laser'),
      pdf('Fiber Laser', '1n6O1P728IYz6-rJnuR59oaJbL70lG4Ox', 'Laser'),
      pdf('RMF 1530 – 1500W / 3000W', '1rGzzryv3n04xJ-G0MJyZLjMp4hpnMPHi', 'Laser'),
      pdf('RMF 1530 – 3000W Feira', '1BNnZi7OjenvfIVJwWhI4TUXDCzrr8LeZ', 'Laser'),
      pdf('RMS 1500 – Solda Laser', '1QJ-VGA-ZAGb6aM_axBqedtizM0N74p3H', 'Laser'),
      pdf('Dobradeira Letra Caixa', '1JseBcyhigTL5p90zK0DvTrbX16jw6vBR', 'Letra caixa'),
      pdf('Dobradeira Letra Caixa TRIM', '1qr7HBtNu9cJn59vUTfNv3QeMaEa6CRT2', 'Letra caixa'),
      pdf('Solda Letra Caixa', '18N-3HAYsEjEB5X_LSYoc1ulDSuRwZAOL', 'Letra caixa'),
    ],
  },
  {
    titulo: 'Tabelas de cálculos',
    descricao: 'Calculadoras e tabelas de cartão de crédito para montar condições de pagamento.',
    pastaId: '1KrR-w5M8GwWlDXrIjsW3E6-iw5qqwW6v',
    itens: [
      { nome: 'Tabela Cartão de Crédito – atualizada maio 2026', id: '1Zx84srUreO9oGC9nBOWWlDFuiUAqash9', tipo: 'planilha' },
      { nome: 'Calculadora Cartão', id: '1r_Mvl190xgc9fEAuTfsSDelsym5x-A5M', tipo: 'planilha' },
      { nome: 'Cópia de Calculadora Cartão', id: '1L3J-EKuq7UjupnF8J3mq2YTJHoaprGcV', tipo: 'planilha' },
    ],
  },
  {
    titulo: 'Vídeos',
    descricao: 'Vídeos das máquinas trabalhando, organizados por modelo.',
    pastaId: '1GtBz0dm9s8yzRmb6EBErPtLeBoq-b2GF',
    itens: [
      pasta('3000 PLUS', '175-XvazDH3eFgOXnbkwVNgyVfeT1F476'),
      pasta('3000 EXPERT', '1Lj7lXOuIxbbSduM4_g4caYHFUIF92QPt'),
      pasta('EXPERT ATC', '1a8W5nYhIWfH9t13ihL7h0JRRZkrf_jAu'),
      pasta('3000 ABSOLUTE ATC', '1isRBo4r4PQWVcur1HWmiUguWLT4zaC12'),
      pasta('5000 2S ABSOLUTE', '1mp-OHIrWfZ5QttG5Ksad3TtJchmPuOR8'),
      pasta('5500 2S', '1-90DMqWyzbJ8dPwJI4t1GMyUV5WphLJe'),
      pasta('RHINO CUT 1625', '1vxvFk3eI2dWAfkL7AjU0Yq4dNsYmJD5I'),
      pasta('1310', '1SZFki9PsP4etgECiPq30_xYDe4Rl1PE5'),
      pasta('1325', '14SMcpScEXAz5POAtyvEUI_l2H2anlJng'),
      pasta('Laser tecido', '1nPLsg7IH-T7UmeonT5J5q4usUSHO-hvU'),
      pasta('Fiber', '1o-R8dGfUO1OxIV99Im6P7lFJGb8P1HNM'),
      pasta('Fiber metal', '16ogm-nQ23pmL5pWnYviaMUR1j9pZGOsQ'),
      pasta('Solda laser', '1vQdjGXxE30IdaXO9komf0TpHEflFuxhl'),
      pasta('Dobradeira de letra caixa', '1gko0lb55tl466gmikejRwFgt2_Pljnmp'),
      pasta('Solda letra caixa', '1fl0Ux3792pMqmtfXMQQuuvhAL5m2eVxM'),
      pasta('Vídeos máquinas', '16Rvu7FCVPtJMzbjNIdY9OFvI6pOO8mwq'),
    ],
  },
  {
    titulo: 'Promoções e QR codes',
    descricao: 'Material de feira e QR codes das unidades Rhino.',
    pastaId: '1DLCeF-9l-t6Vm4aOIl2RHjVUsAAFttOl',
    itens: [
      pdf('Promoção Feira – Vendedores', '1l6yzn0KzilLaAxgGKEdnu3LAUlAxZkCO'),
      pdf('QR Rhino – Matriz', '1MfLXVTMWUH7en4SzYyJ9745bHyph7wbk'),
      pdf('QR Rhino – Filial', '1ZdrBl1v4VTBMUIexFpxr7RhJ65h0XdcD'),
      pdf('QR Rhino – Comércio', '1yMFF0-Cs2fiQ82R5z2Mm2ZF8--oMdw1V'),
    ],
  },
]
