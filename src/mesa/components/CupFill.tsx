import { useId } from 'react'

/**
 * O copo de montar enchendo: camadas de açaí e creme sobem uma a uma dentro do
 * copo da foto e, por cima, caem os toppings. Tudo em SVG e só transform/opacity
 * (quem anima é a placa de vídeo), no mesmo quadro da foto: o copo e as camadas
 * ficam sempre alinhados, em qualquer tamanho de card.
 *
 * O quadro é o da foto original (1124 x 1399). A geometria do copo foi medida
 * nela: a boca fica em y = 480 e o fundo em y = 1250; as paredes se fecham de
 * leve para baixo. Trocou a foto do copo? Meça de novo e ajuste as constantes.
 */
const W = 1124
const H = 1399
const wallL = (y: number) => 250 + 0.145 * (y - 600)
const wallR = (y: number) => 866 - 0.145 * (y - 600)
/** Altura da boca do copo (centro da elipse) e do fundo (centro da elipse do chão). */
const CUP_TOP = 480
const BOTTOM = 1250
const ASPECT = 0.155 // altura da elipse da superfície em relação à largura

/** Uma faixa de líquido: borda de cima e de baixo são arcos, como o copo visto de cima. */
function band(top: number, base: number | 'fundo') {
  const l1 = wallL(top)
  const r1 = wallR(top)
  const rx1 = (r1 - l1) / 2
  const ry1 = rx1 * ASPECT
  const head = `M${l1},${top} A${rx1},${ry1} 0 0 0 ${r1},${top}`
  if (base === 'fundo') {
    const lb = wallL(BOTTOM)
    const rb = wallR(BOTTOM)
    const rxb = (rb - lb) / 2
    return `${head} L${rb},${BOTTOM} A${rxb},${rxb * ASPECT} 0 0 1 ${lb},${BOTTOM} Z`
  }
  const l2 = wallL(base)
  const r2 = wallR(base)
  const rx2 = (r2 - l2) / 2
  // +3: a faixa entra um pouco sob a de baixo, para não aparecer fresta.
  return `${head} L${r2},${base + 3} A${rx2},${rx2 * ASPECT} 0 0 1 ${l2},${base + 3} Z`
}

const TOPS = { acai1: 1120, creme1: 1000, acai2: 880, creme2: 760, acai3: 640 }

const surfaceRx = (y: number) => (wallR(y) - wallL(y)) / 2
const surfaceCx = (y: number) => (wallR(y) + wallL(y)) / 2

interface Props {
  /** Endereço da foto do copo vazio. */
  src: string
  alt: string
}

export default function CupFill({ src, alt }: Props) {
  const uid = useId().replace(/:/g, '')
  const cupClip = `cf-copo-${uid}`
  const stickerClip = `cf-selo-${uid}`
  const topY = TOPS.acai3
  const cx = surfaceCx(topY)
  const rx = surfaceRx(topY)

  // Contorno do interior do copo: recorta as camadas nas paredes.
  const lt = wallL(CUP_TOP)
  const rt = wallR(CUP_TOP)
  const lb = wallL(BOTTOM)
  const rb = wallR(BOTTOM)
  const cupPath = `M${lt},${CUP_TOP} L${rt},${CUP_TOP} L${rb},${BOTTOM} Q${(lb + rb) / 2},${BOTTOM + (rb - lb) * ASPECT * 1.6} ${lb},${BOTTOM} Z`

  return (
    <svg
      className="cupfill"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={alt}
    >
      <defs>
        <clipPath id={cupClip}>
          <path d={cupPath} />
        </clipPath>
        <clipPath id={stickerClip}>
          <circle cx="557" cy="870" r="192" />
        </clipPath>
        <linearGradient id={`cf-acai-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7a32c4" />
          <stop offset="1" stopColor="#43157f" />
        </linearGradient>
        <linearGradient id={`cf-creme-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbefc4" />
          <stop offset="1" stopColor="#e9d08c" />
        </linearGradient>
        <linearGradient id={`cf-brilho-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0.34" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>

      <image href={src} x="0" y="0" width={W} height={H} />

      <g clipPath={`url(#${cupClip})`}>
        <g className="cf cf-b1">
          <path d={band(TOPS.acai1, 'fundo')} fill={`url(#cf-acai-${uid})`} />
        </g>
        <g className="cf cf-b2">
          <path d={band(TOPS.creme1, TOPS.acai1)} fill={`url(#cf-creme-${uid})`} />
        </g>
        <g className="cf cf-b3">
          <path d={band(TOPS.acai2, TOPS.creme1)} fill={`url(#cf-acai-${uid})`} />
        </g>
        <g className="cf cf-b4">
          <path d={band(TOPS.creme2, TOPS.acai2)} fill={`url(#cf-creme-${uid})`} />
        </g>
        <g className="cf cf-b5">
          <path d={band(TOPS.acai3, TOPS.creme2)} fill={`url(#cf-acai-${uid})`} />
          <ellipse cx={cx} cy={topY} rx={rx} ry={rx * ASPECT} fill="#8a3fd6" />
        </g>
        {/* brilho do vidro na parede da esquerda */}
        <path d={`M${lt + 6},${CUP_TOP + 15} L${lt + 60},${CUP_TOP + 15} L${lb + 70},${BOTTOM} L${lb + 14},${BOTTOM} Z`} fill={`url(#cf-brilho-${uid})`} />
      </g>

      {/* o selo do copo fica por fora do vidro: volta para cima das camadas */}
      <image href={src} x="0" y="0" width={W} height={H} clipPath={`url(#${stickerClip})`} />

      {/* toppings caindo sobre a superfície de cima; ampliados em torno do centro dela */}
      <g transform={`translate(${cx} ${topY}) scale(1.4) translate(${-cx} ${-topY})`}>
        <g className="cf cf-t1">
          <ellipse cx={cx - 105} cy={topY - 14} rx="62" ry="32" fill="#f7e29a" stroke="#d9b552" strokeWidth="5" />
          <ellipse cx={cx - 105} cy={topY - 14} rx="32" ry="15" fill="#fbf0bd" />
          <ellipse cx={cx + 40} cy={topY - 36} rx="62" ry="32" fill="#f7e29a" stroke="#d9b552" strokeWidth="5" />
          <ellipse cx={cx + 40} cy={topY - 36} rx="32" ry="15" fill="#fbf0bd" />
        </g>
        <g className="cf cf-t2">
          <g transform={`translate(${cx - 25} ${topY - 66})`}>
            <path d="M0,-34 C42,-38 56,-4 0,46 C-56,-4 -42,-38 0,-34Z" fill="#e0264a" />
            <path d="M-14,-6 C-6,-16 8,-14 12,-4" fill="none" stroke="#ff8aa0" strokeWidth="5" strokeLinecap="round" />
            <ellipse cx="0" cy="-34" rx="22" ry="8" fill="#3f9a3d" />
          </g>
          <g transform={`translate(${cx + 100} ${topY - 48}) rotate(14)`}>
            <path d="M0,-30 C38,-34 50,-4 0,40 C-50,-4 -38,-30 0,-30Z" fill="#e0264a" />
            <path d="M-12,-4 C-5,-14 7,-12 10,-3" fill="none" stroke="#ff8aa0" strokeWidth="5" strokeLinecap="round" />
            <ellipse cx="0" cy="-30" rx="19" ry="7" fill="#3f9a3d" />
          </g>
        </g>
        <g className="cf cf-t3">
          {[-150, -105, -45, 15, 75, 125, 155].map((dx, i) => (
            <ellipse
              key={dx}
              cx={cx + dx}
              cy={topY - 4 - (i % 3) * 12}
              rx="24"
              ry="8"
              fill="#fff"
              transform={`rotate(${(i % 2 ? 14 : -12) * (1 + (i % 3) * 0.4)} ${cx + dx} ${topY - 4})`}
            />
          ))}
        </g>
        <g className="cf cf-t4">
          {[-125, -60, 45, 115, 150].map((dx, i) => (
            <rect
              key={dx}
              x={cx + dx - 16}
              y={topY - 30 - (i % 2) * 16}
              width="32"
              height="21"
              rx="9"
              fill={i % 2 ? '#b9803a' : '#d19a52'}
              transform={`rotate(${i * 23 - 30} ${cx + dx} ${topY - 20})`}
            />
          ))}
        </g>
      </g>
    </svg>
  )
}
