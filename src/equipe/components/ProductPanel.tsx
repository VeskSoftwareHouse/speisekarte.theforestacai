import { useMemo, useState } from 'react'
import { Plus, Pencil, Trash2, ImageOff, Flame, Crown } from 'lucide-react'
import type { Category, MenuItem } from '@shared/types'
import { formatCHF } from '@shared/format'
import AdminSearchInput from './AdminSearchInput'

interface Props {
  products: MenuItem[]
  categoriesById: Record<string, Category>
  onAdd: () => void
  onEdit: (product: MenuItem) => void
  onDelete: (product: MenuItem) => void
  onToggleAvailable: (product: MenuItem) => void
}

export default function ProductPanel({
  products,
  categoriesById,
  onAdd,
  onEdit,
  onDelete,
  onToggleAvailable,
}: Props) {
  const [query, setQuery] = useState('')

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return products
    return products.filter(
      (p) => p.nome.toLowerCase().includes(q) || (p.descricao ?? '').toLowerCase().includes(q),
    )
  }, [products, query])

  return (
    <section className="admin-panel admin-panel--products">
      <header className="admin-panel__header">
        <h2>Produtos</h2>
        <button className="btn btn-primary admin-add-btn" onClick={onAdd}>
          <Plus size={18} strokeWidth={2.5} />
          Novo produto
        </button>
      </header>

      <AdminSearchInput value={query} onChange={setQuery} placeholder="Buscar produto…" />

      <div className="admin-panel__body admin-product-list">
        {filteredProducts.length === 0 && (
          <p className="admin-panel__empty">
            {query ? 'Nenhum produto encontrado.' : 'Nenhum produto nesta categoria.'}
          </p>
        )}
        {filteredProducts.map((p) => (
          <article key={p.id} className={`admin-product-row ${!p.disponivel ? 'admin-product-row--off' : ''}`}>
            <div className="admin-product-row__thumb">
              {p.foto_url ? <img src={p.foto_url} alt="" /> : <ImageOff size={20} strokeWidth={1.5} aria-hidden />}
            </div>
            <div className="admin-product-row__info">
              <div className="admin-product-row__title">
                <strong>{p.nome}</strong>
                <span className="admin-product-row__category">{categoriesById[p.categoria_id]?.nome ?? '—'}</span>
                {p.campeao_mes && (
                  <span className="admin-product-row__featured admin-product-row__featured--campeao" title="Copo campeão do mês">
                    <Crown size={12} strokeWidth={2.5} />
                    Campeão do mês
                  </span>
                )}
                {p.destaque && (
                  <span className="admin-product-row__featured" title="Aparece na página de Destaques">
                    <Flame size={12} strokeWidth={2.5} />
                    Destaque
                  </span>
                )}
              </div>
              {p.descricao && <p className="admin-product-row__desc">{p.descricao}</p>}
            </div>
            <span className="admin-product-row__price">{formatCHF(p.preco)}</span>
            <label className="admin-toggle">
              <input type="checkbox" checked={p.disponivel} onChange={() => onToggleAvailable(p)} />
              <span className="admin-toggle__track">
                <span className="admin-toggle__thumb" />
              </span>
            </label>
            <div className="admin-product-row__actions">
              <button className="admin-icon-btn" onClick={() => onEdit(p)} aria-label={`Editar ${p.nome}`}>
                <Pencil size={16} strokeWidth={2} />
              </button>
              <button
                className="admin-icon-btn admin-icon-btn--danger"
                onClick={() => onDelete(p)}
                aria-label={`Excluir ${p.nome}`}
              >
                <Trash2 size={16} strokeWidth={2} />
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
