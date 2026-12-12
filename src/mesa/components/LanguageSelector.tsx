import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown } from 'lucide-react'
import { LANGUAGES } from '../i18n/languages'
import { useLanguage } from '../i18n/LanguageContext'

interface Props {
  variant?: 'dark' | 'light'
}

export default function LanguageSelector({ variant = 'dark' }: Props) {
  const { lang, setLang, t } = useLanguage()
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLUListElement | null>(null)
  const active = LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0]

  function toggleOpen() {
    setOpen((v) => !v)
  }

  /**
   * Posiciona o menu medindo o que a tela realmente mostra. No totem a página
   * roda com `zoom` (ver totem.ts) e cada WebView interpreta as medidas de um
   * jeito — o cálculo anterior jogava o menu para fora da tela e o toque no
   * seletor parecia não fazer nada. Aqui medimos o gatilho e o próprio menu
   * com o mesmo método e corrigimos até o menu cair onde queremos.
   */
  useLayoutEffect(() => {
    const menu = menuRef.current
    const trigger = triggerRef.current
    if (!open || !menu || !trigger) return

    const t = trigger.getBoundingClientRect()
    menu.style.top = '0px'
    menu.style.left = '0px'
    const first = menu.getBoundingClientRect()
    const scale = menu.offsetWidth ? first.width / menu.offsetWidth : 1
    const viewportWidth = document.documentElement.getBoundingClientRect().width || window.innerWidth

    // Acima do gatilho quando cabe (no totem ele fica no pé da tela); senão abaixo.
    let x = t.left + t.width / 2 - first.width / 2
    x = Math.min(Math.max(x, 8), Math.max(8, viewportWidth - first.width - 8))
    let y = t.top - 8 - first.height
    if (y < 8) y = t.bottom + 8

    let left = x / scale
    let top = y / scale
    for (let i = 0; i < 3; i++) {
      menu.style.left = left + 'px'
      menu.style.top = top + 'px'
      const m = menu.getBoundingClientRect()
      const dx = x - m.left
      const dy = y - m.top
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) break
      left += dx / scale
      top += dy / scale
    }
    menu.style.visibility = 'visible'
  }, [open])

  useEffect(() => {
    if (!open) return

    function handlePointerDown(e: MouseEvent) {
      const target = e.target as Node
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    function handleScrollOrResize() {
      setOpen(false)
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('scroll', handleScrollOrResize, true)
    window.addEventListener('resize', handleScrollOrResize)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('scroll', handleScrollOrResize, true)
      window.removeEventListener('resize', handleScrollOrResize)
    }
  }, [open])

  return (
    <div className={`language-selector language-selector--${variant}`}>
      <button
        ref={triggerRef}
        type="button"
        className="language-selector__trigger"
        onClick={toggleOpen}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('languageLabel')}
      >
        <img src={active.flag} alt="" className="language-selector__flag" aria-hidden />
        <span>{active.label}</span>
        <ChevronDown
          size={14}
          strokeWidth={2}
          className="language-selector__chevron"
          style={{ transform: open ? 'rotate(180deg)' : undefined }}
          aria-hidden
        />
      </button>

      {open &&
        createPortal(
          <ul
            ref={menuRef}
            className="language-selector__menu"
            role="listbox"
            style={{ top: 0, left: 0, visibility: 'hidden' }}
          >
            {LANGUAGES.map((l) => (
              <li key={l.code} role="option" aria-selected={l.code === lang}>
                <button
                  type="button"
                  className={`language-selector__option ${
                    l.code === lang ? 'language-selector__option--active' : ''
                  }`}
                  onClick={() => {
                    setLang(l.code)
                    setOpen(false)
                  }}
                >
                  <img src={l.flag} alt="" className="language-selector__flag" aria-hidden />
                  {l.label}
                </button>
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </div>
  )
}
