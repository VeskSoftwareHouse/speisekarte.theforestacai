import { useEffect, useState } from 'react'
import { supabase } from '@shared/supabaseClient'
import type { Recibo, ReciboProduto } from './useRecibos'

/** Um item comprado (de um recibo que deu entrada no estoque) com o quanto custou. */
export interface ItemGasto {
  reciboId: string
  data: string
  loja: string
  nome: string
  unidade: string
  quantidade: number
  /** Total pago por este item, em CHF (0 quando o recibo não trouxe o preço). */
  total: number
}

interface Linha {
  pedido_compra_id: string
  quantidade: number
  valor_unitario: number | null
  insumos: { nome: string; unidade: string } | { nome: string; unidade: string }[] | null
}

const cap = (n: string) => {
  const t = n.trim()
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/**
 * Itens de todos os recibos: os produtos lidos de cada recibo e, para os que
 * ainda não têm essa leitura mas deram entrada no estoque, os itens da compra.
 * Recibos sem nenhum dos dois não aparecem: o painel não sabe o que há neles.
 */
export function useItensRecibos(recibos: Recibo[], produtos: ReciboProduto[]) {
  const [itens, setItens] = useState<ItemGasto[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const porId = new Map(recibos.map((r) => [r.id, r]))
    const doProduto: ItemGasto[] = []
    const comProdutos = new Set<string>()
    for (const p of produtos) {
      const r = porId.get(p.recibo_id)
      if (!r) continue
      comProdutos.add(r.id)
      doProduto.push({ reciboId: r.id, data: r.data, loja: r.loja, nome: cap(p.nome), unidade: '', quantidade: 1, total: p.total ?? 0 })
    }
    const porPedido = new Map<string, Recibo>()
    for (const r of recibos) if (r.pedido_compra_id && !comProdutos.has(r.id)) porPedido.set(r.pedido_compra_id, r)
    if (porPedido.size === 0) {
      setItens(doProduto)
      return
    }
    let vivo = true
    setLoading(true)
    ;(async () => {
      const ids = [...porPedido.keys()]
      const linhas: Linha[] = []
      for (let i = 0; i < ids.length; i += 100) {
        const { data } = await supabase
          .from('pedido_compra_itens')
          .select('pedido_compra_id, quantidade, valor_unitario, insumos(nome, unidade)')
          .in('pedido_compra_id', ids.slice(i, i + 100))
        linhas.push(...((data ?? []) as unknown as Linha[]))
      }
      if (!vivo) return
      const lista: ItemGasto[] = []
      for (const l of linhas) {
        const r = porPedido.get(l.pedido_compra_id)
        const ins = Array.isArray(l.insumos) ? l.insumos[0] : l.insumos
        if (!r || !ins) continue
        const quantidade = Number(l.quantidade)
        lista.push({
          reciboId: r.id,
          data: r.data,
          loja: r.loja,
          nome: cap(ins.nome),
          unidade: ins.unidade,
          quantidade,
          total: Math.round(quantidade * Number(l.valor_unitario ?? 0) * 100) / 100,
        })
      }
      setItens([...doProduto, ...lista])
      setLoading(false)
    })()
    return () => {
      vivo = false
    }
  }, [recibos, produtos])

  return { itens, loading }
}
