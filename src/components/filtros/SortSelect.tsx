import { ArrowDownWideNarrow } from 'lucide-react'
import Dropdown, { Opcao, SecaoTitulo } from './Dropdown'
import { ORDENACOES, type Ordem } from '../../lib/filtros'

export default function SortSelect({ valor, mudar }: { valor: Ordem; mudar: (v: Ordem) => void }) {
  return (
    <Dropdown icone={<ArrowDownWideNarrow size={17} />} rotulo={ORDENACOES.find((o) => o.valor === valor)?.rotulo} largura={270}>
      {(fechar) => (
        <>
          <SecaoTitulo>Ordenação</SecaoTitulo>
          <div className="dd-rolagem" style={{ maxHeight: 360 }}>
            {ORDENACOES.map((o) => (
              <Opcao key={o.valor} selecionada={o.valor === valor} onClick={() => { mudar(o.valor); fechar() }}>{o.rotulo}</Opcao>
            ))}
          </div>
        </>
      )}
    </Dropdown>
  )
}
