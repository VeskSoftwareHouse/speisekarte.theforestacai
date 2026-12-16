import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '@shared/supabaseClient'
import { dateKeyToDate, endOfDay } from '../dateUtils'
import { fetchPaged } from './fetchPaged'
import { useLiveRefetch } from './useLiveRefetch'

export type CupStatus = 'disponivel' | 'em_preparo' | 'pronto'

export interface OrderCup {
  id: string
  order_id: string
  order_item_id: string
  numero: number
  status: CupStatus
  responsavel_id: string | null
  responsavel_nome: string | null
  responsavel_cor: string | null
  iniciado_em: string | null
  pronto_em: string | null
}

export type AcaoCopo = 'pegar_copo' | 'concluir_copo' | 'devolver_copo' | 'transferir_copo'

const RECUSA: Record<AcaoCopo, string> = {
  pegar_copo: 'Esse copo já foi pego por outra pessoa.',
  concluir_copo: 'Esse copo não está mais com você.',
  devolver_copo: 'Esse copo mudou de situação. Confira a tela.',
  transferir_copo: 'Não deu para transferir: o copo mudou de situação.',
}

/**
 * Copos do dia, em tempo real. `ativo` é false enquanto o banco não tem a
 * tabela (ver supabase/migracao-fila-por-copo.sql): aí o painel segue no
 * quadro por pedido, como antes.
 */
export function useCups(selectedDateKey: string) {
  const [ativo, setAtivo] = useState(false)
  const [cups, setCups] = useState<OrderCup[]>([])
  const [conectado, setConectado] = useState(false)
  const [ocupados, setOcupados] = useState<Set<string>>(new Set())
  const [aviso, setAviso] = useState<string | null>(null)

  const buscar = useCallback(async () => {
    const dia = dateKeyToDate(selectedDateKey)
    try {
      const rows = await fetchPaged<OrderCup>((from, to) =>
        supabase
          .from('order_cups')
          .select('*, orders!inner(criado_em)')
          .gte('orders.criado_em', dia.toISOString())
          .lte('orders.criado_em', endOfDay(dia).toISOString())
          .order('id')
          .range(from, to),
      )
      setCups(rows)
      setAtivo(true)
    } catch {
      // Sem a tabela, ou sem rede: fica com o que já tinha.
    }
  }, [selectedDateKey])

  useEffect(() => {
    buscar()
  }, [buscar])

  useEffect(() => {
    if (!ativo) return
    const channel = supabase
      .channel('equipe-cups-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_cups' }, () => buscar())
      .subscribe((status) => setConectado(status === 'SUBSCRIBED'))
    return () => {
      supabase.removeChannel(channel)
    }
  }, [ativo, buscar])

  useLiveRefetch(buscar, 15_000, conectado)

  useEffect(() => {
    if (!aviso) return
    const id = setTimeout(() => setAviso(null), 5000)
    return () => clearTimeout(id)
  }, [aviso])

  const agir = useCallback(
    async (acao: AcaoCopo, cupId: string, paraId?: string) => {
      setOcupados((prev) => new Set(prev).add(cupId))
      setAviso(null)
      const { data, error } = await supabase.rpc(acao, paraId ? { p_copo: cupId, p_para: paraId } : { p_copo: cupId })
      if (error) setAviso(`Não foi possível salvar: ${error.message}`)
      else if (data === false) setAviso(RECUSA[acao])
      await buscar()
      setOcupados((prev) => {
        const next = new Set(prev)
        next.delete(cupId)
        return next
      })
    },
    [buscar],
  )

  /**
   * Pega de uma vez os copos livres de uma comanda. Os dois tablets percorrem
   * na mesma ordem: quem perde o primeiro copo para ali, e a comanda não sai
   * repartida por um toque simultâneo.
   */
  const pegarComanda = useCallback(
    async (cupIds: string[]) => {
      setOcupados((prev) => new Set([...prev, ...cupIds]))
      setAviso(null)
      for (const [i, id] of cupIds.entries()) {
        const { data, error } = await supabase.rpc('pegar_copo', { p_copo: id })
        if (error) setAviso(`Não foi possível salvar: ${error.message}`)
        else if (data === false) setAviso(i === 0 ? 'Essa comanda já foi pega por outra pessoa.' : RECUSA.pegar_copo)
        if (error || (data === false && i === 0)) break
      }
      await buscar()
      setOcupados((prev) => new Set([...prev].filter((id) => !cupIds.includes(id))))
    },
    [buscar],
  )

  const porPedido = useMemo(() => {
    const map: Record<string, OrderCup[]> = {}
    for (const c of cups) (map[c.order_id] ??= []).push(c)
    return map
  }, [cups])

  return { ativo, porPedido, ocupados, aviso, agir, pegarComanda }
}
