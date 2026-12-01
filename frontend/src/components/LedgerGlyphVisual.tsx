import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { useReducedMotion } from 'motion/react'
import { useId, useRef } from 'react'

import { cn } from '@/utils/cn'

gsap.registerPlugin(useGSAP)

export interface CalloutPin {
  id: string
  label: string
  /** Normalized point [0..1] across container width where node anchors */
  dotX: number
  /** Normalized point [0..1] across container height where node anchors */
  dotY: number
  /** Normalized center X for callout pill */
  labelX: number
  /** Normalized center Y for callout pill */
  labelY: number
}

const DEFAULT_CALLOUTS: CalloutPin[] = [
  { id: 'paid', label: 'Logged ₹4,200', dotX: 0.24, dotY: 0.49, labelX: 0.16, labelY: 0.19 },
  { id: 'upi', label: 'UPI verified', dotX: 0.49, dotY: 0.19, labelX: 0.5, labelY: 0.07 },
  { id: 'bank', label: 'HDFC •• 4821', dotX: 0.41, dotY: 0.41, labelX: 0.25, labelY: 0.85 },
  { id: 'offline', label: 'Saved offline', dotX: 0.65, dotY: 0.45, labelX: 0.72, labelY: 0.85 },
  { id: 'remind', label: 'Budget 68%', dotX: 0.78, dotY: 0.54, labelX: 0.84, labelY: 0.24 },
]

interface SpectrumCurve {
  id: string
  d: string
  mirrorD: string
  stroke: string
  strokeWidth: number
  glowOpacity: number
  lengthHint: number
}

const BASELINE_Y = 178

// Smooth symmetric cashflow bell/flow curves inspired by calm financial spectrums
// Coordinates are authored cleanly in a 600x260 viewBox for crisp Retina rendering.
const SPECTRUM_CURVES: SpectrumCurve[] = [
  {
    id: 'amber',
    d: 'M 36 178 C 156 178, 210 38, 300 38 C 390 38, 444 178, 564 178',
    mirrorD: 'M 36 178 C 156 178, 210 232, 300 232 C 390 232, 444 178, 564 178',
    stroke: '#f59e0b',
    strokeWidth: 2.2,
    glowOpacity: 0.26,
    lengthHint: 620,
  },
  {
    id: 'emerald',
    d: 'M 36 178 C 164 178, 214 68, 300 68 C 386 68, 436 178, 564 178',
    mirrorD: 'M 36 178 C 164 178, 214 220, 300 220 C 386 220, 436 178, 564 178',
    stroke: '#36b889',
    strokeWidth: 2.2,
    glowOpacity: 0.24,
    lengthHint: 590,
  },
  {
    id: 'cyan',
    d: 'M 36 178 C 172 178, 218 98, 300 98 C 382 98, 428 178, 564 178',
    mirrorD: 'M 36 178 C 172 178, 218 208, 300 208 C 382 208, 428 178, 564 178',
    stroke: '#38bdf8',
    strokeWidth: 2,
    glowOpacity: 0.2,
    lengthHint: 565,
  },
  {
    id: 'rose',
    d: 'M 36 178 C 178 178, 224 128, 300 128 C 376 128, 422 178, 564 178',
    mirrorD: 'M 36 178 C 178 178, 224 198, 300 198 C 376 198, 422 178, 564 178',
    stroke: '#fb7185',
    strokeWidth: 1.8,
    glowOpacity: 0.16,
    lengthHint: 545,
  },
  {
    id: 'violet',
    d: 'M 36 178 C 184 178, 232 152, 300 152 C 368 152, 416 178, 564 178',
    mirrorD: 'M 36 178 C 184 178, 232 189, 300 189 C 368 189, 416 178, 564 178',
    stroke: '#a78bfa',
    strokeWidth: 1.65,
    glowOpacity: 0.14,
    lengthHint: 535,
  },
]

const TICKS = [
  { x: 64, label: 'M-5' },
  { x: 158, label: 'M-4' },
  { x: 252, label: 'M-3' },
  { x: 348, label: 'M-2' },
  { x: 442, label: 'M-1' },
  { x: 536, label: 'Now' },
]

export function LedgerGlyphVisual({
  callouts = DEFAULT_CALLOUTS,
  className,
}: {
  callouts?: CalloutPin[]
  className?: string
} = {}) {
  const scopeRef = useRef<HTMLDivElement | null>(null)
  const prefersReduced = useReducedMotion()
  const maskId = useId().replace(/:/g, '')

  useGSAP(
    () => {
      if (prefersReduced) {
        gsap.set('[data-spectrum-curve]', { strokeDashoffset: 0, opacity: 1 })
        gsap.set('[data-spectrum-mirror]', { strokeDashoffset: 0, opacity: 0.42 })
        gsap.set('[data-spectrum-pin]', { opacity: 1, scale: 1 })
        return
      }

      const tl = gsap.timeline({ defaults: { ease: 'power2.out' } })

      tl.fromTo(
        '[data-spectrum-curve]',
        {
          strokeDashoffset: (_idx: number, el: SVGPathElement) =>
            Number(el.dataset.length || 600),
          opacity: 0.25,
        },
        {
          strokeDashoffset: 0,
          opacity: 1,
          duration: 0.65,
          stagger: 0.06,
        },
      )
        .fromTo(
          '[data-spectrum-mirror]',
          {
            strokeDashoffset: (_idx: number, el: SVGPathElement) =>
              Number(el.dataset.length || 600),
            opacity: 0,
          },
          {
            strokeDashoffset: 0,
            opacity: 0.42,
            duration: 0.55,
            stagger: 0.04,
          },
          '-=0.45',
        )
        .fromTo(
          '[data-spectrum-pin]',
          { opacity: 0, scale: 0.92 },
          {
            opacity: 1,
            scale: 1,
            duration: 0.26,
            stagger: 0.04,
            clearProps: 'transform',
          },
          '-=0.35',
        )
    },
    { scope: scopeRef, dependencies: [prefersReduced] },
  )

  return (
    <div
      ref={scopeRef}
      className={cn(
        'relative w-full select-none overflow-hidden rounded-card border border-border bg-surface/60',
        className ?? 'h-[260px] sm:h-[310px] lg:h-[340px]',
      )}
      aria-hidden="true"
    >
      {/* Clean hairline SVG vector spectrum stage */}
      <svg
        className="block h-full w-full"
        viewBox="0 0 600 260"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={`edge-fade-${maskId}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="black" />
            <stop offset="10%" stopColor="white" />
            <stop offset="90%" stopColor="white" />
            <stop offset="100%" stopColor="black" />
          </linearGradient>
          <mask id={`mask-${maskId}`}>
            <rect width="600" height="260" fill={`url(#edge-fade-${maskId})`} />
          </mask>
          <linearGradient id={`emerald-fill-${maskId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#36b889" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#36b889" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Horizontal dashed reference guide lines */}
        {[66, 122, BASELINE_Y, 224].map((y) => (
          <line
            key={y}
            x1="28"
            y1={y}
            x2="572"
            y2={y}
            stroke="var(--border)"
            strokeWidth={y === BASELINE_Y ? 1 : 0.75}
            strokeDasharray={y === BASELINE_Y ? undefined : '3 5'}
            strokeOpacity={y === BASELINE_Y ? 0.9 : 0.6}
          />
        ))}

        {/* Vertical cadence markers */}
        {TICKS.map((tick) => (
          <g key={tick.label}>
            <line
              x1={tick.x}
              y1="32"
              x2={tick.x}
              y2="232"
              stroke="var(--border)"
              strokeWidth="0.7"
              strokeDasharray="2 6"
              strokeOpacity="0.45"
            />
            <text
              x={tick.x}
              y={BASELINE_Y + 14}
              textAnchor="middle"
              fill="var(--muted-2)"
              fontSize="9.5"
              fontFamily="var(--font-mono)"
              opacity="0.72"
            >
              {tick.label}
            </text>
          </g>
        ))}

        <g mask={`url(#mask-${maskId})`}>
          {/* Soft emerald area fill under primary cashflow curve */}
          <path
            d="M 36 178 C 164 178, 214 68, 300 68 C 386 68, 436 178, 564 178 L 564 178 L 36 178 Z"
            fill={`url(#emerald-fill-${maskId})`}
          />

          {/* Mirrored balance reflection arches beneath baseline */}
          {SPECTRUM_CURVES.map((curve) => (
            <path
              key={`${curve.id}-mirror`}
              data-spectrum-mirror
              data-length={curve.lengthHint}
              d={curve.mirrorD}
              fill="none"
              stroke="var(--muted-2)"
              strokeWidth="1.1"
              strokeDasharray={curve.lengthHint}
              strokeDashoffset={0}
              opacity="0.4"
            />
          ))}

          {/* Multi-color crisp cashflow horizon curves */}
          {SPECTRUM_CURVES.map((curve) => (
            <g key={curve.id}>
              <path
                data-spectrum-curve
                data-length={curve.lengthHint}
                d={curve.d}
                fill="none"
                stroke={curve.stroke}
                strokeWidth={curve.strokeWidth + 3.5}
                strokeOpacity={curve.glowOpacity}
                strokeLinecap="round"
                strokeDasharray={curve.lengthHint}
                strokeDashoffset={0}
              />
              <path
                data-spectrum-curve
                data-length={curve.lengthHint}
                d={curve.d}
                fill="none"
                stroke={curve.stroke}
                strokeWidth={curve.strokeWidth}
                strokeLinecap="round"
                strokeDasharray={curve.lengthHint}
                strokeDashoffset={0}
              />
            </g>
          ))}
        </g>

        {/* Leader lines connecting anchor dots to callout badges */}
        {callouts.map((pin) => (
          <line
            key={pin.id}
            data-spectrum-pin
            x1={pin.dotX * 600}
            y1={pin.dotY * 260}
            x2={pin.labelX * 600}
            y2={pin.labelY * 260}
            stroke="var(--border-strong)"
            strokeWidth="1"
            strokeDasharray="2 2"
          />
        ))}
      </svg>

      {/* Node dots and high-contrast telemetry callout badges */}
      {callouts.map((pin, idx) => {
        const dotColors = ['#f59e0b', '#36b889', '#38bdf8', '#fb7185', '#a78bfa']
        const accent = dotColors[idx % dotColors.length]
        return (
          <div key={pin.id} data-spectrum-pin className="pointer-events-none absolute inset-0">
            <span
              className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface"
              style={{
                left: `${pin.dotX * 100}%`,
                top: `${pin.dotY * 100}%`,
                backgroundColor: accent,
              }}
            />
            <span
              className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-md border border-border-strong bg-surface-raised/95 px-1.5 py-0.5 font-mono text-[9.5px] font-medium leading-none tabular-nums text-text shadow-soft sm:px-2 sm:py-1 sm:text-[11px]"
              style={{
                left: `clamp(52px, ${pin.labelX * 100}%, calc(100% - 52px))`,
                top: `clamp(16px, ${pin.labelY * 100}%, calc(100% - 16px))`,
              }}
            >
              <span
                className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle"
                style={{ backgroundColor: accent }}
              />
              {pin.label}
            </span>
          </div>
        )
      })}
    </div>
  )
}
