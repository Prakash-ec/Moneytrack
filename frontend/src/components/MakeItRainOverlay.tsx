import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'

import {
  BANKNOTE_ASSETS,
  IndianBanknote,
  RAIN_NOTE_SEQUENCE,
  type BanknoteDenomination,
} from '@/components/IndianBanknote'

export interface RainBurstEvent {
  id: number
  originX: number
  originY: number
}

interface MakeItRainOverlayProps {
  burst: RainBurstEvent | null
  onBurstComplete: () => void
}

interface RainParticleSpec {
  id: number
  denomination: BanknoteDenomination
  widthPx: number
  heightPx: number
  launchX: number
  launchY: number
  midX: number
  midY: number
  endX: number
  endY: number
  rotateZStart: number
  rotateZEnd: number
  rotateXEnd: number
  rotateYEnd: number
  delay: number
  duration: number
}

function isLowPowerEnvironment(): boolean {
  if (typeof window === 'undefined') return false
  const narrow = window.innerWidth < 640
  const lowCores = typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4
  return narrow || lowCores
}

function createBurstParticles(burst: RainBurstEvent, lowPower: boolean): RainParticleSpec[] {
  if (typeof window === 'undefined') return []

  const vw = Math.max(320, window.innerWidth)
  const vh = Math.max(480, window.innerHeight)
  const count = lowPower ? 12 : 18

  return Array.from({ length: count }, (_, idx) => {
    const t = idx / Math.max(1, count - 1)
    // Spread across the entire visible homepage width so notes sprinkle screen-wide
    const targetScreenX = vw * (0.04 + t * 0.92) + Math.sin(idx * 2.1) * (vw * 0.04)
    const dxTotal = targetScreenX - burst.originX

    // Upward fountain apex from the wallet pocket before drifting down
    const apexLift = Math.min(burst.originY - 24, 115 + (idx % 4) * 44)
    const midX = dxTotal * 0.45
    const midY = -Math.max(45, apexLift)
    const endY = vh - burst.originY + 84 + (idx % 3) * 35

    const denomination = RAIN_NOTE_SEQUENCE[idx % RAIN_NOTE_SEQUENCE.length]
    const asset = BANKNOTE_ASSETS[denomination]
    const scaleChoice = 0.88 + (idx % 4) * 0.14
    const widthPx = Math.round(112 * scaleChoice)
    const heightPx = Math.round(widthPx / asset.aspectRatio)

    return {
      id: idx,
      denomination,
      widthPx,
      heightPx,
      launchX: Math.sin(idx * 1.7) * 14,
      launchY: -6,
      midX,
      midY,
      endX: dxTotal,
      endY,
      rotateZStart: (idx % 2 === 0 ? -1 : 1) * (10 + (idx % 5) * 6),
      rotateZEnd: (idx % 2 === 0 ? 1 : -1) * (120 + (idx % 4) * 45),
      // Keep X/Y flip tilts legible so denomination artwork stays recognizable mid-flight
      rotateXEnd: (idx % 3 === 0 ? 1 : -1) * (lowPower ? 52 : 155),
      rotateYEnd: (idx % 2 === 0 ? 1 : -1) * (lowPower ? 65 : 175),
      delay: (idx % 6) * 0.04,
      duration: (lowPower ? 1.6 : 2.0) + (idx % 5) * 0.14,
    }
  })
}

/**
 * Full-homepage decorative rupee-note sprinkle overlay triggered by "Make It Rain".
 * Strictly non-interactive (`pointer-events: none`), auto-cleans completed elements,
 * respects `prefers-reduced-motion`, and performs zero financial mutations.
 */
export function MakeItRainOverlay({ burst, onBurstComplete }: MakeItRainOverlayProps) {
  const prefersReduced = Boolean(useReducedMotion())
  const [activeBurst, setActiveBurst] = useState<RainBurstEvent | null>(null)
  const lowPower = useMemo(() => isLowPowerEnvironment(), [])

  const particles = useMemo(() => {
    if (!activeBurst || prefersReduced) return []
    return createBurstParticles(activeBurst, lowPower)
  }, [activeBurst, lowPower, prefersReduced])

  useEffect(() => {
    if (!burst) {
      setActiveBurst(null)
      return
    }

    setActiveBurst(burst)

    if (prefersReduced) {
      const reducedTimer = window.setTimeout(() => {
        setActiveBurst(null)
        onBurstComplete()
      }, 450)
      return () => window.clearTimeout(reducedTimer)
    }

    const totalMs = (lowPower ? 2150 : 2750)
    const cleanupTimer = window.setTimeout(() => {
      setActiveBurst(null)
      onBurstComplete()
    }, totalMs)

    return () => window.clearTimeout(cleanupTimer)
  }, [burst, lowPower, onBurstComplete, prefersReduced])

  if (!activeBurst || prefersReduced || particles.length === 0) {
    return null
  }

  return (
    <div
      data-testid="make-it-rain-overlay"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
      style={{ perspective: '1000px' }}
    >
      {particles.map((note) => (
        <motion.div
          key={`${activeBurst.id}-${note.id}`}
          data-rain-note
          className="absolute will-change-transform"
          style={{
            left: `${activeBurst.originX}px`,
            top: `${activeBurst.originY}px`,
            width: `${note.widthPx}px`,
            height: `${note.heightPx}px`,
            marginLeft: `-${Math.round(note.widthPx / 2)}px`,
            marginTop: `-${Math.round(note.heightPx / 2)}px`,
            filter: lowPower ? undefined : 'drop-shadow(0 10px 14px rgba(0, 0, 0, 0.28))',
            transformStyle: 'preserve-3d',
            backfaceVisibility: 'visible',
          }}
          initial={{
            x: note.launchX,
            y: note.launchY,
            rotateZ: note.rotateZStart,
            rotateX: 0,
            rotateY: 0,
            scale: 0.55,
            opacity: 0,
          }}
          animate={{
            x: [note.launchX, note.midX, note.endX],
            y: [note.launchY, note.midY, note.endY],
            rotateZ: [note.rotateZStart, note.rotateZStart * -1.4, note.rotateZEnd],
            rotateX: [0, note.rotateXEnd * 0.45, note.rotateXEnd],
            rotateY: [0, note.rotateYEnd * 0.45, note.rotateYEnd],
            scale: [0.55, 1.06, 0.8],
            opacity: [0, 1, 0.96, 0],
          }}
          transition={{
            duration: note.duration,
            delay: note.delay,
            times: [0, 0.28, 0.78, 1],
            ease: [0.22, 0.61, 0.36, 1],
          }}
        >
          <IndianBanknote denomination={note.denomination} compact={lowPower} showCrease={!lowPower} />
        </motion.div>
      ))}
    </div>
  )
}
