/**
 * Quantidade de estoque no formato brasileiro: vírgula nos decimais e ponto
 * nos milhares (3,876 · 95,445 · 1.250). Arredonda a 3 casas e tira o "ruído"
 * de ponto flutuante (1.0000000002 → 1).
 */
export function formatQuantidade(quantidade: number): string {
  return quantidade.toLocaleString('pt-BR', { maximumFractionDigits: 3 })
}
