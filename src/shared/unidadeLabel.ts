import type { Unidade } from './types'

/** Unidade abreviada — o que aparece ao lado de quantidades, saldos e campos
 * (3,876 kg · 95,445 L · 12 un). */
export const UNIDADE_LABEL: Record<Unidade, string> = {
  kg: 'kg',
  g: 'g',
  l: 'L',
  ml: 'mL',
  unidade: 'un',
}

/** Nome por extenso, para quando a unidade é a própria escolha (ex.: lista de
 * unidades no cadastro do insumo). */
export const UNIDADE_NOME: Record<Unidade, string> = {
  kg: 'quilogramas',
  g: 'gramas',
  l: 'litros',
  ml: 'mililitros',
  unidade: 'unidades',
}
