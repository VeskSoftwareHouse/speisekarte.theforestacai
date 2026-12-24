import { useMemo, useState } from 'react'
import { Loader, Search, X } from 'lucide-react'
import type { ItemGasto } from '../hooks/useItensRecibos'
import { UNIDADE_LABEL } from '@shared/unidadeLabel'
import { formatQuantidade } from '@shared/formatQuantidade'
import { dinheiro, normalizar } from './recibosUtil'

interface Props {
  /** Itens já limitados ao período escolhido. */
  itens: ItemGasto[]
  periodo: 'mes' | 'ano'
  setPeriodo: (p: 'mes' | 'ano') => void
  rotuloPeriodo: string
  selecionados: string[]
  setSelecionados: (v: string[]) => void
  busca: string
  setBusca: (v: string) => void
  /** Recibos com foto cujos itens ainda não foram lidos. */
  semItens: number
  lendo: { feitos: number; total: number } | null
  onLerAntigos: () => void
  onParar: () => void
}

/** Itens que a busca ou a seleção está olhando agora. */
export function itensAtivos(itens: ItemGasto[], selecionados: string[], busca: string): ItemGasto[] {
  if (selecionados.length) return itens.filter((i) => selecionados.includes(i.nome))
  const termos = busca.split(/[,;+]/).map((t) => normalizar(t.trim())).filter(Boolean)
  if (!termos.length) return []
  return itens.filter((i) => termos.some((t) => normalizar(i.nome).includes(t)))
}

export default function GastoPorItem({ itens, periodo, setPeriodo, rotuloPeriodo, selecionados, setSelecionados, busca, setBusca, semItens, lendo, onLerAntigos, onParar }: Props) {
  const [abrirTodos, setAbrirTodos] = useState(false)

  const porNome = useMemo(() => {
    const m = new Map<string, { nome: string; total: number; qtd: number; unidade: string; compras: number }>()
    for (const i of itens) {
      const x = m.get(i.nome) ?? { nome: i.nome, total: 0, qtd: 0, unidade: i.unidade, compras: 0 }
      x.total += i.total
      x.qtd += i.quantidade
      x.compras += 1
      m.set(i.nome, x)
    }
    return [...m.values()].sort((a, b) => b.total - a.total)
  }, [itens])

  const termos = busca.split(/[,;+]/).map((t) => normalizar(t.trim())).filter(Boolean)
  const visiveis = termos.length ? porNome.filter((x) => termos.some((t) => normalizar(x.nome).includes(t))) : porNome
  const lista = abrirTodos || termos.length ? visiveis : visiveis.slice(0, 8)

  const ativos = itensAtivos(itens, selecionados, busca)
  const somaAtivos = ativos.reduce((a, i) => a + i.total, 0)
  const recibosAtivos = new Set(ativos.map((i) => i.reciboId)).size
  const maxItem = Math.max(1, ...porNome.map((x) => x.total))

  const alterna = (nome: string) =>
    setSelecionados(selecionados.includes(nome) ? selecionados.filter((n) => n !== nome) : [...selecionados, nome])

  return (
    <div className="rec__gasto">
      <div className="rec__gasto-cab">
        <h3 className="rec__sec">Gasto por item</h3>
        <div className="rec__gasto-per" role="group" aria-label="Período">
          <button className={periodo === 'mes' ? 'on' : ''} onClick={() => setPeriodo('mes')}>Mês</button>
          <button className={periodo === 'ano' ? 'on' : ''} onClick={() => setPeriodo('ano')}>Ano</button>
        </div>
      </div>

      <label className="rec__gasto-busca">
        <Search size={16} aria-hidden />
        <input
          type="search"
          value={busca}
          onChange={(e) => {
            setBusca(e.target.value)
            setSelecionados([])
          }}
          placeholder="Ex.: banana, morango, mirtilo"
          aria-label="Buscar item comprado"
        />
      </label>

      {lendo ? (
        <div className="rec__gasto-ler" role="status">
          <span><Loader size={16} className="spin" /> Lendo recibos… {lendo.feitos} de {lendo.total}</span>
          <i><b style={{ width: `${lendo.total ? (lendo.feitos / lendo.total) * 100 : 0}%` }} /></i>
          <button onClick={onParar}>Parar</button>
        </div>
      ) : (
        semItens > 0 && (
          <button className="rec__gasto-ler-btn" onClick={onLerAntigos}>
            Ler itens de {semItens} recibo{semItens > 1 ? 's' : ''} com foto
          </button>
        )
      )}

      {porNome.length === 0 ? (
        <p className="rec__vazio">
          Ainda não há itens em {rotuloPeriodo}. Os novos recibos guardam os itens sozinhos; para os antigos, toque em “Ler itens” acima.
        </p>
      ) : (
        <>
          {(selecionados.length > 0 || termos.length > 0) && (
            <div className="rec__gasto-total">
              <small>
                {selecionados.length > 0 ? selecionados.join(' + ') : busca.trim()} · {rotuloPeriodo}
              </small>
              <b>{dinheiro(somaAtivos)}</b>
              <span>
                {ativos.length === 0
                  ? 'Nenhum item encontrado'
                  : `${recibosAtivos} recibo${recibosAtivos > 1 ? 's' : ''} · ${ativos.length} compra${ativos.length > 1 ? 's' : ''}`}
              </span>
              <button
                className="rec__gasto-limpar"
                onClick={() => {
                  setSelecionados([])
                  setBusca('')
                }}
              >
                <X size={14} /> Limpar
              </button>
            </div>
          )}

          <div className="rec__gasto-lista">
            {lista.map((x) => {
              const on = selecionados.includes(x.nome)
              return (
                <button key={x.nome} className={`rec__barra${on ? ' on' : ''}`} onClick={() => alterna(x.nome)} aria-pressed={on}>
                  <span>
                    {x.nome} <small>{x.unidade ? `${formatQuantidade(x.qtd)} ${UNIDADE_LABEL[x.unidade as keyof typeof UNIDADE_LABEL] ?? x.unidade}` : `${x.compras}×`}</small>
                  </span>
                  <span className="rec__valor">{dinheiro(x.total)}</span>
                  <span className="rec__trilho"><i style={{ width: `${(x.total / maxItem) * 100}%`, background: 'var(--color-primary-light)' }} /></span>
                </button>
              )
            })}
            {lista.length === 0 && <p className="rec__vazio">Nenhum item com esse nome em {rotuloPeriodo}.</p>}
          </div>
          {!termos.length && visiveis.length > 8 && (
            <button className="rec__gasto-mais" onClick={() => setAbrirTodos(!abrirTodos)}>
              {abrirTodos ? 'Ver menos' : `Ver todos os ${visiveis.length} itens`}
            </button>
          )}
          <p className="rec__gasto-nota">Toque nos itens para somar vários (ex.: todas as frutas). Só entram recibos com os itens lidos.</p>
        </>
      )}
    </div>
  )
}
