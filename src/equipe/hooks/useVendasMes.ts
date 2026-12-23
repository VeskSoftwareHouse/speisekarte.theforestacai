import { useEffect, useState } from 'react'
import { supabase } from '@shared/supabaseClient'
import { PAID_STATUSES } from '@shared/types'
import { endOfMonth, isoToDateKey, startOfMonth } from '../dateUtils'
import { fetchPaged } from './fetchPaged'

export interface VendaDia {
  /** "AAAA-MM-DD" no horário local da loja. */
  data: string
  pedidos: number
  /** Faturamento sem gorjeta — o mesmo número que Relatórios mostra como "sem as gorjetas". */
  liquido: number
  /** Com gorjeta — o mesmo número do cartão "Faturamento" de Relatórios. */
  bruto: number
}

export interface VendasMes {
  dias: VendaDia[]
  pedidos: number
  liquido: number
  bruto: number
  loading: boolean
  error: string | null
}

interface Linha {
  criado_em: string
  valor_pago: number | null
  gorjeta: number | null
}

const num = (v: number | string | null | undefined) => {
  const n = typeof v === 'string' ? Number(v) : (v ?? 0)
  return Number.isFinite(n) ? n : 0
}

/**
 * As vendas reais do totem num mês ("AAAA-MM"): só pedidos pagos, a mesma
 * regra e a mesma conta de Relatórios (valor_pago, e a gorjeta à parte). É o
 * que alimenta o faturamento da Planilha sem ninguém digitar nada.
 */
export function useVendasMes(ym: string): VendasMes {
  const [estado, setEstado] = useState<VendasMes>({ dias: [], pedidos: 0, liquido: 0, bruto: 0, loading: true, error: null })

  useEffect(() => {
    let vivo = true
    const [ano, mes] = ym.split('-').map(Number)
    const base = new Date(ano, mes - 1, 1)
    setEstado((e) => ({ ...e, loading: true }))
    fetchPaged<Linha>((from, to) =>
      supabase
        .from('orders')
        .select('criado_em, valor_pago, gorjeta')
        .in('status', PAID_STATUSES)
        .gte('criado_em', startOfMonth(base).toISOString())
        .lte('criado_em', endOfMonth(base).toISOString())
        .order('criado_em', { ascending: true })
        .range(from, to),
    )
      .then((linhas) => {
        if (!vivo) return
        const porDia = new Map<string, VendaDia>()
        let pedidos = 0
        let liquido = 0
        let bruto = 0
        for (const l of linhas) {
          const b = num(l.valor_pago)
          const li = b - num(l.gorjeta)
          const chave = isoToDateKey(l.criado_em)
          const d = porDia.get(chave) ?? { data: chave, pedidos: 0, liquido: 0, bruto: 0 }
          d.pedidos++
          d.liquido += li
          d.bruto += b
          porDia.set(chave, d)
          pedidos++
          liquido += li
          bruto += b
        }
        setEstado({ dias: [...porDia.values()], pedidos, liquido, bruto, loading: false, error: null })
      })
      .catch((err) => {
        if (!vivo) return
        setEstado({ dias: [], pedidos: 0, liquido: 0, bruto: 0, loading: false, error: err instanceof Error ? err.message : 'Falha ao carregar as vendas.' })
      })
    return () => {
      vivo = false
    }
  }, [ym])

  return estado
}
