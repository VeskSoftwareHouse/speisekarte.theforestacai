import { useState } from 'react'
import { ArrowRight, ChartColumn, ClipboardList, Eye, EyeOff, Loader2, Lock, Mail, UtensilsCrossed } from 'lucide-react'
import AnimatedLogo from '../../mesa/components/AnimatedLogo'

interface Props {
  onSignIn: (email: string, password: string) => Promise<void>
}

const DESTAQUES = [
  { icon: ClipboardList, texto: 'Pedidos em tempo real' },
  { icon: UtensilsCrossed, texto: 'Cardápio sempre atualizado' },
  { icon: ChartColumn, texto: 'Relatórios da loja' },
]

export default function LoginScreen({ onSignIn }: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mostrarSenha, setMostrarSenha] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await onSignIn(email.trim(), password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="signin">
      <section className="signin__brand">
        <span className="signin__glow" aria-hidden />
        <div className="signin__logo">
          <AnimatedLogo />
        </div>
        <p className="signin__tagline">Tudo da sua loja em um só lugar.</p>
        <ul className="signin__features">
          {DESTAQUES.map(({ icon: Icone, texto }) => (
            <li key={texto}>
              <span>
                <Icone size={18} strokeWidth={2} aria-hidden />
              </span>
              {texto}
            </li>
          ))}
        </ul>
      </section>

      <section className="signin__side">
        <form className="signin__card" onSubmit={handleSubmit}>
          <p className="signin__eyebrow">Painel da Equipe</p>
          <h1>Bem-vindo de volta</h1>
          <p className="signin__hint">Entre com seu usuário para continuar.</p>

          <label className="signin__field">
            <span>Email</span>
            <div>
              <Mail size={18} strokeWidth={2} aria-hidden />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@forestacai.ch"
                autoComplete="username"
                required
              />
            </div>
          </label>

          <label className="signin__field">
            <span>Senha</span>
            <div>
              <Lock size={18} strokeWidth={2} aria-hidden />
              <input
                type={mostrarSenha ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Sua senha"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                onClick={() => setMostrarSenha((v) => !v)}
                aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
                aria-pressed={mostrarSenha}
              >
                {mostrarSenha ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
              </button>
            </div>
          </label>

          {error && (
            <p className="signin__error" role="alert">
              {error}
            </p>
          )}

          <button className="signin__submit" type="submit" disabled={loading}>
            {loading ? (
              <>
                <Loader2 size={18} className="admin-spin" aria-hidden /> Entrando…
              </>
            ) : (
              <>
                Entrar <ArrowRight size={18} strokeWidth={2.5} aria-hidden />
              </>
            )}
          </button>
        </form>
      </section>
    </main>
  )
}
