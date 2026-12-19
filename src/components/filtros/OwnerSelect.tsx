import { useState } from 'react'
import { ChevronDown, ChevronRight, User } from 'lucide-react'
import Dropdown, { Opcao, SecaoTitulo } from './Dropdown'
import { useAuth } from '../../lib/auth'

/** Responsável: Todas / Minhas / vendedores marcados (vários). */
export default function OwnerSelect({ responsavel, responsaveis, mudar }: {
  responsavel: 'todas' | 'minhas'
  responsaveis: string[]
  mudar: (responsavel: 'todas' | 'minhas', responsaveis: string[]) => void
}) {
  const { usuarios, ehGestao } = useAuth()
  const [busca, setBusca] = useState('')
  const [marcados, setMarcados] = useState<string[]>(responsaveis)
  const [secaoAberta, setSecaoAberta] = useState(true)

  const rotulo = responsaveis.length
    ? responsaveis.length === 1 ? usuarios.find((u) => u.id === responsaveis[0])?.nome ?? '1 responsável' : `${responsaveis.length} responsáveis`
    : responsavel === 'minhas' ? 'Minhas negociações' : 'Todas as negociações'
  const lista = usuarios.filter((u) => u.nome.toLowerCase().includes(busca.trim().toLowerCase()))

  return (
    <Dropdown icone={<User size={17} />} rotulo={rotulo} ativo={responsavel !== 'todas' || responsaveis.length > 0}>
      {(fechar) => (
        <>
          <div className="dd-busca"><input className="inp" placeholder="Pesquisar" value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus /></div>
          <Opcao selecionada={responsavel === 'todas' && responsaveis.length === 0} onClick={() => { setMarcados([]); mudar('todas', []); fechar() }}>Todas as negociações</Opcao>
          <Opcao selecionada={responsavel === 'minhas' && responsaveis.length === 0} onClick={() => { setMarcados([]); mudar('minhas', []); fechar() }}>Minhas negociações</Opcao>
          {ehGestao && (
            <>
              <button type="button" className="dd-secao dd-secao-botao" onClick={() => setSecaoAberta(!secaoAberta)}>
                {secaoAberta ? <ChevronDown size={14} /> : <ChevronRight size={14} />} Responsáveis
              </button>
              {secaoAberta && (
                <div className="dd-rolagem">
                  {lista.map((u) => (
                    <label key={u.id} className="dd-check">
                      <input type="checkbox" checked={marcados.includes(u.id)} onChange={(e) => setMarcados(e.target.checked ? [...marcados, u.id] : marcados.filter((x) => x !== u.id))} />
                      <span>{u.nome}</span>
                    </label>
                  ))}
                  {lista.length === 0 && <div className="sub" style={{ padding: '6px 12px' }}>Ninguém encontrado.</div>}
                </div>
              )}
              <div className="dd-rodape">
                <button type="button" className="btn peq" onClick={() => setMarcados([])}>Limpar</button>
                <button type="button" className="btn pri peq" onClick={() => { mudar('todas', marcados); fechar() }}>Aplicar</button>
              </div>
            </>
          )}
          {!ehGestao && <SecaoTitulo>Vendedores veem apenas as próprias negociações</SecaoTitulo>}
        </>
      )}
    </Dropdown>
  )
}
