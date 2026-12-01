import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion } from 'motion/react'
import { useEffect, useState, type HTMLAttributes, type ReactNode } from 'react'

import { cn } from '@/utils/cn'

/** Strong ease-out curve for UI entrances and exits (Emil Kowalski Design Engineering) */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const

/** Strong ease-in-out curve for elements moving or morphing on screen */
export const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const

/** Drawer / sheet slide curve */
export const EASE_DRAWER = [0.32, 0.72, 0, 1] as const

/** Critically damped snap spring — interruptible with zero overshoot */
export const SPRING_SNAP = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 36,
  mass: 0.7,
}

/** Gently damped layout spring for shared indicator transitions */
export const SPRING_INDICATOR = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.75,
}

/**
 * Formats and smoothly interpolates an integer numeric value (e.g. paise or counts).
 * Displays the real value immediately if reduced motion is preferred; animates over ~240ms
 * without blocking rendering or floating-point financial calculations.
 */
export function AnimatedNumber({
  value,
  format,
  className,
}: {
  value: number
  format: (val: number) => string
  className?: string
}) {
  const prefersReduced = useReducedMotion()
  const motionVal = useMotionValue(value)
  const [display, setDisplay] = useState(() => format(Math.round(value)))

  useEffect(() => {
    const safeTarget = Number.isFinite(value) ? Math.round(value) : 0
    if (prefersReduced) {
      motionVal.set(safeTarget)
      setDisplay(format(safeTarget))
      return
    }
    const controls = animate(motionVal, safeTarget, {
      duration: 0.24,
      ease: EASE_OUT,
      onUpdate: (latest) => {
        setDisplay(format(Math.round(latest)))
      },
    })
    return () => controls.stop()
  }, [value, format, prefersReduced, motionVal])

  return <span className={className}>{display}</span>
}

const staggerContainerVariants = {
  hidden: { opacity: 0 },
  visible: (staggerSeconds: number) => ({
    opacity: 1,
    transition: {
      staggerChildren: staggerSeconds,
    },
  }),
}

const staggerItemVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.22,
      ease: EASE_OUT,
    },
  },
}

/**
 * Coordinates a fast, non-blocking staggered entrance for small groups (KPI rows, cards, list batches).
 * Keeps stagger tight (35ms default) so content is immediately readable and interactive.
 */
export function StaggerGroup({
  children,
  className,
  staggerSeconds = 0.035,
}: {
  children: ReactNode
  className?: string
  staggerSeconds?: number
}) {
  return (
    <motion.div
      variants={staggerContainerVariants}
      custom={staggerSeconds}
      initial="hidden"
      animate="visible"
      className={className}
    >
      {children}
    </motion.div>
  )
}

export function StaggerItem({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <motion.div variants={staggerItemVariants} className={className}>
      {children}
    </motion.div>
  )
}

/**
 * Compositor-only progress fill using scaleX (transform-origin: left) instead of width.
 */
export function ScaleProgressBar({
  percent,
  barClassName,
  trackClassName,
  barColor,
}: {
  percent: number
  barClassName?: string
  trackClassName?: string
  barColor?: string
}) {
  const prefersReduced = useReducedMotion()
  const ratio = Math.max(0.015, Math.min(1, (Number.isFinite(percent) ? percent : 0) / 100))

  return (
    <div className={cn('w-full overflow-hidden rounded-full bg-surface-raised', trackClassName)}>
      <motion.div
        className={cn('h-full w-full origin-left rounded-full', barClassName)}
        style={barColor ? { backgroundColor: barColor } : undefined}
        initial={prefersReduced ? { scaleX: ratio } : { scaleX: 0 }}
        animate={{ scaleX: ratio }}
        transition={prefersReduced ? { duration: 0 } : { duration: 0.34, ease: EASE_OUT }}
      />
    </div>
  )
}

/**
 * Smooth view switcher for tab panels and filter views using opacity + slight vertical nudge.
 */
export function ViewSwap({
  viewKey,
  children,
  className,
}: {
  viewKey: string
  children: ReactNode
  className?: string
}) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={viewKey}
        initial={{ opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -3 }}
        transition={{ duration: 0.16, ease: EASE_OUT }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  )
}

/**
 * Smooth disclosure container for expandable sections, filter drawers, and accordion details.
 */
export function ExpandableContent({
  open,
  children,
  className,
}: {
  open: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.22, ease: EASE_OUT }}
          className={cn('overflow-hidden', className)}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

/**
 * Calm reveal for empty/error feedback states without layout jumping.
 */
export function StateReveal({
  children,
  className,
  ...props
}: {
  children: ReactNode
  className?: string
} & Omit<HTMLAttributes<HTMLDivElement>, 'onDrag' | 'onDragStart' | 'onDragEnd' | 'onAnimationStart'>) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.985, y: 4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.2, ease: EASE_OUT }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  )
}
