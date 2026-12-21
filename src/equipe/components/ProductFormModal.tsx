import { useRef, useState } from 'react'
import { X, ImagePlus, Loader2, Trash2 } from 'lucide-react'
import type { Category, Insumo, MenuItem, MenuItemInsumo, Modifier, ModifierOption } from '@shared/types'
import CurrencyInput from '@shared/components/CurrencyInput'
import { aceitaGramasNaComposicao, deGramas, paraGramas } from '@shared/insumoConversao'
import { UNIDADE_LABEL } from '@shared/unidadeLabel'
import { translationsFor } from '../autoTranslate'
import type { ProductInput } from '../hooks/useMenuAdmin'

interface CompositionRow {
  insumo_id: string
  quantidade: number
}

interface Props {
  product: MenuItem | null
  categories: Category[]
  defaultCategoryId: string | null
  modifierGroups: Modifier[]
  linkedModifierIds: string[]
  linkedLimits: Record<string, number>
  allOptions: ModifierOption[]
  ingredienteIds: string[]
  insumos: Insumo[]
  composition: MenuItemInsumo[]
  accessToken: string
  onClose: () => void
  onSave: (
    input: ProductInput,
    modifierIds: string[],
    composition: CompositionRow[],
    ingredienteIds: string[],
    limits: Record<string, number>,
  ) => Promise<void>
  onUploadImage: (file: File) => Promise<string>
}

export default function ProductFormModal({
  product,
  categories,
  defaultCategoryId,
  modifierGroups,
  linkedModifierIds,
  linkedLimits,
  allOptions,
  ingredienteIds: initialIngredienteIds,
  insumos,
  composition,
  accessToken,
  onClose,
  onSave,
  onUploadImage,
}: Props) {
  const [nome, setNome] = useState(product?.nome ?? '')
  const [categoriaId, setCategoriaId] = useState(product?.categoria_id ?? defaultCategoryId ?? categories[0]?.id ?? '')
  const [descricao, setDescricao] = useState(product?.descricao ?? '')
  const [preco, setPreco] = useState(product?.preco ?? 0)
  const [disponivel, setDisponivel] = useState(product?.disponivel ?? true)
  const [destaque, setDestaque] = useState(product?.destaque ?? false)
  const [campeao, setCampeao] = useState(product?.campeao_mes ?? false)
  const [campeaoTitulo, setCampeaoTitulo] = useState(product?.campeao_titulo ?? '')
  const [descricaoNaComanda, setDescricaoNaComanda] = useState(product?.descricao_na_comanda ?? false)
  const [copoPronto, setCopoPronto] = useState(product?.copo_pronto ?? false)
  const [ordem, setOrdem] = useState(product?.ordem ?? 0)
  const [fotoUrl, setFotoUrl] = useState(product?.foto_url ?? '')
  const [selectedModifierIds, setSelectedModifierIds] = useState<string[]>(linkedModifierIds)
  const [ingredienteIds, setIngredienteIds] = useState<string[]>(initialIngredienteIds)
  const [compositionRows, setCompositionRows] = useState<CompositionRow[]>(
    composition.map((c) => ({ insumo_id: c.insumo_id, quantidade: c.quantidade })),
  )
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  function addCompositionRow() {
    const used = new Set(compositionRows.map((r) => r.insumo_id))
    const next = insumos.find((i) => !used.has(i.id))
    if (!next) return
    setCompositionRows((prev) => [...prev, { insumo_id: next.id, quantidade: 0 }])
  }

  function updateCompositionRow(idx: number, patch: Partial<CompositionRow>) {
    setCompositionRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)))
  }

  function removeCompositionRow(idx: number) {
    setCompositionRows((prev) => prev.filter((_, i) => i !== idx))
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      const url = await onUploadImage(file)
      setFotoUrl(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar a imagem.')
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!nome.trim() || !categoriaId) return
    if (compositionRows.some((r) => !r.insumo_id || !(r.quantidade > 0))) {
      setError('Toda linha da composição precisa de um insumo e uma quantidade maior que zero.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const { nome_i18n, descricao_i18n } = await translationsFor(
        { nome, descricao },
        product,
        accessToken,
      )
      // A frase do selo também é traduzida sozinha; só chama a API se ela mudou.
      const tituloMudou = campeaoTitulo.trim() !== (product?.campeao_titulo ?? '').trim()
      let tituloI18n: Record<string, string> = {}
      if (tituloMudou && campeaoTitulo.trim()) {
        const tr = await translationsFor({ nome: campeaoTitulo }, null, accessToken)
        tituloI18n = tr.nome_i18n
      }
      await onSave(
        {
          nome: nome.trim(),
          nome_i18n,
          categoria_id: categoriaId,
          descricao: descricao.trim(),
          descricao_i18n,
          preco,
          foto_url: fotoUrl.trim() || null,
          disponivel,
          destaque,
          ...(campeao !== (product?.campeao_mes ?? false) ? { campeao_mes: campeao } : {}),
          ...(tituloMudou ? { campeao_titulo: campeaoTitulo.trim(), campeao_titulo_i18n: tituloI18n } : {}),
          descricao_na_comanda: descricaoNaComanda,
          copo_pronto: copoPronto,
          ordem,
        },
        selectedModifierIds,
        compositionRows,
        copoPronto ? ingredienteIds : [],
        // os limites são editados na aba Limites; aqui só são preservados
        linkedLimits,
      )
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar.')
      setSaving(false)
    }
  }

  return (
    <div className="admin-modal-overlay" onClick={onClose}>
      <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
        <header className="admin-modal__header">
          <h2>{product ? 'Editar produto' : 'Novo produto'}</h2>
          <button className="admin-modal__close" onClick={onClose} aria-label="Fechar">
            <X size={20} strokeWidth={2} />
          </button>
        </header>

        <form className="admin-form admin-form--scroll" onSubmit={handleSubmit}>
          <div className="admin-form__photo">
            <div className="admin-form__photo-preview">
              {fotoUrl ? (
                <img src={fotoUrl} alt="" />
              ) : (
                <ImagePlus size={28} strokeWidth={1.5} aria-hidden />
              )}
              {fotoUrl && (
                <button
                  type="button"
                  className="admin-form__photo-remove"
                  onClick={() => setFotoUrl('')}
                  aria-label="Excluir imagem"
                >
                  <Trash2 size={14} strokeWidth={2} />
                </button>
              )}
            </div>
            <div className="admin-form__photo-actions">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
              >
                {uploading ? (
                  <>
                    <Loader2 size={16} className="admin-spin" aria-hidden /> Enviando…
                  </>
                ) : (
                  'Enviar imagem'
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="visually-hidden"
              />
            </div>
          </div>

          <label className="admin-form__field">
            <span>Nome (alemão)</span>
            <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Açaí 300 ml" required />
          </label>

          <label className="admin-form__field">
            <span>Categoria</span>
            <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} required>
              {categories.length === 0 && <option value="">Nenhuma categoria cadastrada</option>}
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>

          <label className="admin-form__field">
            <span>Descrição (alemão)</span>
            <textarea
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              rows={2}
              placeholder="Descrição que aparece no cardápio"
            />
          </label>

          <label className="admin-form__checkbox">
            <input
              type="checkbox"
              checked={descricaoNaComanda}
              onChange={(e) => setDescricaoNaComanda(e.target.checked)}
            />
            <span>Enviar descrição na comanda do pedido</span>
          </label>

          <p className="admin-form__hint">
            As traduções para francês, italiano, inglês, português e espanhol são geradas
            automaticamente ao salvar.
          </p>

          <div className="admin-form__row">
            <label className="admin-form__field">
              <span>Preço (CHF)</span>
              <CurrencyInput value={preco} onChange={setPreco} required />
            </label>
            <label className="admin-form__field admin-form__field--sm">
              <span>Ordem</span>
              <input type="number" min={0} value={ordem} onChange={(e) => setOrdem(Number(e.target.value))} />
            </label>
          </div>

          <label className="admin-form__checkbox">
            <input type="checkbox" checked={disponivel} onChange={(e) => setDisponivel(e.target.checked)} />
            <span>Disponível no cardápio</span>
          </label>

          <label className="admin-form__checkbox">
            <input type="checkbox" checked={destaque} onChange={(e) => setDestaque(e.target.checked)} />
            <span>Destaque (aparece na página de Destaques)</span>
          </label>

          <label className="admin-form__checkbox">
            <input type="checkbox" checked={campeao} onChange={(e) => setCampeao(e.target.checked)} />
            <span>Copo campeão do mês (card dourado no topo do cardápio; só um por vez — este substitui o atual)</span>
          </label>

          {campeao && (
            <label className="admin-form__field">
              <span>Frase do selo do campeão (alemão)</span>
              <input
                value={campeaoTitulo}
                onChange={(e) => setCampeaoTitulo(e.target.value)}
                maxLength={24}
                placeholder="Becher des Monats"
              />
              <small className="admin-form__hint">
                Aparece na etiqueta e no selo giratório do card dourado. Deixe vazio para usar a frase padrão.
                Use poucas palavras (até 24 letras); as traduções são geradas ao salvar.
              </small>
            </label>
          )}

          <label className="admin-form__checkbox">
            <input type="checkbox" checked={copoPronto} onChange={(e) => setCopoPronto(e.target.checked)} />
            <span>Copo pronto (mostra ao cliente um botão "Ver ingredientes" no cardápio)</span>
          </label>

          {copoPronto && (
            <div className="admin-form__field">
              <span>Ingredientes deste copo pronto</span>
              {allOptions.length === 0 && (
                <p className="admin-form__hint">
                  Nenhum adicional cadastrado ainda — cadastre em Adicionais para poder marcar aqui.
                </p>
              )}
              <div className="admin-modifier-checklist">
                {allOptions.map((o) => {
                  const checked = ingredienteIds.includes(o.id)
                  const grupo = modifierGroups.find((g) => g.id === o.modifier_id)
                  return (
                    <label key={o.id} className="admin-modifier-checklist__item">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setIngredienteIds((prev) =>
                            checked ? prev.filter((id) => id !== o.id) : [...prev, o.id],
                          )
                        }
                      />
                      <span>
                        {o.nome}
                        {grupo ? ` (${grupo.nome})` : ''}
                      </span>
                    </label>
                  )
                })}
              </div>
            </div>
          )}

          <div className="admin-form__field">
            <span>Adicionais deste produto</span>
            <p className="admin-form__hint">
              Quantos ingredientes vêm inclusos no preço se define em Cardápio → Limites.
            </p>
            {modifierGroups.length === 0 && (
              <p className="admin-form__hint">Nenhuma categoria de adicionais cadastrada ainda.</p>
            )}
            <div className="admin-modifier-checklist">
              {modifierGroups.map((g) => {
                const checked = selectedModifierIds.includes(g.id)
                return (
                  <label key={g.id} className="admin-modifier-checklist__item">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedModifierIds((prev) =>
                          checked ? prev.filter((id) => id !== g.id) : [...prev, g.id],
                        )
                      }
                    />
                    <span>{g.nome}</span>
                  </label>
                )
              })}
            </div>
          </div>

          <div className="admin-form__field">
            <span>Composição (receita fixa, consumida em toda venda)</span>
            {insumos.length === 0 && (
              <p className="admin-form__hint">
                Nenhum insumo cadastrado ainda — cadastre em Estoque → Insumos para poder ligar uma receita aqui.
              </p>
            )}
            {insumos.length > 0 && (
              <div className="admin-composition-list">
                {compositionRows.map((row, idx) => {
                  const insumo = insumos.find((i) => i.id === row.insumo_id)
                  // Se o insumo tem densidade cadastrada (ver InsumoFormModal), digita e
                  // mostra a quantidade em gramas — o que é salvo continua sendo sempre
                  // convertido de volta pra unidade de controle do insumo (ex: litros),
                  // que é a mesma que a baixa de estoque usa.
                  const emGramas = aceitaGramasNaComposicao(insumo)
                  const quantidadeExibida = emGramas ? Math.round(paraGramas(row.quantidade, insumo) * 10) / 10 : row.quantidade
                  return (
                    <div key={idx} className="admin-composition-list__row">
                      <select
                        value={row.insumo_id}
                        onChange={(e) => updateCompositionRow(idx, { insumo_id: e.target.value })}
                      >
                        {insumos.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.nome}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={0}
                        step={emGramas ? '1' : '0.001'}
                        value={quantidadeExibida || ''}
                        onChange={(e) => {
                          const digitado = Number(e.target.value)
                          updateCompositionRow(idx, { quantidade: emGramas ? deGramas(digitado, insumo) : digitado })
                        }}
                        placeholder="0"
                      />
                      <span>{emGramas ? 'gramas' : (insumo ? UNIDADE_LABEL[insumo.unidade] : '')}</span>
                      <button
                        type="button"
                        className="admin-composition-list__remove"
                        onClick={() => removeCompositionRow(idx)}
                        aria-label="Remover insumo da composição"
                      >
                        <Trash2 size={16} strokeWidth={2} />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
            {insumos.length > compositionRows.length && (
              <button type="button" className="btn btn-outline" onClick={addCompositionRow}>
                + Adicionar insumo
              </button>
            )}
          </div>

          {error && <p className="admin-form__error">{error}</p>}

          <button className="btn btn-primary btn-block" type="submit" disabled={saving || uploading}>
            {saving ? 'Salvando…' : 'Salvar produto'}
          </button>
        </form>
      </div>
    </div>
  )
}
