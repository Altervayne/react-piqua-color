import { useRef, type CSSProperties } from 'react'

export interface ChannelSliderProps {
   value:     number
   min:       number
   max:       number
   gradient:  string
   /** Accessible name for the slider (e.g. "Red", "Hue") — the visible letter is too terse for a screen reader. */
   ariaLabel: string
   onChange:  (value: number) => void
   /** Discrete commit - fires on pointer-up (end of a drag), on key release and on blur (end of a keyboard session). */
   onCommit?: () => void
   /** Extra class on the track / thumb (part-level styling passthrough). */
   className?:      string
   thumbClassName?: string
   /** No color is set: `value` is the held channel, so a key press that lands on it still calls back. */
   empty?:     boolean
   /** Value text announced instead of the number, for the empty state. */
   valueText?: string
}

const STEP = 1
const STEP_LARGE = 10

export function ChannelSlider({ value, min, max, gradient, ariaLabel, onChange, onCommit, className, thumbClassName, empty = false, valueText }: ChannelSliderProps) {
   const trackRef = useRef<HTMLDivElement>(null)

   function pick(event: React.PointerEvent<HTMLDivElement>) {
      const element = trackRef.current
      if (!element) return
      const bounds = element.getBoundingClientRect()
      const positionRatio = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width))
      onChange(Math.round(min + positionRatio * (max - min)))
   }

   // Arrow / Page / Home / End nudging. Shift widens the arrow step. Each press
   // is a live onChange; the drag-equivalent commit happens on key release and on blur.
   function nudge(event: React.KeyboardEvent<HTMLDivElement>) {
      let next = value
      switch (event.key) {
         case 'ArrowRight': case 'ArrowUp':   next += event.shiftKey ? STEP_LARGE : STEP; break
         case 'ArrowLeft':  case 'ArrowDown': next -= event.shiftKey ? STEP_LARGE : STEP; break
         case 'PageUp':   next += STEP_LARGE; break
         case 'PageDown': next -= STEP_LARGE; break
         case 'Home':     next = min; break
         case 'End':      next = max; break
         default: return
      }
      event.preventDefault()
      next = Math.max(min, Math.min(max, next))
      if (next !== value || empty) onChange(next)
   }

   const percent = ((value - min) / (max - min)) * 100

   return (
      <div
         ref={trackRef}
         className={className ? `pqc-slider ${className}` : 'pqc-slider'}
         style={{ ['--pqc-_grad' as string]: gradient } as CSSProperties}
         role="slider"
         tabIndex={0}
         aria-label={ariaLabel}
         aria-valuemin={min}
         aria-valuemax={max}
         aria-valuenow={value}
         aria-valuetext={valueText}
         onKeyDown={nudge}
         onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); pick(event) }}
         onPointerMove={event => { if (event.buttons === 0) return; pick(event) }}
         onPointerUp={() => onCommit?.()}
         onKeyUp={() => onCommit?.()}
         onBlur={() => onCommit?.()}
      >
         <div className={thumbClassName ? `pqc-slider-thumb ${thumbClassName}` : 'pqc-slider-thumb'} style={{ ['--pqc-_x' as string]: `${percent}%` } as CSSProperties} />
      </div>
   )
}
