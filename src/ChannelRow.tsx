import { useState, useEffect } from 'react'
import { ChannelSlider } from './ChannelSlider'

/** Picks the `pqc-channel-label--<key>` class, so the letter color is a theme token. */
export type ChannelLabelKey = 'r' | 'g' | 'b' | 'h' | 's' | 'l' | 'c' | 'm' | 'y' | 'k'

export interface ChannelRowProps {
   label:      string
   labelKey:   ChannelLabelKey
   /** Full accessible name for the channel (e.g. "Red") — the visible `label` is a single letter. */
   ariaLabel:  string
   value:      number
   min:        number
   max:        number
   gradient:   string
   onChange:   (value: number) => void
   /** Discrete commit. `'slider'` = drag/keypress on the track; `'input'` = the number box. */
   onCommit?:  (source: 'slider' | 'input') => void
   /** Part-level classes forwarded to the slider track / thumb. */
   sliderClassName?:      string
   sliderThumbClassName?: string
   /** No color is set: `value` is the held channel, so the number box is blank and any entry applies. */
   empty?:     boolean
   /** Slider value text that replaces the number, for the empty state. */
   valueText?: string
}

export function ChannelRow({ label, labelKey, ariaLabel, value, min, max, gradient, onChange, onCommit, sliderClassName, sliderThumbClassName, empty = false, valueText }: ChannelRowProps) {
   const displayedValue = empty ? '' : String(value)
   const [rawInput, setRawInput] = useState(displayedValue)
   // Mirror the committed numeric value back into the editable field.
   // eslint-disable-next-line react-hooks/set-state-in-effect
   useEffect(() => { setRawInput(displayedValue) }, [displayedValue])

   function commit(rawValue: string) {
      const parsedValue = parseInt(rawValue, 10)
      setRawInput(displayedValue)
      if (isNaN(parsedValue)) return
      // An unchanged number must not call back: HSL / CMYK show rounded values, and
      // converting one back to RGB shifts the color just from tabbing through.
      const nextValue = Math.max(min, Math.min(max, parsedValue))
      if (nextValue === value && !empty) return
      onChange(nextValue)
      onCommit?.('input')
   }

   return (
      <div className="pqc-channel-row">
         <span className={`pqc-channel-label pqc-channel-label--${labelKey}`} aria-hidden="true">
            {label}
         </span>
         <ChannelSlider value={value} min={min} max={max} gradient={gradient} ariaLabel={ariaLabel} onChange={onChange} onCommit={() => onCommit?.('slider')} className={sliderClassName} thumbClassName={sliderThumbClassName} empty={empty} valueText={valueText} />
         <input
            type="text"
            inputMode="numeric"
            aria-label={ariaLabel}
            value={rawInput}
            onChange={event => { setRawInput(event.target.value) }}
            onBlur={event => commit(event.target.value)}
            onKeyDown={event => { if (event.key === 'Enter') commit((event.target as HTMLInputElement).value) }}
            className="pqc-channel-input"
         />
      </div>
   )
}
