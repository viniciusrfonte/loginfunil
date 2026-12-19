import { CheckCircle2, CircleDot, ClipboardCheck, Layers, PauseCircle, PlayCircle, XCircle } from 'lucide-react'
import Dropdown, { Opcao, SecaoTitulo } from './Dropdown'
import { STATUS_OPCOES, type StatusFiltro } from '../../lib/filtros'

const ICONES: Record<StatusFiltro, React.ReactNode> = {
  todos: <Layers size={16} />,
  andamento: <CircleDot size={16} color="#1d4ed8" />,
  vendido: <CheckCircle2 size={16} color="#15803d" />,
  perdido: <XCircle size={16} color="#b91c1c" />,
  pausado: <PauseCircle size={16} color="#a16207" />,
  nao_pausado: <PlayCircle size={16} color="#0e7490" />,
}

export default function StatusSelect({ valor, mudar }: { valor: StatusFiltro; mudar: (v: StatusFiltro) => void }) {
  return (
    <Dropdown icone={<ClipboardCheck size={17} />} rotulo={STATUS_OPCOES.find((s) => s.valor === valor)?.rotulo} ativo={valor !== 'todos'} largura={260}>
      {(fechar) => (
        <>
          <SecaoTitulo>Status da negociação</SecaoTitulo>
          {STATUS_OPCOES.map((s) => (
            <Opcao key={s.valor} icone={ICONES[s.valor]} selecionada={s.valor === valor} onClick={() => { mudar(s.valor); fechar() }}>{s.rotulo}</Opcao>
          ))}
        </>
      )}
    </Dropdown>
  )
}

export { ICONES as ICONES_STATUS }
