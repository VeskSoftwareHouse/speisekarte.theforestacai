import { useState, type CSSProperties } from 'react'
import { ArrowRight, ChartColumn, ClipboardList, Eye, EyeOff, Leaf, Loader2, Lock, Mail, UtensilsCrossed } from 'lucide-react'
import AnimatedLogo from '../../mesa/components/AnimatedLogo'

interface Props {
  onSignIn: (email: string, password: string) => Promise<void>
}

const DESTAQUES = [
  { icon: ClipboardList, texto: 'Pedidos em tempo real' },
  { icon: UtensilsCrossed, texto: 'Cardápio sempre atualizado' },
  { icon: ChartColumn, texto: 'Relatórios da loja' },
]

/** Bagos de açaí e folhas que boiam no fundo (posição em %, tamanho em px, tempos em s). */
const ENFEITES = [
  { tipo: 'bago', x: 8, y: 62, tam: 26, dur: 17, atraso: 0 },
  { tipo: 'folha', x: 18, y: 20, tam: 22, dur: 21, atraso: -6 },
  { tipo: 'bago', x: 27, y: 86, tam: 14, dur: 13, atraso: -3 },
  { tipo: 'folha', x: 71, y: 88, tam: 30, dur: 24, atraso: -11 },
  { tipo: 'bago', x: 79, y: 14, tam: 20, dur: 19, atraso: -8 },
  { tipo: 'bago', x: 86, y: 58, tam: 11, dur: 15, atraso: -2 },
  { tipo: 'folha', x: 12, y: 44, tam: 16, dur: 18, atraso: -14 },
  { tipo: 'bago', x: 63, y: 6, tam: 12, dur: 16, atraso: -9 },
  { tipo: 'bago', x: 40, y: 94, tam: 18, dur: 22, atraso: -16 },
] as const

/** Bordas onduladas sobrepostas, da mais transparente à sólida; o desenho se repete a cada 400. */
const ONDAS = [
  'M140 0 L70 0 C 8 70, 8 130, 70 200 C 132 270, 132 330, 70 400 C 8 470, 8 530, 70 600 C 132 670, 132 730, 70 800 C 8 870, 8 930, 70 1000 C 132 1070, 132 1130, 70 1200 C 8 1270, 8 1330, 70 1400 C 132 1470, 132 1530, 70 1600 L140 1600 Z',
  'M140 0 L70 0 C 26 70, 26 130, 70 200 C 114 270, 114 330, 70 400 C 26 470, 26 530, 70 600 C 114 670, 114 730, 70 800 C 26 870, 26 930, 70 1000 C 114 1070, 114 1130, 70 1200 C 26 1270, 26 1330, 70 1400 C 114 1470, 114 1530, 70 1600 L140 1600 Z',
  'M140 0 L70 0 C 42 70, 42 130, 70 200 C 98 270, 98 330, 70 400 C 42 470, 42 530, 70 600 C 98 670, 98 730, 70 800 C 42 870, 42 930, 70 1000 C 98 1070, 98 1130, 70 1200 C 42 1270, 42 1330, 70 1400 C 98 1470, 98 1530, 70 1600 L140 1600 Z',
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
        <span className="signin__decor" aria-hidden>
          {ENFEITES.map((e, i) => (
            <span
              key={i}
              className={`signin__float signin__float--${e.tipo}`}
              style={
                {
                  left: `${e.x}%`,
                  top: `${e.y}%`,
                  '--tam': `${e.tam}px`,
                  animationDuration: `${e.dur}s`,
                  animationDelay: `${e.atraso}s`,
                } as CSSProperties
              }
            >
              {e.tipo === 'folha' && <Leaf size={e.tam} strokeWidth={1.5} />}
            </span>
          ))}
        </span>

        <div className="signin__logo">
          <span className="signin__ring" aria-hidden />
          <span className="signin__ring signin__ring--2" aria-hidden />
          <AnimatedLogo />
        </div>
        <p className="signin__tagline">Tudo da sua loja em um só lugar.</p>
        <ul className="signin__features">
          {DESTAQUES.map(({ icon: Icone, texto }, i) => (
            <li key={texto} style={{ animationDelay: `${0.35 + i * 0.15}s` }}>
              <span>
                <Icone size={18} strokeWidth={2} aria-hidden />
              </span>
              {texto}
            </li>
          ))}
        </ul>

        <span className="signin__waves" aria-hidden>
          {ONDAS.map((d) => (
            <svg key={d} viewBox="0 0 140 1600" preserveAspectRatio="none">
              <path d={d} />
            </svg>
          ))}
        </span>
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
