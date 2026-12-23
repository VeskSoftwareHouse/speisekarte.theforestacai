/** Categorias dos recibos. As chaves precisam bater com as de api/read-receipt.ts. */
export const CATEGORIAS_RECIBO = [
  { id: 'comida', nome: 'Comida e supermercado', cor: '#22a35a' },
  { id: 'restaurante', nome: 'Restaurante e café', cor: '#f08a24' },
  { id: 'material', nome: 'Material e loja', cor: '#3b82f6' },
  { id: 'eletro', nome: 'Eletrodomésticos', cor: '#8b5cf6' },
  { id: 'casa', nome: 'Casa e contas', cor: '#b07d3a' },
  { id: 'transporte', nome: 'Transporte', cor: '#14a3b0' },
  { id: 'saude', nome: 'Saúde e farmácia', cor: '#e5484d' },
  { id: 'roupa', nome: 'Roupas', cor: '#d6409f' },
  { id: 'outros', nome: 'Outros', cor: '#8a8398' },
] as const

const POR_ID = Object.fromEntries(CATEGORIAS_RECIBO.map((c) => [c.id, c]))
export const categoriaDe = (id: string) => POR_ID[id] ?? POR_ID.outros

const pad = (n: number) => String(n).padStart(2, '0')

export function hoje() {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** 'AAAA-MM-DD' lido como data local (sem o deslocamento de fuso do `new Date(string)`). */
export function lerData(s: string) {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const formatarData = (s: string) => lerData(s).toLocaleDateString('pt-BR')
export const nomeDoMes = (ym: string) => lerData(ym.slice(0, 7) + '-01').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
export const mesCurto = (i: number) => new Date(2026, i, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')

export const dinheiro = (v: number) => new Intl.NumberFormat('de-CH', { style: 'currency', currency: 'CHF' }).format(v || 0)
export const numero = (v: number) => new Intl.NumberFormat('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v || 0)
export const inteiro = (v: number) => new Intl.NumberFormat('de-CH', { maximumFractionDigits: 0 }).format(v || 0)

/** Só recibos a partir desta data dão entrada no estoque; os anteriores ficam só como despesa. */
export const ESTOQUE_DESDE = '2026-12-01'

export const normalizar = (s: string) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

const aspas = (s: string | null | undefined) => '"' + String(s ?? '').replace(/"/g, '""') + '"'
const decimal = (v: number) => (+v || 0).toFixed(2).replace('.', ',')

/** CSV com ponto e vírgula e BOM, para abrir direto no Excel (configuração em português). */
export function csvRecibos(lista: { data: string; loja: string; categoria: string; valor: number; observacao: string | null }[]) {
  return (
    '\ufeff' +
    [
      'Data;Loja;Categoria;Valor (CHF);Observação',
      ...lista.map((r) =>
        [formatarData(r.data), aspas(r.loja), aspas(categoriaDe(r.categoria).nome), decimal(r.valor), aspas(r.observacao)].join(';'),
      ),
    ].join('\r\n')
  )
}

export function baixarArquivo(nome: string, conteudo: string, tipo = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }))
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
