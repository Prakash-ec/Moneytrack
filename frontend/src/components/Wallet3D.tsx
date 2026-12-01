import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'

import {
  IndianBanknote,
  WALLET_NOTE_SEQUENCE,
} from '@/components/IndianBanknote'
import { cn } from '@/utils/cn'
import { formatINR } from '@/utils/currency'
import type { WalletVisualState } from '@/utils/walletBalance'

export interface WalletTransactionImpulse {
  id: number
  direction: 'in' | 'out'
}

export interface Wallet3DHandle {
  getPocketOrigin: () => { x: number; y: number }
}

interface Wallet3DProps {
  visualState: WalletVisualState
  balancePaise: number | null
  balanceHidden?: boolean
  transactionImpulse?: WalletTransactionImpulse | null
  forceOpen?: boolean
  onOpenChange?: (open: boolean) => void
  className?: string
}

const REST_RX = 7
const REST_RY = -11

function setStageTiltVars(
  el: HTMLDivElement | null,
  rx: number,
  ry: number,
  lx: number,
  ly: number,
  lift: number,
  tilting: boolean,
) {
  if (!el) return
  el.dataset.tilting = tilting ? 'true' : 'false'
  el.style.setProperty('--wallet-rx', `${rx.toFixed(2)}deg`)
  el.style.setProperty('--wallet-ry', `${ry.toFixed(2)}deg`)
  el.style.setProperty('--wallet-lx', `${lx.toFixed(1)}%`)
  el.style.setProperty('--wallet-ly', `${ly.toFixed(1)}%`)
  el.style.setProperty('--wallet-lift', `${lift.toFixed(1)}px`)
}

function resetStageTiltVars(el: HTMLDivElement | null) {
  setStageTiltVars(el, REST_RX, REST_RY, 68, 22, 0, false)
}

/**
 * Interactive, balance-responsive 3D leather wallet built with layered CSS 3D strata,
 * SVG craftsmanship, and Motion transitions.
 */
export const Wallet3D = forwardRef<Wallet3DHandle, Wallet3DProps>(function Wallet3D(
  {
    visualState,
    balancePaise,
    balanceHidden = false,
    transactionImpulse = null,
    forceOpen = false,
    onOpenChange,
    className,
  },
  ref,
) {
  const prefersReduced = Boolean(useReducedMotion())
  const stageRef = useRef<HTMLDivElement | null>(null)
  const [userOpen, setUserOpen] = useState(false)
  const [isInteracting, setIsInteracting] = useState(false)

  const dragStateRef = useRef<{
    pointerId: number | null
    startX: number
    startY: number
    moved: boolean
    baseRx: number
    baseRy: number
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    moved: false,
    baseRx: REST_RX,
    baseRy: REST_RY,
  })

  const isOpen = forceOpen || userOpen

  useImperativeHandle(
    ref,
    () => ({
      getPocketOrigin: () => {
        const rect = stageRef.current?.getBoundingClientRect()
        if (!rect) {
          return {
            x: typeof window !== 'undefined' ? window.innerWidth * 0.65 : 640,
            y: typeof window !== 'undefined' ? window.innerHeight * 0.34 : 260,
          }
        }
        return {
          x: rect.left + rect.width * 0.5,
          y: rect.top + rect.height * 0.32,
        }
      },
    }),
    [],
  )

  useEffect(() => {
    resetStageTiltVars(stageRef.current)
  }, [])

  const toggleOpen = useCallback(() => {
    setUserOpen((prev) => {
      const next = !prev
      onOpenChange?.(next)
      return next
    })
  }, [onOpenChange])

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    const el = stageRef.current
    if (!el) return

    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      baseRx: REST_RX,
      baseRy: REST_RY,
    }
    setIsInteracting(true)

    if (event.pointerType !== 'mouse') {
      try {
        el.setPointerCapture(event.pointerId)
      } catch {
        // ignore capture issues on synthetic test events
      }
    }
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (prefersReduced) return
    const el = stageRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return

    const drag = dragStateRef.current
    if (drag.pointerId === event.pointerId && (event.pointerType !== 'mouse' || event.buttons === 1)) {
      const dx = event.clientX - drag.startX
      const dy = event.clientY - drag.startY
      if (Math.hypot(dx, dy) > 6) {
        drag.moved = true
      }

      const ryOffset = Math.max(-24, Math.min(24, (dx / rect.width) * 44))
      const rxOffset = Math.max(-16, Math.min(16, (-dy / rect.height) * 32))
      const lx = Math.max(10, Math.min(90, 50 + (dx / rect.width) * 50))
      const ly = Math.max(10, Math.min(90, 42 + (dy / rect.height) * 50))
      setStageTiltVars(el, drag.baseRx + rxOffset, drag.baseRy + ryOffset, lx, ly, -4, true)
      return
    }

    if (event.pointerType === 'mouse') {
      const nx = (event.clientX - rect.left) / rect.width - 0.5
      const ny = (event.clientY - rect.top) / rect.height - 0.5
      const rotY = REST_RY + nx * 18
      const rotX = REST_RX - ny * 13
      const lx = Math.max(10, Math.min(90, (nx + 0.5) * 100))
      const ly = Math.max(10, Math.min(90, (ny + 0.5) * 100))
      setIsInteracting(true)
      setStageTiltVars(el, rotX, rotY, lx, ly, -3, true)
    }
  }

  const finishPointerInteraction = (event: PointerEvent<HTMLDivElement>, allowToggle: boolean) => {
    const el = stageRef.current
    const drag = dragStateRef.current
    const wasTap = drag.pointerId === event.pointerId && !drag.moved

    if (drag.pointerId === event.pointerId) {
      drag.pointerId = null
      if (el && el.hasPointerCapture?.(event.pointerId)) {
        try {
          el.releasePointerCapture(event.pointerId)
        } catch {
          // ignore
        }
      }
    }

    setIsInteracting(false)
    resetStageTiltVars(el)

    if (allowToggle && wasTap) {
      toggleOpen()
    }
  }

  const handlePointerLeave = (event: PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.pointerId === event.pointerId && event.pointerType !== 'mouse') {
      return
    }
    dragStateRef.current.pointerId = null
    setIsInteracting(false)
    resetStageTiltVars(stageRef.current)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      toggleOpen()
    }
  }

  const accessibleBalanceText =
    balancePaise === null || visualState.status === 'unavailable'
      ? 'Available balance unavailable.'
      : balanceHidden
        ? 'Available balance hidden.'
        : `Available balance ${formatINR(balancePaise)}.`

  const noteIndices = Array.from({ length: visualState.visibleNoteCount }, (_, idx) => idx)
  const centerIdx = (visualState.visibleNoteCount - 1) / 2
  const baseEmergeY = 26 - visualState.emergeRatio * 34 - (isOpen ? 12 : 0)

  const auraStyle = visualState.isWarning
    ? 'radial-gradient(ellipse at 50% 48%, rgba(229, 72, 77, 0.24) 0%, rgba(180, 83, 9, 0.14) 42%, transparent 74%)'
    : visualState.status === 'unavailable'
      ? 'radial-gradient(ellipse at 50% 48%, rgba(148, 163, 184, 0.14) 0%, transparent 70%)'
      : `radial-gradient(ellipse at 50% 48%, rgba(54, 184, 137, ${(0.18 + visualState.glowIntensity * 0.24 + (isOpen ? 0.14 : 0)).toFixed(2)}) 0%, rgba(22, 132, 91, ${(0.1 + visualState.glowIntensity * 0.14).toFixed(2)}) 46%, transparent 74%)`

  return (
    <div
      className={cn(
        'relative flex w-full flex-col items-center justify-center py-2 sm:py-3',
        className,
      )}
    >
      {/* Interactive 3D Stage */}
      <div
        ref={stageRef}
        role="button"
        tabIndex={0}
        aria-expanded={isOpen}
        aria-label={`Interactive 3D MoneyTrack wallet. ${visualState.statusLabel}. ${accessibleBalanceText} Press Enter or tap to ${isOpen ? 'close' : 'open'} wallet flap.`}
        data-testid="wallet-3d-stage"
        data-status={visualState.status}
        data-open={isOpen ? 'true' : 'false'}
        data-tilting="false"
        data-notes={visualState.visibleNoteCount}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishPointerInteraction(e, true)}
        onPointerCancel={(e) => finishPointerInteraction(e, false)}
        onPointerLeave={handlePointerLeave}
        onKeyDown={handleKeyDown}
        className={cn(
          'wallet3d-stage relative h-[212px] w-[280px] cursor-pointer select-none rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:h-[234px] sm:w-[324px] lg:h-[248px] lg:w-[346px]',
        )}
      >
        {/* Subtle studio emerald / warning atmospheric halo */}
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute -inset-6 rounded-full blur-2xl transition-opacity duration-500',
            !prefersReduced && !isInteracting && visualState.status !== 'unavailable'
              ? 'wallet3d-aura-breath'
              : '',
          )}
          style={{ background: auraStyle }}
        />

        {/* Calm idle float wrapper (pauses while dragging, when open, or under reduced-motion) */}
        <motion.div
          className="relative h-full w-full"
          style={{ transformStyle: 'preserve-3d' }}
          animate={
            prefersReduced || isInteracting || isOpen
              ? { y: 0 }
              : { y: [0, -4, 0] }
          }
          transition={
            prefersReduced || isInteracting || isOpen
              ? { duration: 0.25 }
              : { duration: 5.4, repeat: Infinity, ease: 'easeInOut' }
          }
        >
          {/* Grounded studio shadow */}
          <div className="wallet3d-floor-shadow" aria-hidden="true" />

          {/* Main 3D tilted wallet body */}
          <div
            className="wallet3d-assembly"
            style={{
              transform: `translate3d(0, var(--wallet-lift), 0) rotateX(calc(var(--wallet-rx) + ${
                isOpen ? 5 : 0
              }deg)) rotateY(var(--wallet-ry))`,
            }}
          >
            {/* Thickness edge strata (back leather spine) */}
            <div className="wallet3d-edge-slab" style={{ transform: 'translateZ(-22px)' }} aria-hidden="true" />
            <div className="wallet3d-edge-slab" style={{ transform: 'translateZ(-19px)' }} aria-hidden="true" />

            {/* Back outer leather wall */}
            <div className="wallet3d-back-shell" aria-hidden="true">
              {/* Top perimeter saddle stitching */}
              <svg
                viewBox="0 0 320 210"
                className="pointer-events-none absolute inset-0 h-full w-full"
                fill="none"
              >
                <rect
                  x="7"
                  y="7"
                  width="306"
                  height="196"
                  rx="17"
                  stroke="rgba(255,255,255,0.17)"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
              </svg>
            </div>

            {/* Inner emerald suede compartment (revealed as flap opens) */}
            <div
              className={cn(
                'wallet3d-inner-chamber',
                visualState.isWarning && 'wallet3d-inner-chamber--warning',
              )}
              aria-hidden="true"
            >
              {/* Emerald chamber light strip */}
              <div
                className="wallet3d-chamber-glow"
                style={{
                  opacity: isOpen
                    ? Math.min(1, 0.55 + visualState.glowIntensity * 0.45)
                    : 0.24 + visualState.glowIntensity * 0.26,
                  background: visualState.isWarning
                    ? 'radial-gradient(ellipse at 50% 18%, rgba(229, 72, 77, 0.35), transparent 72%)'
                    : 'radial-gradient(ellipse at 50% 18%, rgba(54, 184, 137, 0.58), rgba(22, 132, 91, 0.16) 52%, transparent 76%)',
                }}
              />

              {/* Subtle inner card slots */}
              <div className="relative z-10 flex items-center justify-between px-5 pt-4">
                <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-emerald-200/55">
                  MoneyTrack · INR
                </span>
                <span className="h-1.5 w-10 rounded-full bg-emerald-300/25" />
              </div>

              {/* Empty / Unavailable chamber cue when 0 notes */}
              {visualState.visibleNoteCount === 0 ? (
                <div className="relative z-10 mt-4 flex flex-col items-center justify-center px-6 text-center">
                  <div
                    className={cn(
                      'rounded-full border px-2.5 py-0.5 font-mono text-[10px]',
                      visualState.isWarning
                        ? 'border-danger/40 bg-danger/15 text-red-200'
                        : 'border-white/15 bg-black/25 text-white/65',
                    )}
                  >
                    {visualState.statusLabel}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Balance-responsive emerging authentic INR banknotes stack */}
            <div className="wallet3d-notes-bay" aria-hidden="true">
              <AnimatePresence initial={false}>
                {noteIndices.map((idx) => {
                  const spread = idx - centerIdx
                  const angle = spread * (isOpen ? 7.2 : 4.8)
                  const xShift = spread * (isOpen ? 13 : 9)
                  const arcDrop = Math.abs(spread) * 2.4
                  const depthZ = idx * 1.6
                  const denomination = WALLET_NOTE_SEQUENCE[idx % WALLET_NOTE_SEQUENCE.length]

                  return (
                    <motion.div
                      key={`wallet-note-${idx}`}
                      data-wallet-note
                      data-denomination={denomination}
                      className="wallet3d-note-card"
                      initial={
                        prefersReduced
                          ? { opacity: 1 }
                          : { opacity: 0, y: 28, scale: 0.92, rotateZ: angle * 0.5 }
                      }
                      animate={{
                        opacity: 1,
                        x: xShift,
                        y: baseEmergeY + arcDrop,
                        rotateZ: angle,
                        scale: 1,
                      }}
                      exit={
                        prefersReduced
                          ? { opacity: 0 }
                          : { opacity: 0, y: 28, scale: 0.9, transition: { duration: 0.22 } }
                      }
                      transition={
                        prefersReduced
                          ? { duration: 0 }
                          : {
                              type: 'spring',
                              stiffness: 260,
                              damping: 25,
                              delay: idx * 0.02,
                            }
                      }
                      style={{
                        transform: `translateZ(${depthZ}px)`,
                      }}
                    >
                      <IndianBanknote
                        denomination={denomination}
                        compact={idx < noteIndices.length - 2}
                      />
                    </motion.div>
                  )
                })}
              </AnimatePresence>

              {/* Confirmed Transaction Impulse Note (enter on income, exit on expense) */}
              <AnimatePresence>
                {transactionImpulse ? (
                  <motion.div
                    key={`tx-impulse-${transactionImpulse.id}`}
                    data-testid={`wallet-impulse-${transactionImpulse.direction}`}
                    className="wallet3d-note-impulse"
                    initial={
                      prefersReduced
                        ? { opacity: 0.85, y: -12 }
                        : transactionImpulse.direction === 'in'
                          ? { opacity: 0, y: -88, x: -10, rotateZ: -9, rotateX: -24, scale: 0.9 }
                          : { opacity: 1, y: -6, x: 4, rotateZ: 4, scale: 1 }
                    }
                    animate={
                      prefersReduced
                        ? { opacity: 0 }
                        : transactionImpulse.direction === 'in'
                          ? { opacity: [0, 1, 1, 0], y: [-88, -32, 10, 22], x: 0, rotateZ: 0, rotateX: 0, scale: [0.9, 1.03, 0.98, 0.94] }
                          : { opacity: [1, 1, 0], y: [-6, -54, -92], x: 16, rotateZ: 12, rotateX: 16, scale: [1, 1.02, 0.88] }
                    }
                    exit={{ opacity: 0 }}
                    transition={
                      prefersReduced
                        ? { duration: 0.35 }
                        : { duration: 0.82, ease: [0.22, 1, 0.36, 1] }
                    }
                  >
                    <IndianBanknote
                      denomination={transactionImpulse.direction === 'in' ? 500 : 100}
                    />
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            {/* Front sculpted leather pocket */}
            <div
              className={cn(
                'wallet3d-front-pocket',
                visualState.isWarning && 'wallet3d-front-pocket--warning',
              )}
              aria-hidden="true"
            >
              {/* Curved thumb notch & realistic perimeter stitching */}
              <svg
                viewBox="0 0 320 144"
                className="pointer-events-none absolute inset-0 h-full w-full"
                fill="none"
                preserveAspectRatio="none"
              >
                <path
                  d="M 10 10 L 114 10 C 130 10, 136 26, 160 26 C 184 26, 190 10, 206 10 L 310 10"
                  stroke={visualState.isWarning ? 'rgba(245,158,11,0.45)' : 'rgba(54, 184, 137, 0.42)'}
                  strokeWidth="1.2"
                />
                <rect
                  x="8"
                  y="14"
                  width="304"
                  height="122"
                  rx="14"
                  stroke="rgba(255,255,255,0.19)"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
              </svg>

              {/* Dynamic cursor-tracking specular sheen */}
              <div className="wallet3d-sheen" />

              {/* Lower-left subtle embossed brand mark & fullness bars */}
              <div className="relative z-10 flex h-full flex-col justify-end px-5 pb-4">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          'h-2 w-2 rounded-full',
                          visualState.isWarning
                            ? 'bg-amber-400'
                            : visualState.status === 'unavailable'
                              ? 'bg-zinc-400'
                              : visualState.status === 'zero'
                                ? 'bg-zinc-500'
                                : 'bg-[#36B889]',
                        )}
                      />
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/70">
                        {visualState.statusLabel}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-white/45">
                      {visualState.visibleNoteCount > 0
                        ? `${Math.round(visualState.fullness * 100)}% capacity indicator`
                        : visualState.status === 'negative'
                          ? 'Negative balance'
                          : visualState.status === 'zero'
                            ? 'Empty pocket'
                            : 'Syncing ledger'}
                    </p>
                  </div>

                  {/* Subtle metallic ₹ coin/crest */}
                  <div className="wallet3d-rupee-seal">
                    <span>₹</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Hinged magnetic front flap */}
            <div
              className={cn(
                'wallet3d-flap',
                isOpen && 'wallet3d-flap--open',
                visualState.isWarning && 'wallet3d-flap--warning',
              )}
              aria-hidden="true"
            >
              <div className="wallet3d-flap-outer">
                <div className="wallet3d-sheen" />
                <svg
                  viewBox="0 0 320 96"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  fill="none"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M 10 8 L 310 8 L 310 62 C 310 78, 296 88, 280 88 L 40 88 C 24 88, 10 78, 10 62 Z"
                    stroke="rgba(255,255,255,0.2)"
                    strokeWidth="1"
                    strokeDasharray="4 4"
                  />
                </svg>

                {/* Magnetic clasp tab with brushed metallic ₹ emblem */}
                <div className="wallet3d-clasp-tab">
                  <div className="wallet3d-clasp-medallion">
                    <span>₹</span>
                  </div>
                </div>
              </div>
              {/* Inner suede underside seen when hinged open */}
              <div className="wallet3d-flap-inner" />
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  )
})
