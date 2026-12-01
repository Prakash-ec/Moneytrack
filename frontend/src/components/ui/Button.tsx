import { Loader2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { forwardRef, type ButtonHTMLAttributes } from 'react'

import { EASE_OUT } from '@/components/ui/motion'
import { cn } from '@/utils/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle' | 'outline'
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon'

export function buttonClasses(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  className?: string,
): string {
  const effectiveVariant =
    variant === 'subtle' ? 'secondary' : variant === 'outline' ? 'secondary' : variant

  const variantClass = `button-${effectiveVariant}`
  const sizeClass =
    size === 'sm'
      ? 'button-sm'
      : size === 'icon'
        ? 'button-icon'
        : size === 'lg'
          ? 'h-11 px-5 text-sm font-medium'
          : ''

  return cn('button', variantClass, sizeClass, className)
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'primary', size = 'md', loading = false, disabled, children, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      className={buttonClasses(variant, size, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {loading ? (
          <motion.span
            key="spinner"
            initial={{ opacity: 0, scale: 0.75 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.75 }}
            transition={{ duration: 0.14, ease: EASE_OUT }}
            className="inline-flex shrink-0"
          >
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          </motion.span>
        ) : null}
      </AnimatePresence>
      {children}
    </button>
  )
})
