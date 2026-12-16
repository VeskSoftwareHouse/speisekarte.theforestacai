import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import type { MenuItem, Modifier, ModifierOption } from '@shared/types'

/** produto -> grupo -> limite; null = sem limite. */
type Rascunho = Record<string, Record<string, number | null>>

interface Props {
  items: MenuItem[]
  groups: Modifier[]
  options: ModifierOption[]
  linksByItem: Record<string, string[]>
  limitsByItem: Record<string, Record<string, number>>
  onSave: (productId: string, modifierIds: string[], limits: Record<string, number>) => Promise<void>
}

const tamanhoDe = (p: MenuItem) => p.nome.match(/(\d{3})\s*ml/i)?.[1] ?? null

function Contador({
  value,
  vazio,
  label,
  onChange,
}: {
  value: number | null
  vazio: string
  label: string
  onChange: (v: number | null) => void
}) {
  return (
    <div className="limits-step">
      <button
        type="button"
        onClick={() => onChange(value === null || value === 0 ? null : value - 1)}
        disabled={value === null}
        aria-label={`Diminuir ${label}`}
      >
        <Minus size={14} strokeWidth={2.5} />
      </button>
      <input
        type="number"
        min={0}
        inputMode="numeric"
        value={value ?? ''}
        placeholder={vazio}
        aria-label={label}
        onChange={(e) => onChange(e.target.value === '' ? null : Math.max(0, Math.floor(Number(e.target.value))))}
      />
      <button type="button" onClick={() => onChange(value === null ? 1 : value + 1)} aria-label={`Aumentar ${label}`}>
        <Plus size={14} strokeWidth={2.5} />
      </button>
    </div>
  )
}

export default function LimitsPanel({ items, groups, options, linksByItem, limitsByItem, onSave }: Props) {
  const [rascunho, setRascunho] = useState<Rascunho>({})
  const [saving, setSaving] = useState(false)
  const [aviso, setAviso] = useState<{ erro: boolean; texto: string } | null>(null)

  // Só faz sentido limitar grupos de várias escolhas que tenham opções sem custo.
  const limitaveis = groups.filter(
    (g) => g.selecao === 'multipla' && options.some((o) => o.modifier_id === g.id && o.preco_adicional <= 0),
  )
  const temGrupo = (produtoId: string, grupoId: string) => (linksByItem[produtoId] ?? []).includes(grupoId)
  const produtos = items
    .filter((p) => limitaveis.some((g) => temGrupo(p.id, g.id)))
    .sort((a, b) => Number(b.disponivel) - Number(a.disponivel) || a.nome.localeCompare(b.nome))
  const tamanhos = [...new Set(produtos.map(tamanhoDe).filter((t): t is string => t !== null))].sort()

  const salvo = (p: string, g: string) => limitsByItem[p]?.[g] ?? null
  const valor = (p: string, g: string) => {
    const r = rascunho[p]?.[g]
    return r === undefined ? salvo(p, g) : r
  }
  const alterados = produtos.filter((p) => limitaveis.some((g) => valor(p.id, g.id) !== salvo(p.id, g.id)))

  function mudar(produtoIds: string[], grupoId: string, v: number | null) {
    setAviso(null)
    setRascunho((prev) => {
      const next = { ...prev }
      for (const id of produtoIds) next[id] = { ...next[id], [grupoId]: v }
      return next
    })
  }

  async function salvar() {
    setSaving(true)
    setAviso(null)
    try {
      for (const p of alterados) {
        const limites: Record<string, number> = { ...limitsByItem[p.id] }
        for (const g of limitaveis) {
          const v = valor(p.id, g.id)
          if (v === null) delete limites[g.id]
          else limites[g.id] = v
        }
        await onSave(p.id, linksByItem[p.id] ?? [], limites)
      }
      setRascunho({})
      setAviso({ erro: false, texto: 'Limites salvos. O cardápio e o totem já usam os novos valores.' })
    } catch (err) {
      setAviso({ erro: true, texto: err instanceof Error ? err.message : 'Não foi possível salvar.' })
    } finally {
      setSaving(false)
    }
  }

  const colunas = { gridTemplateColumns: `minmax(180px, 1.6fr) repeat(${limitaveis.length}, minmax(130px, 1fr))` }
  const cabecalho = (primeira: string) => (
    <div className="limits-row limits-row--head" style={colunas}>
      <span>{primeira}</span>
      {limitaveis.map((g) => (
        <span key={g.id}>{g.nome}</span>
      ))}
    </div>
  )

  return (
    <div className="limits">
      <p className="limits__intro">
        Quantos ingredientes vêm <strong>inclusos no preço</strong>. Os pagos (premium) não contam. Campo vazio = sem
        limite. Para um ingrediente virar premium, coloque um preço nele na aba Adicionais.
      </p>

      {tamanhos.length > 0 && (
        <section className="admin-panel limits__panel">
          <header className="admin-panel__header">
            <h2>Por tamanho do copo</h2>
          </header>
          <div className="limits__table">
            {cabecalho('Tamanho')}
            {tamanhos.map((t) => {
              const doTamanho = produtos.filter((p) => tamanhoDe(p) === t)
              return (
                <div key={t} className="limits-row" style={colunas}>
                  <span className="limits-row__name">
                    <strong>{t} ml</strong>
                    <small>
                      muda {doTamanho.length} {doTamanho.length === 1 ? 'produto' : 'produtos'}
                    </small>
                  </span>
                  {limitaveis.map((g) => {
                    const com = doTamanho.filter((p) => temGrupo(p.id, g.id))
                    if (com.length === 0) return <span key={g.id} className="limits-row__off">não usa</span>
                    const valores = new Set(com.map((p) => valor(p.id, g.id)))
                    return (
                      <Contador
                        key={g.id}
                        label={`${g.nome} no copo de ${t} ml`}
                        value={valores.size === 1 ? [...valores][0] : null}
                        vazio={valores.size === 1 ? 'livre' : 'vários'}
                        onChange={(v) => mudar(com.map((p) => p.id), g.id, v)}
                      />
                    )
                  })}
                </div>
              )
            })}
          </div>
        </section>
      )}

      <section className="admin-panel limits__panel">
        <header className="admin-panel__header">
          <h2>Por produto</h2>
        </header>
        <div className="limits__table">
          {produtos.length === 0 ? (
            <p className="admin-panel__empty">
              Nenhum produto usa adicionais ainda. Ligue os grupos ao editar o produto.
            </p>
          ) : (
            <>
              {cabecalho('Produto')}
              {produtos.map((p) => (
                <div key={p.id} className={`limits-row ${p.disponivel ? '' : 'limits-row--inativo'}`} style={colunas}>
                  <span className="limits-row__name">
                    <strong>{p.nome}</strong>
                    {!p.disponivel && <small>fora do cardápio</small>}
                  </span>
                  {limitaveis.map((g) =>
                    temGrupo(p.id, g.id) ? (
                      <Contador
                        key={g.id}
                        label={`${g.nome} em ${p.nome}`}
                        value={valor(p.id, g.id)}
                        vazio="livre"
                        onChange={(v) => mudar([p.id], g.id, v)}
                      />
                    ) : (
                      <span key={g.id} className="limits-row__off">não usa</span>
                    ),
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      </section>

      {(alterados.length > 0 || aviso) && (
        <div className="limits__bar">
          <span className={aviso?.erro ? 'limits__bar-error' : ''} role="status">
            {aviso?.texto ??
              `${alterados.length} ${alterados.length === 1 ? 'produto alterado' : 'produtos alterados'}`}
          </span>
          {alterados.length > 0 && (
            <>
              <button type="button" className="btn btn-outline" onClick={() => setRascunho({})} disabled={saving}>
                Descartar
              </button>
              <button type="button" className="btn btn-primary" onClick={salvar} disabled={saving}>
                {saving ? 'Salvando…' : 'Salvar limites'}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
