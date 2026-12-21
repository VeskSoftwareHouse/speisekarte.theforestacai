import { useEffect, useRef, useState } from 'react'
import { Plus, Pencil, Trash2, GripVertical, EyeOff } from 'lucide-react'
import type { Category } from '@shared/types'

interface Props {
  categories: Category[]
  itemCountByCategory: Record<string, number>
  selectedId: string | null
  onSelect: (id: string | null) => void
  onAdd: () => void
  onEdit: (category: Category) => void
  onDelete: (category: Category) => void
  /** Chamado ao soltar (ou ao mover pelo teclado) com os ids na nova ordem. */
  onReorder: (orderedIds: string[]) => void
}

export default function CategoryPanel({
  categories,
  itemCountByCategory,
  selectedId,
  onSelect,
  onAdd,
  onEdit,
  onDelete,
  onReorder,
}: Props) {
  // Enquanto se arrasta, a lista mostra a ordem provisória; ao soltar, ela vai
  // para o banco e o painel volta a mostrar a ordem que veio de lá.
  const [dragId, setDragId] = useState<string | null>(null)
  const [draftOrder, setDraftOrder] = useState<string[] | null>(null)
  const draftRef = useRef<string[] | null>(null)
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({})

  const byId = new Map(categories.map((c) => [c.id, c]))
  const shown = (draftOrder ?? categories.map((c) => c.id))
    .map((id) => byId.get(id))
    .filter((c): c is Category => !!c)

  function startDrag(e: React.PointerEvent, id: string) {
    if (e.button !== undefined && e.button !== 0) return
    e.preventDefault()
    const ids = categories.map((c) => c.id)
    draftRef.current = ids
    setDraftOrder(ids)
    setDragId(id)
  }

  // O arraste acompanha o ponteiro na janela inteira (mouse e toque), para não
  // se perder quando a linha muda de lugar no meio do gesto.
  useEffect(() => {
    if (!dragId) return

    function onMove(e: PointerEvent) {
      const current = draftRef.current
      if (!current) return
      // A linha vai para a primeira posição cujo meio está abaixo do ponteiro.
      const others = current.filter((id) => id !== dragId)
      let target = others.length
      for (let i = 0; i < others.length; i++) {
        const el = rowRefs.current[others[i]]
        if (!el) continue
        const r = el.getBoundingClientRect()
        if (e.clientY < r.top + r.height / 2) {
          target = i
          break
        }
      }
      const next = [...others.slice(0, target), dragId as string, ...others.slice(target)]
      if (next.some((id, i) => id !== current[i])) {
        draftRef.current = next
        setDraftOrder(next)
      }
    }

    function finish() {
      const final = draftRef.current
      const original = categories.map((c) => c.id)
      draftRef.current = null
      setDragId(null)
      // Mantém a ordem provisória até o banco responder (reorder atualiza a lista).
      if (final && final.some((id, i) => id !== original[i])) onReorder(final)
      setDraftOrder(null)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
    }
  }, [dragId, categories, onReorder])

  /** Pelo teclado: com a alça em foco, seta para cima/baixo move a categoria. */
  function moveByKey(e: React.KeyboardEvent, id: string) {
    const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
    if (!step) return
    e.preventDefault()
    const ids = categories.map((c) => c.id)
    const from = ids.indexOf(id)
    const to = from + step
    if (from < 0 || to < 0 || to >= ids.length) return
    ;[ids[from], ids[to]] = [ids[to], ids[from]]
    onReorder(ids)
  }

  return (
    <section className="admin-panel admin-panel--categories">
      <header className="admin-panel__header">
        <h2>Categorias</h2>
        <button className="admin-icon-btn" onClick={onAdd} aria-label="Nova categoria">
          <Plus size={18} strokeWidth={2.5} />
        </button>
      </header>

      <div className="admin-panel__body">
        <button
          className={`admin-category-row ${selectedId === null ? 'admin-category-row--active' : ''}`}
          onClick={() => onSelect(null)}
        >
          <span>Todas</span>
        </button>
        {shown.map((c) => (
          <div
            key={c.id}
            ref={(el) => {
              rowRefs.current[c.id] = el
            }}
            className={`admin-category-row ${selectedId === c.id ? 'admin-category-row--active' : ''} ${
              c.oculta ? 'admin-category-row--oculta' : ''
            } ${
              dragId === c.id ? 'admin-category-row--dragging' : ''
            }`}
          >
            <button
              type="button"
              className="admin-category-row__grip"
              onPointerDown={(e) => startDrag(e, c.id)}
              onKeyDown={(e) => moveByKey(e, c.id)}
              aria-label={`Mover ${c.nome}: arraste, ou use as setas para cima e para baixo`}
              title="Arraste para mudar a ordem"
            >
              <GripVertical size={16} strokeWidth={2} />
            </button>
            <button className="admin-category-row__label" onClick={() => onSelect(c.id)}>
              <span>{c.nome}</span>
              {c.oculta && (
                <span className="admin-category-row__hidden" title="Oculta da lista de categorias">
                  <EyeOff size={14} strokeWidth={2} aria-label="Oculta da lista de categorias" />
                </span>
              )}
              <span className="admin-category-row__count">{itemCountByCategory[c.id] ?? 0}</span>
            </button>
            <div className="admin-category-row__actions">
              <button
                className="admin-icon-btn admin-icon-btn--sm"
                onClick={() => onEdit(c)}
                aria-label={`Editar ${c.nome}`}
              >
                <Pencil size={14} strokeWidth={2} />
              </button>
              <button
                className="admin-icon-btn admin-icon-btn--sm admin-icon-btn--danger"
                onClick={() => onDelete(c)}
                aria-label={`Excluir ${c.nome}`}
              >
                <Trash2 size={14} strokeWidth={2} />
              </button>
            </div>
          </div>
        ))}
        {categories.length === 0 && <p className="admin-panel__empty">Nenhuma categoria ainda.</p>}
      </div>
    </section>
  )
}
