import { Link } from 'react-router-dom'
import { Filter, Settings } from 'lucide-react'
import Dropdown, { Opcao, SecaoTitulo } from './Dropdown'
import { useFunis } from '../../lib/funis'
import { useAuth } from '../../lib/auth'

export default function FunnelSelect({ valor, mudar }: { valor: string; mudar: (id: string) => void }) {
  const { funis, nomeFunil } = useFunis()
  const { ehAdmin } = useAuth()
  const ativos = funis.filter((f) => f.ativo)
  return (
    <Dropdown icone={<Filter size={17} />} rotulo={nomeFunil(valor)}>
      {(fechar) => (
        <>
          <SecaoTitulo>Funil de vendas</SecaoTitulo>
          {ativos.map((f) => (
            <Opcao key={f.id} selecionada={f.id === valor} onClick={() => { mudar(f.id); fechar() }}>{f.nome}</Opcao>
          ))}
          {ehAdmin && (
            <div className="dd-rodape-link">
              <Link to="/configuracoes?aba=funis" onClick={fechar}><Settings size={14} /> Configurar funis</Link>
            </div>
          )}
        </>
      )}
    </Dropdown>
  )
}
