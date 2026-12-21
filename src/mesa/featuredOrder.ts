import type { MenuItem } from '../shared/types'

/** Copo de montar: o cliente escolhe os ingredientes (não é um copo pronto). */
export function isBuildYourOwn(item: MenuItem): boolean {
  return !item.copo_pronto && item.nome.toLowerCase().includes('açaí')
}

/**
 * Ordem da página de Destaques: primeiro os copos de montar, depois os copos
 * prontos de 500 ml, depois os prontos de 300 ml e, por último, o resto.
 * Dentro de cada grupo vale a ordem que já vinha do cardápio (o sort é estável).
 */
function featuredRank(item: MenuItem): number {
  const nome = item.nome.toLowerCase()
  if (isBuildYourOwn(item)) return 0
  if (item.copo_pronto && nome.includes('500')) return 1
  if (item.copo_pronto && nome.includes('300')) return 2
  return 3
}

export function sortFeatured<T extends MenuItem>(items: T[]): T[] {
  return [...items].sort((a, b) => featuredRank(a) - featuredRank(b))
}
