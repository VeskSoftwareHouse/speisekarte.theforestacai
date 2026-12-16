import { useEffect } from 'react'

const VARS = [
  '--color-primary',
  '--color-primary-light',
  '--color-primary-dark',
  '--rgb-primary',
  '--rgb-primary-light',
  '--tint',
  '--tint-2',
  '--tint-line',
]

/** Mistura a cor (#rrggbb) com branco (255) ou preto (0); `peso` é quanto entra da mistura. */
function misturar(cor: string, com: 0 | 255, peso: number): number[] {
  return [1, 3, 5].map((i) => Math.round(parseInt(cor.slice(i, i + 2), 16) * (1 - peso) + com * peso))
}

/** Pinta os detalhes do painel com a cor do usuário logado. Sem cor, fica o roxo da marca. */
export function useUserTheme(cor: string | undefined) {
  useEffect(() => {
    if (!cor || !/^#[0-9a-f]{6}$/i.test(cor)) return
    const root = document.documentElement
    const rgb = (c: number[]) => `rgb(${c.join(' ')})`
    const base = misturar(cor, 0, 0)
    const claro = misturar(cor, 255, 0.18)
    const valores = [
      cor,
      rgb(claro),
      rgb(misturar(cor, 0, 0.3)),
      base.join(' '),
      claro.join(' '),
      rgb(misturar(cor, 255, 0.91)),
      rgb(misturar(cor, 255, 0.85)),
      rgb(misturar(cor, 255, 0.6)),
    ]
    VARS.forEach((nome, i) => root.style.setProperty(nome, valores[i]))
    root.classList.add('user-tinted')
    return () => {
      VARS.forEach((nome) => root.style.removeProperty(nome))
      root.classList.remove('user-tinted')
    }
  }, [cor])
}
