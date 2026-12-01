import { Wifi } from 'lucide-react'
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

import type { BankAccount } from '@/types/api'
import { formatINR } from '@/utils/currency'

interface LedgerCard3DProps {
  primaryAccount?: BankAccount
  accountCount: number
  reportedPaise: number | null
  discrepancyPaise: number | null
}

function resetStageVars(el: HTMLDivElement | null, flipped: boolean) {
  if (!el) return
  el.dataset.tilting = 'false'
  el.style.setProperty('--rx', '7deg')
  el.style.setProperty('--ry', flipped ? '13deg' : '-13deg')
  el.style.setProperty('--lx', '72%')
  el.style.setProperty('--ly', '24%')
  el.style.setProperty('--lift', '0px')
}

export function LedgerCard3D({
  primaryAccount,
  accountCount,
  reportedPaise,
  discrepancyPaise,
}: LedgerCard3DProps) {
  const stageRef = useRef<HTMLDivElement | null>(null)
  const [flipped, setFlipped] = useState(false)

  const mask = primaryAccount?.account_number_mask?.slice(-4) || '8824'
  const bankLabel = primaryAccount?.bank_name || (accountCount > 0 ? 'Linked bank' : 'Private ledger')

  const reconciliationLabel =
    reportedPaise == null
      ? accountCount === 0
        ? 'No linked bank'
        : 'Calculated'
      : discrepancyPaise === 0
        ? 'Reconciled'
        : `Δ ${formatINR(discrepancyPaise ?? 0)}`

  const reconciliationPositive = reportedPaise != null && discrepancyPaise === 0

  const toggleFlip = () => {
    setFlipped((prev) => {
      const next = !prev
      const el = stageRef.current
      if (el) {
        el.style.setProperty('--flip', next ? '180deg' : '0deg')
        resetStageVars(el, next)
      }
      return next
    })
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return
    }
    const el = stageRef.current
    if (!el) return

    const rect = el.getBoundingClientRect()
    const nx = (event.clientX - rect.left) / rect.width - 0.5
    const ny = (event.clientY - rect.top) / rect.height - 0.5

    // Subtle tactile tilt around resting pose
    const rotY = (flipped ? 13 : -13) + nx * 24
    const rotX = 7 - ny * 20
    const lightX = Math.max(8, Math.min(92, (nx + 0.5) * 100))
    const lightY = Math.max(8, Math.min(92, (ny + 0.5) * 100))

    el.dataset.tilting = 'true'
    el.style.setProperty('--rx', `${rotX.toFixed(2)}deg`)
    el.style.setProperty('--ry', `${rotY.toFixed(2)}deg`)
    el.style.setProperty('--lx', `${lightX.toFixed(1)}%`)
    el.style.setProperty('--ly', `${lightY.toFixed(1)}%`)
    el.style.setProperty('--lift', '-3px')
  }

  const handlePointerLeave = () => {
    resetStageVars(stageRef.current, flipped)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      toggleFlip()
    }
  }

  return (
    <div
      ref={stageRef}
      className="card3d-stage relative mx-auto block shrink-0 touch-manipulation sm:mx-0"
      data-tilting="false"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div
        role="button"
        tabIndex={0}
        aria-pressed={flipped}
        aria-label={
          flipped
            ? `Showing card back for ${bankLabel}. Activate to show front.`
            : `3D ledger card for ${bankLabel} ending ${mask}. Activate to inspect details.`
        }
        onClick={toggleFlip}
        onKeyDown={handleKeyDown}
        className="card3d-stack"
      >
        <div className="card3d-floor-shadow" aria-hidden="true" />

        {/* Secondary stacked titanium card shifted deep on Z-axis */}
        <div className="card3d-backing" aria-hidden="true">
          <div className="flex items-center justify-between px-3.5 pt-2.5">
            <span className="h-1.5 w-8 rounded-full bg-white/15" />
            <span className="font-mono text-[9px] text-white/40">INR</span>
          </div>
        </div>

        {/* Main interactive 3D titanium slab */}
        <div className="card3d-body">
          {/* Machined titanium slab thickness */}
          <div className="card3d-slab-edge" style={{ transform: 'translateZ(-1.5px)' }} aria-hidden="true" />
          <div className="card3d-slab-edge" style={{ transform: 'translateZ(-3px)' }} aria-hidden="true" />

          {/* Front Face */}
          <div className="card3d-face card3d-face--front">
            {/* Etched architectural contour hairlines */}
            <svg
              viewBox="0 0 220 136"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.07]"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="195" cy="118" r="56" stroke="#ffffff" strokeWidth="1" />
              <circle cx="195" cy="118" r="82" stroke="#ffffff" strokeWidth="0.8" />
              <circle cx="195" cy="118" r="108" stroke="#4cc38a" strokeWidth="0.7" />
            </svg>

            {/* Cursor-tracking specular highlight */}
            <div className="card3d-sheen" aria-hidden="true" />

            <div className="relative z-10 flex items-start justify-between">
              <div className="card3d-chip-lift flex items-center gap-2">
                <div className="emv-chip">
                  <div className="emv-chip-line" />
                  <div className="emv-chip-line horizontal" />
                </div>
                <Wifi
                  className="h-3.5 w-3.5 rotate-90 text-white/45"
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
              </div>

              <svg viewBox="0 0 24 24" className="h-4 w-4 text-white/85" fill="none" aria-hidden="true">
                <path
                  d="M4 18V9c0-1.6 1.2-2.8 2.6-2.8.9 0 1.7.4 2.2 1.1L12 11.5l3.2-4.2c.5-.7 1.3-1.1 2.2-1.1C18.8 6.2 20 7.4 20 9v9"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="20" cy="6.2" r="1.8" fill="#4cc38a" />
              </svg>
            </div>

            <div className="relative z-10">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-[11px] text-white/60">{bankLabel}</p>
                <span className="font-mono text-[10px] text-white/40">INR</span>
              </div>
              <p className="mt-1 font-mono text-[12px] tracking-[0.15em] text-white/90 tabular-nums">
                •••• •••• •••• {mask}
              </p>
            </div>
          </div>

          {/* Back Face */}
          <div className="card3d-face card3d-face--back">
            <div className="card3d-sheen" aria-hidden="true" />
            {/* Obsidian magnetic stripe */}
            <div className="relative z-10 mt-3.5 h-5 w-full border-y border-white/10 bg-[#080809]" />

            <div className="relative z-10 flex flex-1 flex-col justify-between px-4 pb-3.5 pt-2.5">
              <div className="flex items-center justify-between gap-2 rounded bg-white/[0.06] px-2.5 py-1.5">
                <span className="text-[10px] text-white/55">Status</span>
                <span
                  className={`font-mono text-[10px] font-medium ${
                    reconciliationPositive ? 'text-[#4cc38a]' : 'text-white/85'
                  }`}
                >
                  {reconciliationLabel}
                </span>
              </div>

              <div className="flex items-end justify-between text-[10px]">
                <div>
                  <span className="block text-white/45">Linked</span>
                  <span className="font-mono text-white/85">
                    {accountCount} {accountCount === 1 ? 'account' : 'accounts'}
                  </span>
                </div>
                <span className="font-mono text-[9px] text-white/45">
                  INT · PAISE
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
