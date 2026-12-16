/** Convite de instalação do painel como app (PWA). */
interface ConviteInstalacao extends Event {
  prompt: () => Promise<void>
}

let convite: ConviteInstalacao | null = null

// O navegador avisa uma vez só, às vezes antes do login: guardamos aqui.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  convite = e as ConviteInstalacao
})

export const jaInstalado = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

/** Abre a instalação do navegador. false = não há convite; cabe explicar o caminho manual. */
export async function instalarApp() {
  if (!convite) return false
  const atual = convite
  convite = null
  await atual.prompt()
  return true
}

export function passosManuais() {
  const ua = navigator.userAgent
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  if (ios) return 'No iPhone ou iPad: toque em Compartilhar e depois em "Adicionar à Tela de Início".'
  if (/Android/.test(ua)) return 'No Android: abra o menu ⋮ do navegador e toque em "Instalar app" ou "Adicionar à tela inicial".'
  return 'No computador: clique no ícone de instalar na barra de endereço ou abra o menu ⋮ do navegador e escolha "Instalar".'
}
