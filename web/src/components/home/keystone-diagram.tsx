import { cn } from '@/lib/utils'

export type KeystoneStage = 0 | 1 | 2

const C = { x: 0, y: 0 }
const R = 58
const V = Array.from({ length: 6 }, (_, i) => {
  const a = ((-90 + i * 60) * Math.PI) / 180
  return { x: +(R * Math.cos(a)).toFixed(2), y: +(R * Math.sin(a)).toFixed(2) }
})

const pts = (...p: { x: number; y: number }[]) => p.map((q) => `${q.x},${q.y}`).join(' ')

const WEDGES = [
  { points: pts(C, V[5], V[0], V[1]), dir: { x: 0, y: -1 }, shade: 'fill-stone', label: 'Seat 0' },
  { points: pts(C, V[1], V[2], V[3]), dir: { x: 0.866, y: 0.5 }, shade: 'fill-muted-foreground/40', label: 'Seat 1' },
  { points: pts(C, V[3], V[4], V[5]), dir: { x: -0.866, y: 0.5 }, shade: 'fill-muted-foreground/20', label: 'Seat 2' },
]

const SPREAD = 78

export function KeystoneDiagram({ stage, className }: { stage: KeystoneStage; className?: string }) {
  const split = stage === 2

  return (
    <svg
      viewBox="-200 -175 400 370"
      role="img"
      aria-label={
        stage === 0
          ? 'A single public key broadcasting to the world'
          : stage === 1
            ? 'A whole key held on one device, which can be lost'
            : 'The key split into three shares on three devices, combining into one signature'
      }
      className={cn('h-auto w-full overflow-visible', className)}
    >
      {/* Stage 0 — exposure rings */}
      <g className={cn('transition-opacity duration-150', stage === 0 ? 'opacity-100' : 'opacity-0')}>
        {[90, 125, 160].map((r) => (
          <circle
            key={r}
            r={r}
            className="animate-glow-pulse fill-none stroke-destructive/50"
            strokeDasharray="3 7"
            style={{ transformOrigin: 'center' }}
          />
        ))}
        <text y={128} textAnchor="middle" className="fill-destructive font-mono text-[11px] tracking-wider">
          PUBLIC KEY · VISIBLE TO ANYONE
        </text>
      </g>

      {/* Stage 1 — one device */}
      <g className={cn('transition-opacity duration-150', stage === 1 ? 'opacity-100' : 'opacity-0')}>
        <rect x={-92} y={-100} width={184} height={200} rx={22} className="fill-none stroke-foreground/30" strokeWidth={1.5} />
        <path d="M 40 -100 L 22 -40 L 48 10 L 28 100" className="fill-none stroke-destructive" strokeWidth={2} strokeDasharray="5 4" />
        <text y={128} textAnchor="middle" className="fill-destructive font-mono text-[11px] tracking-wider">
          ONE DEVICE · ONE FAILURE
        </text>
      </g>

      {/* Stage 2 — three seats and the signature bar */}
      <g className={cn('transition-opacity duration-150', split ? 'opacity-100' : 'opacity-0')}>
        {WEDGES.map((w) => (
          <g key={w.label} transform={`translate(${w.dir.x * SPREAD * 1.62} ${w.dir.y * SPREAD * 1.62})`}>
            <rect x={-46} y={-44} width={92} height={88} rx={16} className="fill-none stroke-foreground/25" strokeWidth={1.2} />
          </g>
        ))}
        <line x1={0} y1={-50} x2={0} y2={150} className="stroke-glow" strokeWidth={1.5} strokeDasharray="2 5" />
        <rect x={-92} y={150} width={184} height={30} rx={15} className="fill-glow/15 stroke-glow" strokeWidth={1.2} />
        <text y={169} textAnchor="middle" className="fill-glow font-mono text-[11px] tracking-wider">
          1 SIGNATURE ON-CHAIN
        </text>
      </g>

      {/* The keystone itself */}
      <g>
        {WEDGES.map((w, i) => (
          <g
            key={w.label}
            className="transition-transform duration-150 ease-out"
            style={{
              transform: split
                ? `translate(${w.dir.x * (SPREAD * 1.62 - 18)}px, ${w.dir.y * (SPREAD * 1.62 - 18)}px) scale(0.62)`
                : 'translate(0px, 0px) scale(1)',
            }}
          >
            <polygon
              points={w.points}
              className={cn(
                'transition-colors duration-150',
                stage === 0 ? 'fill-destructive/20' : w.shade,
                'stroke-foreground/40',
              )}
              strokeWidth={1.2}
              strokeLinejoin="round"
            />
            <polygon points={w.points} className="fill-none stroke-glow" strokeWidth={split ? 2 : 0} strokeLinejoin="round" />
            <text
              x={w.dir.x * 28}
              y={w.dir.y * 28 + 4}
              textAnchor="middle"
              className={cn('fill-foreground font-mono text-[10px] transition-opacity duration-150', split ? 'opacity-100' : 'opacity-0')}
            >
              {i}
            </text>
          </g>
        ))}
      </g>
    </svg>
  )
}
