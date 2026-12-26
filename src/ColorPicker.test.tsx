// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { useEffect, useState } from 'react'
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react'
import { ColorPicker } from './ColorPicker'
import { hexToRgb } from './color'
import type { ColorPickerLabels } from './index'

afterEach(cleanup)

// A minimal controlled host — the picker feeds onChange straight back into value,
// which is what keeps its own emissions from being reverted by the external-sync
// effect (value === emittedHex).
function Controlled({ initial = '#f97316' }: { initial?: string }) {
   const [color, setColor] = useState(initial)
   return (
      <>
         <ColorPicker value={color} onChange={setColor} />
         <output data-testid="color">{color}</output>
      </>
   )
}

const hueValue = () => screen.getByRole('slider', { name: 'Hue' }).getAttribute('aria-valuenow')
const currentColor = () => screen.getByTestId('color').textContent

// Commit a channel value through its number input (change + Enter), addressed by
// its accessible name — the visible label is a single letter.
function setChannel(name: string, value: string) {
   const input = screen.getByRole('textbox', { name })
   fireEvent.change(input, { target: { value } })
   fireEvent.keyDown(input, { key: 'Enter' })
}

describe('ColorPicker — always-visible hue follows every edit path', () => {
   it('moves the hue bar to a freshly typed hex', () => {
      render(<Controlled />)
      expect(hueValue()).toBe('25') // #f97316
      fireEvent.change(screen.getByPlaceholderText('rrggbb'), { target: { value: '00ff00' } })
      expect(hueValue()).toBe('120') // green — regression guard: was stuck at 25
   })

   it('preserves hue when a degenerate (gray) hex is typed', () => {
      render(<Controlled />)
      const hex = screen.getByPlaceholderText('rrggbb')
      fireEvent.change(hex, { target: { value: '00ff00' } })
      expect(hueValue()).toBe('120')
      fireEvent.change(hex, { target: { value: '808080' } })
      expect(hueValue()).toBe('120') // gray has no hue of its own — the green is kept
   })
})

describe('ColorPicker — swatch placement', () => {
   // Placement must move in the DOM (not via CSS order), so reading/focus order
   // follows the visual order. Assert document position, not styling.
   const swatchesBeforeBody = () => {
      const group = screen.getByRole('group', { name: 'Default colors' })
      const body = screen.getByRole('slider', { name: 'Saturation and brightness' })
      return Boolean(group.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING)
   }

   it('renders swatches below the body by default', () => {
      render(<ColorPicker value="#f97316" onChange={() => {}} swatches={['#000000']} />)
      expect(swatchesBeforeBody()).toBe(false)
   })

   it('renders swatches above the body when swatchesPosition="top"', () => {
      render(<ColorPicker value="#f97316" onChange={() => {}} swatches={['#000000']} swatchesPosition="top" />)
      expect(swatchesBeforeBody()).toBe(true)
   })
})

describe('ColorPicker — cross-mode sticky refs stay in step', () => {
   it('keeps the CMYK hold fresh after an HSL edit (no color jump)', () => {
      render(<Controlled initial="#ff0000" />)

      // Red → HSL hue 180 → cyan.
      fireEvent.click(screen.getByRole('tab', { name: 'hsl' }))
      setChannel('Hue', '180')
      expect(currentColor()).toBe('#00ffff')

      // In CMYK, darkening K must build on cyan's C/M/Y, not red's stale hold.
      // A stale hold would snap the color back to a dark red (#800000).
      fireEvent.click(screen.getByRole('tab', { name: 'cmyk' }))
      setChannel('Black', '50')
      expect(currentColor()).toBe('#008080') // darkened cyan
   })
})

describe('ColorPicker — alpha', () => {
   function ControlledAlpha({ initial = '#3b82f6' }: { initial?: string }) {
      const [color, setColor] = useState(initial)
      return (
         <>
            <ColorPicker value={color} onChange={setColor} alpha />
            <output data-testid="color">{color}</output>
         </>
      )
   }

   it('shows no opacity slider by default', () => {
      render(<Controlled />)
      expect(screen.queryByRole('slider', { name: 'Opacity' })).toBeNull()
      expect(screen.getByPlaceholderText('rrggbb')).toBeTruthy()
   })

   it('adds an opacity slider and widens the hex field when alpha is on', () => {
      render(<ControlledAlpha />)
      expect(screen.getByRole('slider', { name: 'Opacity' })).toBeTruthy()
      const hex = screen.getByPlaceholderText('rrggbbaa') as HTMLInputElement
      expect(hex.maxLength).toBe(8)
   })

   it('emits eight-digit hex from a typed eight-digit value', () => {
      render(<ControlledAlpha />)
      fireEvent.change(screen.getByPlaceholderText('rrggbbaa'), { target: { value: '11223380' } })
      expect(currentColor()).toBe('#11223380')
   })

   it('reads a six-digit entry as fully opaque when alpha is on', () => {
      render(<ControlledAlpha />)
      fireEvent.change(screen.getByPlaceholderText('rrggbbaa'), { target: { value: 'ff0000' } })
      expect(currentColor()).toBe('#ff0000ff')
   })

   it('drives opacity from the alpha slider — percent presented, byte emitted', () => {
      render(<ControlledAlpha initial="#ff0000ff" />)
      const opacity = screen.getByRole('slider', { name: 'Opacity' })
      expect(opacity.getAttribute('aria-valuenow')).toBe('100')
      fireEvent.keyDown(opacity, { key: 'Home' })      // → 0%
      expect(opacity.getAttribute('aria-valuenow')).toBe('0')
      expect(currentColor()).toBe('#ff000000')          // fully transparent red
   })

   it('expands 3-digit shorthand on blur (no alpha)', () => {
      render(<Controlled />)
      const hex = screen.getByPlaceholderText('rrggbb')
      fireEvent.change(hex, { target: { value: 'f80' } })
      fireEvent.blur(hex)
      expect(currentColor()).toBe('#ff8800')
   })

   it('expands 3-digit shorthand on blur (alpha on)', () => {
      render(<ControlledAlpha />)
      const hex = screen.getByPlaceholderText('rrggbbaa')
      fireEvent.change(hex, { target: { value: 'f80' } })
      fireEvent.blur(hex)
      expect(currentColor()).toBe('#ff8800ff')
   })
})

describe('ColorPicker — classNames slots', () => {
   it('adds each slot class alongside the built-in pqc-* class', () => {
      render(
         <ColorPicker
            value="#3b82f6"
            onChange={() => {}}
            alpha
            swatches={['#000000']}
            classNames={{ svSquare: 'x-sv', hueBar: 'x-hue', alphaBar: 'x-alpha', tab: 'x-tab', tabActive: 'x-active', slider: 'x-slider', swatch: 'x-sw' }}
         />,
      )
      expect(document.querySelector('.pqc-sv.x-sv')).toBeTruthy()
      expect(document.querySelector('.pqc-hue.x-hue')).toBeTruthy()
      expect(document.querySelector('.pqc-alpha.x-alpha')).toBeTruthy()
      expect(document.querySelectorAll('.pqc-tab.x-tab').length).toBe(4)          // every tab
      expect(document.querySelector('.pqc-tab--active.x-active')).toBeTruthy()    // active tab only
      expect(document.querySelector('.pqc-swatch.x-sw')).toBeTruthy()

      // Sliders live in the rgb/hsl/cmyk panels.
      fireEvent.click(screen.getByRole('tab', { name: 'rgb' }))
      expect(document.querySelectorAll('.pqc-slider.x-slider').length).toBe(3)
   })
})

describe('ColorPicker — copy & eyedropper', () => {
   function Host({ initial = '#000000' }: { initial?: string }) {
      const [color, setColor] = useState(initial)
      return (
         <>
            <ColorPicker value={color} onChange={setColor} />
            <output data-testid="color">{color}</output>
         </>
      )
   }

   it('copies the current hex to the clipboard and shows feedback', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined)
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
      render(<ColorPicker value="#3b82f6" onChange={() => {}} />)
      fireEvent.click(screen.getByLabelText('Copy hex'))
      expect(writeText).toHaveBeenCalledWith('#3b82f6')
      expect(await screen.findByLabelText('Copied')).toBeTruthy()
   })

   it('applies a color picked via the EyeDropper API', async () => {
      class FakeEyeDropper { open() { return Promise.resolve({ sRGBHex: '#00ff00' }) } }
      window.EyeDropper = FakeEyeDropper
      render(<Host />)
      fireEvent.click(await screen.findByLabelText('Pick a color from the screen'))
      await waitFor(() => expect(screen.getByTestId('color').textContent).toBe('#00ff00'))
      delete window.EyeDropper
   })

   it('hides the eyedropper button when the API is unavailable', () => {
      delete window.EyeDropper
      render(<Host />)
      expect(screen.queryByLabelText('Pick a color from the screen')).toBeNull()
   })
})

describe('ColorPicker — selected swatch', () => {
   const ariaCurrent = (name: string) => screen.getByRole('button', { name }).getAttribute('aria-current')

   it('marks the swatch and recent that equal the current value', () => {
      render(
         <ColorPicker value="#3b82f6" onChange={() => {}}
            swatches={['#3b82f6', '#ef4444']} recentColors={['#3b82f6']} />,
      )
      const matches = screen.getAllByRole('button', { name: '#3b82f6' }) // swatch + recent
      expect(matches).toHaveLength(2)
      matches.forEach(b => expect(b.getAttribute('aria-current')).toBe('true'))
      expect(ariaCurrent('#ef4444')).toBeNull()
   })

   it('matches shorthand and is case-insensitive', () => {
      render(<ColorPicker value="#ff8800" onChange={() => {}} swatches={['#F80', '#00ff00']} />)
      expect(ariaCurrent('#F80')).toBe('true')
      expect(ariaCurrent('#00ff00')).toBeNull()
   })

   it('is alpha-aware when alpha is on', () => {
      render(<ColorPicker alpha value="#ff000080" onChange={() => {}} swatches={['#ff000080', '#ff0000']} />)
      expect(ariaCurrent('#ff000080')).toBe('true')
      expect(ariaCurrent('#ff0000')).toBeNull() // opaque red != 50%-alpha red
   })
})

describe('ColorPicker — onColorCommitted source', () => {
   it('tags each commit with the interaction that produced it', async () => {
      class FakeEyeDropper { open() { return Promise.resolve({ sRGBHex: '#00ff00' }) } }
      window.EyeDropper = FakeEyeDropper
      const onCommit = vi.fn()
      render(
         <ColorPicker value="#3b82f6" onChange={() => {}} onColorCommitted={onCommit}
            swatches={['#000000']} recentColors={['#ffffff']} />,
      )

      fireEvent.click(screen.getByRole('button', { name: '#000000' }))
      expect(onCommit).toHaveBeenLastCalledWith('#000000', 'swatch')

      fireEvent.click(screen.getByRole('button', { name: '#ffffff' }))
      expect(onCommit).toHaveBeenLastCalledWith('#ffffff', 'recent')

      const hex = screen.getByPlaceholderText('rrggbb')
      fireEvent.change(hex, { target: { value: '112233' } })
      fireEvent.blur(hex)
      expect(onCommit).toHaveBeenLastCalledWith('#112233', 'input')

      fireEvent.click(await screen.findByLabelText('Pick a color from the screen'))
      await waitFor(() => expect(onCommit).toHaveBeenLastCalledWith('#00ff00', 'eyedropper'))

      // Channel sliders vs their number boxes.
      fireEvent.click(screen.getByRole('tab', { name: 'rgb' }))
      const redSlider = screen.getByRole('slider', { name: 'Red' })
      fireEvent.keyDown(redSlider, { key: 'ArrowRight' })
      fireEvent.blur(redSlider)
      expect(onCommit).toHaveBeenLastCalledWith(expect.any(String), 'slider')

      const redInput = screen.getByRole('textbox', { name: 'Red' })
      fireEvent.change(redInput, { target: { value: '10' } })
      fireEvent.blur(redInput)
      expect(onCommit).toHaveBeenLastCalledWith(expect.any(String), 'input')

      delete window.EyeDropper
   })
})

describe('ColorPicker — tabbing through fields does not change or commit', () => {
   function setup(initial = '#123457') {
      const onChange = vi.fn()
      const onCommit = vi.fn()
      const ui = (value: string) => <ColorPicker value={value} onChange={onChange} onColorCommitted={onCommit} />
      const view = render(ui(initial))
      return { onChange, onCommit, ui, rerender: (value: string) => view.rerender(ui(value)) }
   }

   // A drag needs a measurable track and pointer capture, neither of which jsdom provides.
   function prepareTrack(element: HTMLElement) {
      element.setPointerCapture = vi.fn()
      element.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 10 }) as DOMRect
   }

   it('leaves an HSL number box untouched on focus then blur', () => {
      const { onChange, onCommit } = setup()
      fireEvent.click(screen.getByRole('tab', { name: 'hsl' }))
      for (const name of ['Hue', 'Saturation', 'Lightness']) {
         const input = screen.getByRole('textbox', { name })
         fireEvent.focus(input)
         fireEvent.blur(input)
      }
      expect(onChange).not.toHaveBeenCalled()
      expect(onCommit).not.toHaveBeenCalled()
   })

   it('leaves a CMYK number box untouched on focus then blur', () => {
      const { onChange, onCommit } = setup()
      fireEvent.click(screen.getByRole('tab', { name: 'cmyk' }))
      const input = screen.getByRole('textbox', { name: 'Cyan' })
      fireEvent.focus(input)
      fireEvent.blur(input)
      expect(onChange).not.toHaveBeenCalled()
      expect(onCommit).not.toHaveBeenCalled()
   })

   it('does not call back when the typed number equals the current one or is not a number', () => {
      const { onChange, onCommit } = setup()
      fireEvent.click(screen.getByRole('tab', { name: 'rgb' }))
      const input = screen.getByRole('textbox', { name: 'Red' }) as HTMLInputElement // #12 = 18
      fireEvent.change(input, { target: { value: '18' } })
      fireEvent.blur(input)
      fireEvent.change(input, { target: { value: 'abc' } })
      fireEvent.blur(input)
      expect(input.value).toBe('18')
      expect(onChange).not.toHaveBeenCalled()
      expect(onCommit).not.toHaveBeenCalled()
   })

   it('still applies and commits once a different number is typed', () => {
      const { onChange, onCommit } = setup()
      fireEvent.click(screen.getByRole('tab', { name: 'hsl' }))
      const input = screen.getByRole('textbox', { name: 'Saturation' })
      fireEvent.change(input, { target: { value: '50' } })
      fireEvent.blur(input)
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onCommit).toHaveBeenCalledTimes(1)
      expect(onCommit).toHaveBeenCalledWith(expect.any(String), 'input')
   })

   it('shows the app-set color again after A -> B -> A', () => {
      const { rerender } = setup('#112233')
      const hex = screen.getByPlaceholderText('rrggbb') as HTMLInputElement
      fireEvent.change(hex, { target: { value: '445566' } }) // the picker emits A
      fireEvent.blur(hex) // a focused field keeps its typed text
      rerender('#445566')
      rerender('#778899')
      expect(hex.value).toBe('778899')
      rerender('#445566')
      expect(hex.value).toBe('445566')
   })

   it('does not commit a stale color when a slider blurs after an external change', () => {
      const { onCommit, rerender } = setup('#112233')
      const sv = screen.getByRole('slider', { name: 'Saturation and brightness' })
      fireEvent.keyDown(sv, { key: 'ArrowRight' })
      fireEvent.blur(sv)
      expect(onCommit).toHaveBeenCalledTimes(1)

      fireEvent.keyDown(sv, { key: 'ArrowRight' })
      rerender('#778899')
      fireEvent.blur(sv)
      expect(onCommit).toHaveBeenCalledTimes(1)
   })

   it('commits a slider once per edit session, not on a blur without edits', () => {
      const { onCommit } = setup()
      const sv = screen.getByRole('slider', { name: 'Saturation and brightness' })
      fireEvent.blur(sv)
      expect(onCommit).not.toHaveBeenCalled()

      fireEvent.keyDown(sv, { key: 'ArrowRight' })
      fireEvent.blur(sv)
      expect(onCommit).toHaveBeenCalledTimes(1)
      expect(onCommit).toHaveBeenLastCalledWith(expect.any(String), 'slider')

      fireEvent.blur(sv)
      expect(onCommit).toHaveBeenCalledTimes(1)
   })

   it('commits a drag once on pointer-up and not again on the following blur', () => {
      const { onChange, onCommit } = setup()
      const hue = screen.getByRole('slider', { name: 'Hue' })
      prepareTrack(hue)
      fireEvent.pointerDown(hue, { clientX: 50, buttons: 1 })
      expect(onChange).toHaveBeenCalledTimes(1)
      fireEvent.pointerUp(hue)
      expect(onCommit).toHaveBeenCalledTimes(1)
      fireEvent.blur(hue)
      expect(onCommit).toHaveBeenCalledTimes(1)
   })

   it('keeps the remembered saturation steady when the parent re-cases every emission', () => {
      const { onChange, rerender } = setup('#0a0b0c')
      const square = screen.getByRole('slider', { name: 'Saturation and brightness' })
      const saturationOf = () => Number(/Saturation (\d+)%/.exec(square.getAttribute('aria-valuetext') ?? '')?.[1])
      const start = saturationOf()
      for (let press = 1; press <= 6; press++) {
         fireEvent.keyDown(square, { key: 'ArrowRight' })
         const last = onChange.mock.calls[onChange.mock.calls.length - 1]?.[0] as string | undefined
         if (last) rerender(last.toUpperCase())
         expect(saturationOf()).toBe(start + press)
      }
   })

   it('still commits a drag when the parent only re-cases the emitted value', () => {
      const { onChange, onCommit, rerender } = setup('#aabbcc')
      const hue = screen.getByRole('slider', { name: 'Hue' })
      prepareTrack(hue)
      fireEvent.pointerDown(hue, { clientX: 50, buttons: 1 })
      const emitted = onChange.mock.calls[0][0] as string
      expect(emitted.toUpperCase()).not.toBe(emitted)
      rerender(emitted.toUpperCase())
      fireEvent.pointerUp(hue)
      expect(onCommit).toHaveBeenCalledTimes(1)
   })

   it('leaves the hex field untouched on focus then blur', () => {
      const { onChange, onCommit } = setup()
      const hex = screen.getByPlaceholderText('rrggbb')
      fireEvent.focus(hex)
      fireEvent.blur(hex)
      expect(onChange).not.toHaveBeenCalled()
      expect(onCommit).not.toHaveBeenCalled()
   })

   it('commits once on blur after a shorthand or a full-length hex entry', () => {
      const { onCommit } = setup()
      const hex = screen.getByPlaceholderText('rrggbb')
      fireEvent.focus(hex)
      fireEvent.change(hex, { target: { value: 'f80' } })
      fireEvent.blur(hex)
      expect(onCommit).toHaveBeenCalledTimes(1)
      expect(onCommit).toHaveBeenLastCalledWith('#ff8800', 'input')

      fireEvent.focus(hex)
      fireEvent.change(hex, { target: { value: '112233' } })
      fireEvent.blur(hex)
      expect(onCommit).toHaveBeenCalledTimes(2)
      expect(onCommit).toHaveBeenLastCalledWith('#112233', 'input')
   })
})

describe('ColorPicker — keyboard on the square and sliders', () => {
   function setup(initial: string, alpha = false) {
      const onChange = vi.fn()
      const onCommit = vi.fn()
      const view = render(<ColorPicker value={initial} onChange={onChange} onColorCommitted={onCommit} alpha={alpha} />)
      const square = screen.getByRole('slider', { name: 'Saturation and brightness' })
      return { onChange, onCommit, square, view }
   }

   const lastHex = (onChange: ReturnType<typeof vi.fn>) => onChange.mock.lastCall?.[0] as string | undefined
   const percents = (square: HTMLElement) => {
      const [saturation, brightness] = square.getAttribute('aria-valuetext')!.match(/\d+/g)!.map(Number)
      return { saturation, brightness }
   }

   describe('square arrows on dark colors', () => {
      const hexText = () => (screen.getByRole('textbox', { name: 'Hex color' }) as HTMLInputElement).value
      const emitted = (onChange: ReturnType<typeof vi.fn>) => onChange.mock.calls.map(call => call[0] as string)

      it('steps without bouncing from #050403 and walks back to it', () => {
         const { onChange, square } = setup('#050403')
         for (let press = 0; press < 8; press++) fireEvent.keyDown(square, { key: 'ArrowRight' })
         const forward = emitted(onChange)
         // Saturation only rises, so green + blue only falls and no color is visited twice.
         const lows = forward.map(hex => hexToRgb(hex)![1] + hexToRgb(hex)![2])
         for (let index = 1; index < lows.length; index++) expect(lows[index]).toBeLessThanOrEqual(lows[index - 1])
         expect(new Set(forward).size).toBe(forward.length)

         for (let press = 0; press < 8; press++) fireEvent.keyDown(square, { key: 'ArrowLeft' })
         expect(hexText()).toBe('050403')
      })

      it('moves the thumb one percent per press even when the color does not change', () => {
         const { onChange, square } = setup('#050403')
         const start = percents(square)
         for (let press = 1; press <= 8; press++) {
            fireEvent.keyDown(square, { key: 'ArrowRight' })
            expect(percents(square)).toEqual({ saturation: start.saturation + press, brightness: start.brightness })
         }
         // Fewer emissions than presses: some presses only moved the thumb.
         expect(onChange.mock.calls.length).toBeLessThan(8)
         for (let press = 1; press <= 8; press++) fireEvent.keyDown(square, { key: 'ArrowLeft' })
         expect(percents(square)).toEqual(start)
      })

      it('steps brightness without bouncing from #050403 and walks back to it', () => {
         const { onChange, square } = setup('#050403')
         const start = percents(square)
         for (let press = 1; press <= 6; press++) {
            fireEvent.keyDown(square, { key: 'ArrowUp' })
            expect(percents(square).brightness).toBe(start.brightness + press)
         }
         const forward = emitted(onChange)
         const totals = forward.map(hex => hexToRgb(hex)!.reduce((sum, channel) => sum + channel, 0))
         for (let index = 1; index < totals.length; index++) expect(totals[index]).toBeGreaterThanOrEqual(totals[index - 1])
         expect(new Set(forward).size).toBe(forward.length)

         for (let press = 1; press <= 6; press++) fireEvent.keyDown(square, { key: 'ArrowDown' })
         expect(hexText()).toBe('050403')
         expect(percents(square)).toEqual(start)
      })

      it('reports a color only when the hex changes, never a repeat or a step back', () => {
         const { onChange, square } = setup('#050403')
         const start = percents(square)
         let previous = '050403'
         for (let press = 1; press <= 12; press++) {
            const calls = onChange.mock.calls.length
            fireEvent.keyDown(square, { key: 'ArrowRight' })
            expect(percents(square).saturation).toBe(start.saturation + press)
            const changed = hexText() !== previous
            expect(onChange.mock.calls.length).toBe(calls + (changed ? 1 : 0))
            if (changed) expect(lastHex(onChange)).toBe(`#${hexText()}`)
            previous = hexText()
         }
      })

      it('moves back with ArrowLeft and ten percent with Shift+ArrowRight', () => {
         const { square } = setup('#050403')
         const start = percents(square)
         fireEvent.keyDown(square, { key: 'ArrowRight', shiftKey: true })
         expect(percents(square).saturation).toBe(start.saturation + 10)
         fireEvent.keyDown(square, { key: 'ArrowLeft', shiftKey: true })
         expect(percents(square)).toEqual(start)
         expect(hexText()).toBe('050403')
      })

      it('moves the thumb on every press of either axis, and reports only a changed color', () => {
         for (const start of ['#050403', '#010101', '#0a0502', '#1a1000']) {
            for (const key of ['ArrowRight', 'ArrowUp']) {
               const { onChange, square, view } = setup(start)
               let previous = start.slice(1)
               let before = percents(square)
               for (let press = 0; press < 5; press++) {
                  const calls = onChange.mock.calls.length
                  fireEvent.keyDown(square, { key })
                  const after = percents(square)
                  const bound = key === 'ArrowRight' ? before.saturation === 100 : before.brightness === 100
                  expect(after).toEqual(bound ? before : {
                     saturation: before.saturation + (key === 'ArrowRight' ? 1 : 0),
                     brightness: before.brightness + (key === 'ArrowUp' ? 1 : 0),
                  })
                  expect(onChange.mock.calls.length).toBe(calls + (hexText() === previous ? 0 : 1))
                  previous = hexText()
                  before = after
               }
               view.unmount()
            }
         }
      })

      it('does not emit where the arrow cannot change the color', () => {
         const black = setup('#000000')
         fireEvent.keyDown(black.square, { key: 'ArrowRight' })
         fireEvent.keyDown(black.square, { key: 'ArrowDown' })
         expect(black.onChange).not.toHaveBeenCalled()
         black.view.unmount()

         const red = setup('#ff0000')
         fireEvent.keyDown(red.square, { key: 'ArrowRight' })
         fireEvent.keyDown(red.square, { key: 'ArrowUp' })
         expect(red.onChange).not.toHaveBeenCalled()
         fireEvent.keyDown(red.square, { key: 'ArrowRight' })
         fireEvent.blur(red.square)
         expect(red.onCommit).not.toHaveBeenCalled()
      })
   })

   describe('square remembers saturation and brightness', () => {

      it('moves the thumb on a press that leaves the hex alone, without onChange or a commit', () => {
         const { onChange, onCommit, square } = setup('#050403')
         const start = percents(square)
         fireEvent.keyDown(square, { key: 'ArrowRight' })
         expect(percents(square)).toEqual({ ...start, saturation: start.saturation + 1 })
         expect(onChange).not.toHaveBeenCalled()
         fireEvent.keyUp(square, { key: 'ArrowRight' })
         fireEvent.blur(square)
         expect(onCommit).not.toHaveBeenCalled()
      })

      it('keeps the remembered values through an alpha-only edit', () => {
         const { onChange, square } = setup('#050403ff', true)
         const start = percents(square)
         for (let press = 0; press < 3; press++) fireEvent.keyDown(square, { key: 'ArrowRight' })
         fireEvent.keyDown(screen.getByRole('slider', { name: 'Opacity' }), { key: 'ArrowLeft' })
         expect(onChange).toHaveBeenLastCalledWith(expect.stringMatching(/fc$/))
         expect(percents(square)).toEqual({ ...start, saturation: start.saturation + 3 })
         fireEvent.keyDown(square, { key: 'ArrowRight' })
         expect(percents(square)).toEqual({ ...start, saturation: start.saturation + 4 })
      })

      it('resyncs from an external value change', () => {
         const onChange = vi.fn()
         const view = render(<ColorPicker value="#050403" onChange={onChange} />)
         const square = screen.getByRole('slider', { name: 'Saturation and brightness' })
         for (let press = 0; press < 3; press++) fireEvent.keyDown(square, { key: 'ArrowRight' })
         view.rerender(<ColorPicker value="#336699" onChange={onChange} />)
         expect(percents(square)).toEqual({ saturation: 67, brightness: 60 })
         fireEvent.keyDown(square, { key: 'ArrowRight' })
         expect(percents(square)).toEqual({ saturation: 68, brightness: 60 })
      })

      it('steps from the values a pointer pick set', () => {
         const { onChange, square } = setup('#336699')
         square.setPointerCapture = vi.fn()
         square.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 }) as DOMRect
         fireEvent.pointerDown(square, { clientX: 30, clientY: 90, buttons: 1 })
         expect(onChange).toHaveBeenCalledTimes(1)
         expect(percents(square)).toEqual({ saturation: 30, brightness: 10 })
         fireEvent.keyDown(square, { key: 'ArrowRight' })
         fireEvent.keyDown(square, { key: 'ArrowUp' })
         expect(percents(square)).toEqual({ saturation: 31, brightness: 11 })
      })

      it('sets saturation to its bounds with Home and End and keeps brightness', () => {
         const { square } = setup('#050403')
         const start = percents(square)
         fireEvent.keyDown(square, { key: 'End' })
         expect(percents(square)).toEqual({ ...start, saturation: 100 })
         fireEvent.keyDown(square, { key: 'Home' })
         expect(percents(square)).toEqual({ ...start, saturation: 0 })
      })
   })

   describe('key release commits', () => {
      it('commits once on key-up after a keyboard edit and not again on blur', () => {
         const { onChange, onCommit, square } = setup('#123457')
         fireEvent.keyDown(square, { key: 'ArrowRight' })
         expect(onCommit).not.toHaveBeenCalled()
         fireEvent.keyUp(square, { key: 'ArrowRight' })
         expect(onCommit).toHaveBeenCalledTimes(1)
         expect(onCommit).toHaveBeenLastCalledWith(lastHex(onChange), 'slider')
         fireEvent.blur(square)
         expect(onCommit).toHaveBeenCalledTimes(1)
      })

      it('still reports the edit when the picker unmounts right after the key-up', () => {
         const { onCommit, square, view } = setup('#123457')
         fireEvent.keyDown(square, { key: 'ArrowRight' })
         fireEvent.keyUp(square, { key: 'ArrowRight' })
         view.unmount()
         expect(onCommit).toHaveBeenCalledTimes(1)
         expect(onCommit).toHaveBeenLastCalledWith(expect.any(String), 'slider')
      })

      it('stays silent on a key-up with no edit', () => {
         const { onCommit, square } = setup('#123457')
         fireEvent.keyUp(square, { key: 'Tab' })
         fireEvent.keyUp(square, { key: 'Shift' })
         expect(onCommit).not.toHaveBeenCalled()

         fireEvent.keyDown(square, { key: 'ArrowRight' })
         fireEvent.keyUp(square, { key: 'ArrowRight' })
         fireEvent.keyUp(square, { key: 'Tab' })
         expect(onCommit).toHaveBeenCalledTimes(1)
      })

      it('commits a held arrow once, on release', () => {
         const { onCommit, square } = setup('#123457')
         for (let repeat = 0; repeat < 4; repeat++) fireEvent.keyDown(square, { key: 'ArrowRight' })
         expect(onCommit).not.toHaveBeenCalled()
         fireEvent.keyUp(square, { key: 'ArrowRight' })
         expect(onCommit).toHaveBeenCalledTimes(1)
      })

      it('commits on key-up for a channel slider', () => {
         const { onCommit } = setup('#123457')
         fireEvent.click(screen.getByRole('tab', { name: 'rgb' }))
         const red = screen.getByRole('slider', { name: 'Red' })
         fireEvent.keyUp(red, { key: 'Tab' })
         expect(onCommit).not.toHaveBeenCalled()
         fireEvent.keyDown(red, { key: 'ArrowRight' })
         fireEvent.keyUp(red, { key: 'ArrowRight' })
         expect(onCommit).toHaveBeenCalledTimes(1)
         expect(onCommit).toHaveBeenLastCalledWith(expect.any(String), 'slider')
         fireEvent.blur(red)
         expect(onCommit).toHaveBeenCalledTimes(1)
      })

      it('commits on key-up for the hue bar', () => {
         const { onCommit } = setup('#123457')
         const hue = screen.getByRole('slider', { name: 'Hue' })
         fireEvent.keyDown(hue, { key: 'ArrowRight' })
         fireEvent.keyUp(hue, { key: 'ArrowRight' })
         expect(onCommit).toHaveBeenCalledTimes(1)
         expect(onCommit).toHaveBeenLastCalledWith(expect.any(String), 'slider')
         fireEvent.blur(hue)
         expect(onCommit).toHaveBeenCalledTimes(1)
      })

      it('commits on key-up for the opacity bar', () => {
         const { onCommit } = setup('#123457ff', true)
         const opacity = screen.getByRole('slider', { name: 'Opacity' })
         fireEvent.keyDown(opacity, { key: 'ArrowLeft' })
         fireEvent.keyUp(opacity, { key: 'ArrowLeft' })
         expect(onCommit).toHaveBeenCalledTimes(1)
         expect(onCommit).toHaveBeenLastCalledWith(expect.any(String), 'slider')
         fireEvent.blur(opacity)
         expect(onCommit).toHaveBeenCalledTimes(1)
      })
   })
})

describe('ColorPicker — labels', () => {
   // A complete table typed against the public export: a missing key fails typecheck.
   const FRENCH: ColorPickerLabels = {
      saturationBrightness: 'Saturation et luminosite',
      saturationBrightnessValue: (saturation, brightness) => `Saturation ${saturation} %, luminosite ${brightness} %`,
      hue: 'Teinte',
      opacity: 'Opacite',
      colorFormat: 'Format de couleur',
      hexInput: 'Couleur hexadecimale',
      pickFromScreen: "Choisir une couleur a l'ecran",
      copyHex: "Copier l'hexadecimal",
      copied: 'Copie',
      red: 'Rouge',
      green: 'Vert',
      blue: 'Bleu',
      saturation: 'Saturation FR',
      lightness: 'Luminosite',
      cyan: 'Cyan FR',
      magenta: 'Magenta FR',
      yellow: 'Jaune',
      black: 'Noir',
   }

   const ENGLISH_NAMES = [
      'Saturation and brightness', 'Hue', 'Opacity', 'Color format', 'Hex color',
      'Pick a color from the screen', 'Copy hex', 'Copied',
      'Red', 'Green', 'Blue', 'Saturation', 'Lightness', 'Cyan', 'Magenta', 'Yellow', 'Black',
   ]
   const noEnglishNames = () => {
      for (const name of ENGLISH_NAMES) expect(screen.queryByLabelText(name)).toBeNull()
   }

   // Both the slider and the number box of a channel row carry its name.
   const expectChannels = (names: string[]) => {
      for (const name of names) {
         expect(screen.getByRole('slider', { name })).toBeTruthy()
         expect(screen.getByRole('textbox', { name })).toBeTruthy()
      }
   }

   function stubClipboard() {
      const writeText = vi.fn().mockResolvedValue(undefined)
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
   }

   it('keeps today\'s English names, and names the hex field, without labels', async () => {
      class FakeEyeDropper { open() { return Promise.resolve({ sRGBHex: '#00ff00' }) } }
      window.EyeDropper = FakeEyeDropper
      stubClipboard()
      render(<ColorPicker value="#f97316" onChange={() => {}} alpha />)
      const square = screen.getByRole('slider', { name: 'Saturation and brightness' })
      expect(square.getAttribute('aria-valuetext')).toMatch(/^Saturation \d+%, brightness \d+%$/)
      expect(screen.getByRole('slider', { name: 'Hue' })).toBeTruthy()
      expect(screen.getByRole('slider', { name: 'Opacity' })).toBeTruthy()
      expect(screen.getByRole('tablist', { name: 'Color format' })).toBeTruthy()
      expect(screen.getByRole('textbox', { name: 'Hex color' })).toBeTruthy()
      expect(await screen.findByRole('button', { name: 'Pick a color from the screen' })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Copy hex' }))
      expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy()

      fireEvent.click(screen.getByRole('tab', { name: 'rgb' }))
      expectChannels(['Red', 'Green', 'Blue'])
      fireEvent.click(screen.getByRole('tab', { name: 'hsl' }))
      expectChannels(['Saturation', 'Lightness'])
      fireEvent.click(screen.getByRole('tab', { name: 'cmyk' }))
      expectChannels(['Cyan', 'Magenta', 'Yellow', 'Black'])
      delete window.EyeDropper
   })

   it('announces every control in the supplied language and no English name remains', async () => {
      class FakeEyeDropper { open() { return Promise.resolve({ sRGBHex: '#00ff00' }) } }
      window.EyeDropper = FakeEyeDropper
      stubClipboard()
      render(<ColorPicker value="#f97316" onChange={() => {}} alpha labels={FRENCH} />)
      const square = screen.getByRole('slider', { name: FRENCH.saturationBrightness })
      expect(square.getAttribute('aria-valuetext')).toMatch(/^Saturation \d+ %, luminosite \d+ %$/)
      expect(screen.getByRole('slider', { name: FRENCH.hue })).toBeTruthy()
      expect(screen.getByRole('slider', { name: FRENCH.opacity })).toBeTruthy()
      expect(screen.getByRole('tablist', { name: FRENCH.colorFormat })).toBeTruthy()
      expect(screen.getByRole('textbox', { name: FRENCH.hexInput })).toBeTruthy()
      expect(await screen.findByRole('button', { name: FRENCH.pickFromScreen })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: FRENCH.copyHex }))
      expect(await screen.findByRole('button', { name: FRENCH.copied })).toBeTruthy()
      noEnglishNames()

      fireEvent.click(screen.getByRole('tab', { name: 'rgb' }))
      expectChannels([FRENCH.red, FRENCH.green, FRENCH.blue])
      noEnglishNames()
      fireEvent.click(screen.getByRole('tab', { name: 'hsl' }))
      expectChannels([FRENCH.saturation, FRENCH.lightness])
      noEnglishNames()
      fireEvent.click(screen.getByRole('tab', { name: 'cmyk' }))
      expectChannels([FRENCH.cyan, FRENCH.magenta, FRENCH.yellow, FRENCH.black])
      noEnglishNames()
      delete window.EyeDropper
   })

   it('overrides only the entries supplied', () => {
      render(<ColorPicker value="#f97316" onChange={() => {}} labels={{ red: 'Rouge' }} />)
      fireEvent.click(screen.getByRole('tab', { name: 'rgb' }))
      expectChannels(['Rouge', 'Green', 'Blue'])
      expect(screen.queryByLabelText('Red')).toBeNull()
      expect(screen.getByRole('slider', { name: 'Hue' })).toBeTruthy()
      expect(screen.getByRole('tablist', { name: 'Color format' })).toBeTruthy()
   })

   it('falls back to English for an entry set to undefined', () => {
      render(<ColorPicker value="#f97316" onChange={() => {}} labels={{ hue: undefined }} />)
      expect(screen.getByRole('slider', { name: 'Hue' })).toBeTruthy()
   })

   it('names the hue bar and the HSL hue channel from the same entry', () => {
      render(<ColorPicker value="#f97316" onChange={() => {}} labels={{ hue: 'Teinte' }} />)
      fireEvent.click(screen.getByRole('tab', { name: 'hsl' }))
      // Hue bar plus the HSL channel slider, and the channel's number box.
      expect(screen.getAllByRole('slider', { name: 'Teinte' }).length).toBe(2)
      expect(screen.getByRole('textbox', { name: 'Teinte' })).toBeTruthy()
      expect(screen.queryByLabelText('Hue')).toBeNull()
   })
})

describe('ColorPicker — channel letters are themable', () => {
   const modes = [
      { tab: 'rgb', letters: ['R', 'G', 'B'] },
      { tab: 'hsl', letters: ['H', 'S', 'L'] },
      { tab: 'cmyk', letters: ['C', 'M', 'Y', 'K'] }
   ]

   for (const { tab, letters } of modes) {
      it(`gives every ${tab} letter a modifier class, no inline color, and hides it from assistive tech`, () => {
         const { container } = render(<ColorPicker value="#f97316" onChange={() => {}} />)
         fireEvent.click(screen.getByRole('tab', { name: tab }))
         const labels = Array.from(container.querySelectorAll<HTMLElement>('.pqc-channel-label'))
         expect(labels.map(label => label.textContent)).toEqual(letters)
         for (const label of labels) {
            expect(label.classList.contains(`pqc-channel-label--${label.textContent!.toLowerCase()}`)).toBe(true)
            expect(label.style.color).toBe('')
            expect(label.getAttribute('style')).toBeNull()
            expect(label.getAttribute('aria-hidden')).toBe('true')
         }
      })
   }
})

describe('ColorPicker - no color (value null)', () => {
   type Options = { alpha?: boolean; swatches?: string[]; recentColors?: string[]; labels?: Partial<ColorPickerLabels> }

   // Controlled host with spies; `set` is the app changing the value on its own.
   function setup(initial: string | null, options: Options = {}) {
      const onChange = vi.fn()
      const onCommit = vi.fn()
      let setValue: (value: string | null) => void = () => {}
      function Host() {
         const [value, setter] = useState<string | null>(initial)
         useEffect(() => { setValue = setter }, [])
         return <ColorPicker {...options} value={value} onChange={hex => { onChange(hex); setter(hex) }} onColorCommitted={onCommit} />
      }
      const view = render(<Host />)
      return { onChange, onCommit, view, set: (value: string | null) => act(() => setValue(value)) }
   }

   function prepareTrack(element: HTMLElement) {
      element.setPointerCapture = vi.fn()
      element.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 }) as DOMRect
   }

   const square = () => screen.getByRole('slider', { name: 'Saturation and brightness' })
   const hexField = () => screen.getByRole('textbox', { name: 'Hex color' }) as HTMLInputElement
   const numberBox = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement
   const openTab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }))
   const press = (element: HTMLElement, key: string) => {
      fireEvent.keyDown(element, { key })
      fireEvent.keyUp(element, { key })
      fireEvent.blur(element)
   }

   const expectOnce = ({ onChange, onCommit }: ReturnType<typeof setup>, hex: string, source: string) => {
      expect(onChange.mock.calls).toEqual([[hex]])
      expect(onCommit.mock.calls).toEqual([[hex, source]])
   }

   describe('display', () => {
      it('mounts blank, announces "No color" on every slider and calls nothing back', () => {
         const { onChange, onCommit, view } = setup(null, { alpha: true })
         const root = view.container.querySelector('.pqc-root') as HTMLElement
         expect(root.classList.contains('pqc-root--empty')).toBe(true)
         expect(hexField().value).toBe('')
         expect(view.container.querySelector('.pqc-hex-opacity')?.textContent).toBe('')
         expect(view.container.querySelector('.pqc-hex-swatch-slash')).toBeTruthy()
         expect(view.container.querySelector('.pqc-hex-swatch-fill')).toBeNull()

         for (const [tab, count] of [['rgb', 3], ['hsl', 3], ['cmyk', 4]] as const) {
            openTab(tab)
            const sliders = screen.getAllByRole('slider')
            expect(sliders).toHaveLength(3 + count)
            for (const slider of sliders) expect(slider.getAttribute('aria-valuetext')).toBe('No color')
            const boxes = screen.getAllByRole('textbox') as HTMLInputElement[]
            expect(boxes.map(box => box.value)).toEqual(Array(count).fill(''))
         }
         expect(onChange).not.toHaveBeenCalled()
         expect(onCommit).not.toHaveBeenCalled()
      })

      it('shows the color again, with no value text on channel sliders, once one is set', () => {
         const { view, set } = setup(null)
         set('#112233')
         expect(view.container.querySelector('.pqc-root--empty')).toBeNull()
         expect(view.container.querySelector('.pqc-hex-swatch-fill')).toBeTruthy()
         expect(hexField().value).toBe('112233')
         openTab('rgb')
         expect(screen.getByRole('slider', { name: 'Red' }).getAttribute('aria-valuetext')).toBeNull()
         expect(numberBox('Red').value).toBe('17')
      })

      it('selects no swatch or recent, not even the held color', () => {
         const { view, set } = setup('#112233', { swatches: ['#112233'], recentColors: ['#112233'] })
         expect(view.container.querySelectorAll('[aria-current]')).toHaveLength(2)
         set(null)
         expect(view.container.querySelectorAll('[aria-current]')).toHaveLength(0)
      })

      it('keeps the copy button focusable but inert', () => {
         const writeText = vi.fn().mockResolvedValue(undefined)
         Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
         const { set } = setup(null)
         const copy = screen.getByRole('button', { name: 'Copy hex' }) as HTMLButtonElement
         expect(copy.getAttribute('aria-disabled')).toBe('true')
         expect(copy.disabled).toBe(false)
         fireEvent.click(copy)
         expect(writeText).not.toHaveBeenCalled()
         set('#112233')
         expect(copy.getAttribute('aria-disabled')).toBeNull()
      })

      it('translates the value text, and a full table without the new entries falls back to English', () => {
         const { view } = setup(null, { labels: { noColor: 'Aucune couleur' } })
         expect(square().getAttribute('aria-valuetext')).toBe('Aucune couleur')
         view.unmount()

         const full: ColorPickerLabels = {
            saturationBrightness: 'SV', saturationBrightnessValue: (saturation, brightness) => `${saturation} ${brightness}`,
            hue: 'Hue', opacity: 'Opacity', colorFormat: 'Format', hexInput: 'Hex', pickFromScreen: 'Pick', copyHex: 'Copy',
            copied: 'Copied', red: 'Red', green: 'Green', blue: 'Blue', saturation: 'Saturation', lightness: 'Lightness',
            cyan: 'Cyan', magenta: 'Magenta', yellow: 'Yellow', black: 'Black',
         }
         render(<ColorPicker value={null} onChange={() => {}} labels={full} />)
         expect(screen.getByRole('slider', { name: 'SV' }).getAttribute('aria-valuetext')).toBe('No color')
      })
   })

   describe('app-driven transitions', () => {
      it('shows A after A -> null -> A, and B after A -> null -> B, without calling back', () => {
         const { onChange, onCommit, set } = setup('#112233')
         openTab('rgb')
         set(null)
         expect(numberBox('Red').value).toBe('')
         set('#112233')
         expect(numberBox('Red').value).toBe('17')
         openTab('hex')
         expect(hexField().value).toBe('112233')
         set(null)
         expect(hexField().value).toBe('')
         set('#445566')
         expect(hexField().value).toBe('445566')
         expect(onChange).not.toHaveBeenCalled()
         expect(onCommit).not.toHaveBeenCalled()
      })

      it('restores the opacity of an emitted color set again after null', () => {
         const { onChange, set } = setup('#ff0000ff', { alpha: true })
         const opacity = screen.getByRole('slider', { name: 'Opacity' })
         press(opacity, 'Home')
         expect(onChange).toHaveBeenLastCalledWith('#ff000000')
         set(null)
         set('#ff000000')
         expect(opacity.getAttribute('aria-valuenow')).toBe('0')
      })

      it('does not commit on pointer-up when the app clears mid-drag', () => {
         const { onChange, onCommit, set } = setup('#112233')
         const hue = screen.getByRole('slider', { name: 'Hue' })
         prepareTrack(hue)
         fireEvent.pointerDown(hue, { clientX: 50, buttons: 1 })
         expect(onChange).toHaveBeenCalledTimes(1)
         set(null)
         fireEvent.pointerUp(hue)
         fireEvent.blur(hue)
         expect(onCommit).not.toHaveBeenCalled()
      })

      it('drops the typed hex when the app clears while the field is focused', () => {
         const { onChange, onCommit, set } = setup('#112233')
         fireEvent.focus(hexField())
         fireEvent.change(hexField(), { target: { value: '445566' } })
         expect(onChange).toHaveBeenCalledTimes(1)
         set(null)
         expect(hexField().value).toBe('')
         fireEvent.blur(hexField())
         expect(onChange).toHaveBeenCalledTimes(1)
         expect(onCommit).not.toHaveBeenCalled()
      })

      it('stays silent when focus passes through empty fields and sliders', () => {
         const { onChange, onCommit } = setup(null, { alpha: true })
         const visit = () => {
            for (const element of [...screen.getAllByRole('slider'), ...screen.getAllByRole('textbox')]) {
               fireEvent.focus(element)
               fireEvent.keyUp(element, { key: 'Tab' })
               fireEvent.blur(element)
            }
         }
         for (const tab of ['hex', 'rgb', 'hsl', 'cmyk']) { openTab(tab); visit() }
         expect(onChange).not.toHaveBeenCalled()
         expect(onCommit).not.toHaveBeenCalled()
      })

      it('stays empty when the parent ignores the edit', () => {
         render(<ColorPicker value={null} onChange={() => {}} />)
         fireEvent.change(hexField(), { target: { value: '112233' } })
         fireEvent.blur(hexField())
         expect(hexField().value).toBe('')
         expect(square().getAttribute('aria-valuetext')).toBe('No color')
      })
   })

   describe('first edit emits once and commits once', () => {
      it('square, by key', () => {
         const host = setup(null)
         press(square(), 'Home')
         expectOnce(host, '#fafafa', 'slider')
      })

      it('square, by pointer', () => {
         const host = setup(null)
         prepareTrack(square())
         fireEvent.pointerDown(square(), { clientX: 0, clientY: 100, buttons: 1 })
         fireEvent.pointerUp(square())
         fireEvent.blur(square())
         expectOnce(host, '#000000', 'slider')
      })

      it('hue bar, from the held saturation and brightness', () => {
         const host = setup('#ff0000')
         host.set(null)
         const hue = screen.getByRole('slider', { name: 'Hue' })
         prepareTrack(hue)
         fireEvent.pointerDown(hue, { clientX: 50, buttons: 1 })
         fireEvent.pointerUp(hue)
         expectOnce(host, '#00ffff', 'slider')
      })

      it('opacity bar', () => {
         const host = setup(null, { alpha: true })
         press(screen.getByRole('slider', { name: 'Opacity' }), 'Home')
         expectOnce(host, '#f9731600', 'slider')
      })

      it('channel slider, by key', () => {
         const host = setup(null)
         openTab('rgb')
         press(screen.getByRole('slider', { name: 'Red' }), 'ArrowRight')
         expectOnce(host, '#fa7316', 'slider')
      })

      it('number box, taking the other channels from the held color', () => {
         const host = setup(null)
         openTab('rgb')
         setChannel('Red', '10')
         fireEvent.blur(numberBox('Red'))
         expectOnce(host, '#0a7316', 'input')
         expect(numberBox('Green').value).toBe('115')
      })

      it('hex field, shorthand on blur', () => {
         const host = setup(null)
         fireEvent.focus(hexField())
         fireEvent.change(hexField(), { target: { value: 'f80' } })
         expect(host.onChange).not.toHaveBeenCalled()
         fireEvent.blur(hexField())
         expectOnce(host, '#ff8800', 'input')
         expect(hexField().value).toBe('ff8800')
      })

      it('swatch and recent, the held color included', () => {
         for (const [row, source] of [['swatches', 'swatch'], ['recentColors', 'recent']] as const) {
            const host = setup(null, { [row]: ['#f97316'] })
            fireEvent.click(screen.getByRole('button', { name: '#f97316' }))
            expectOnce(host, '#f97316', source)
            host.view.unmount()
         }
      })

      it('eyedropper, fully opaque', async () => {
         class FakeEyeDropper { open() { return Promise.resolve({ sRGBHex: '#00ff00' }) } }
         window.EyeDropper = FakeEyeDropper
         const host = setup('#ff000000', { alpha: true })
         host.set(null)
         fireEvent.click(await screen.findByLabelText('Pick a color from the screen'))
         await waitFor(() => expect(host.onCommit).toHaveBeenCalled())
         expectOnce(host, '#00ff00ff', 'eyedropper')
         delete window.EyeDropper
      })
   })

   describe('first edit equal to the held color still applies', () => {
      it('typed channel number, in every channel mode', () => {
         for (const [tab, name, value] of [['rgb', 'Red', '255'], ['hsl', 'Lightness', '50'], ['cmyk', 'Black', '0']]) {
            const host = setup('#ff0000')
            host.set(null)
            openTab(tab)
            setChannel(name, value)
            fireEvent.blur(numberBox(name))
            expectOnce(host, '#ff0000', 'input')
            expect(numberBox(name).value).toBe(value)
            host.view.unmount()
         }
      })

      it('channel slider key at its bound', () => {
         const host = setup('#ff0000')
         host.set(null)
         openTab('rgb')
         press(screen.getByRole('slider', { name: 'Red' }), 'End')
         expectOnce(host, '#ff0000', 'slider')
      })

      it('square keys at an axis bound', () => {
         for (const [held, key] of [['#ff0000', 'End'], ['#ff0000', 'ArrowRight'], ['#ff0000', 'ArrowUp'], ['#000000', 'ArrowRight'], ['#000000', 'ArrowDown']]) {
            const host = setup(held)
            host.set(null)
            press(square(), key)
            expectOnce(host, held, 'slider')
            host.view.unmount()
         }
      })

      it('the held color typed in the hex field', () => {
         const host = setup('#112233')
         host.set(null)
         fireEvent.focus(hexField())
         fireEvent.change(hexField(), { target: { value: '112233' } })
         expect(host.onChange.mock.calls).toEqual([['#112233']])
         expect(host.onCommit).not.toHaveBeenCalled()
         fireEvent.blur(hexField())
         expect(host.onChange).toHaveBeenLastCalledWith('#112233')
         expect(host.onCommit.mock.calls).toEqual([['#112233', 'input']])
         expect(hexField().value).toBe('112233')
      })
   })

   it('picks an opaque color after one cleared at 0% opacity', () => {
      const host = setup('#ff000000', { alpha: true })
      host.set(null)
      press(square(), 'End')
      expectOnce(host, '#ff0000ff', 'slider')
   })
})

describe('ColorPicker - clear button', () => {
   // The host answers a clear the way a real app does: it sets the value to null.
   function setup(initial: string | null, options: { respond?: boolean } = {}) {
      const { respond = true } = options
      const log: string[] = []
      const onChange = vi.fn()
      const onCommit = vi.fn()
      const onClear = vi.fn()
      function Host() {
         const [value, setValue] = useState<string | null>(initial)
         return (
            <ColorPicker
               value={value}
               onChange={hex => { log.push('change'); onChange(hex); setValue(hex) }}
               onColorCommitted={(hex, source) => { log.push('commit'); onCommit(hex, source) }}
               onClear={() => { log.push('clear'); onClear(); if (respond) setValue(null) }}
            />
         )
      }
      const view = render(<Host />)
      return { log, onChange, onCommit, onClear, view }
   }

   const clearButton = () => screen.getByRole('button', { name: 'Clear color' }) as HTMLButtonElement
   const hexField = () => screen.getByRole('textbox', { name: 'Hex color' }) as HTMLInputElement

   it('renders no button without onClear, and a null value still shows empty', () => {
      const { container } = render(<ColorPicker value={null} onChange={() => {}} />)
      expect(screen.queryByRole('button', { name: 'Clear color' })).toBeNull()
      expect(container.querySelector('.pqc-root--empty')).toBeTruthy()
   })

   it('keeps the tablist a direct child of the root without onClear', () => {
      const { container } = render(<ColorPicker value="#112233" onChange={() => {}} />)
      const tabList = screen.getByRole('tablist')
      expect(tabList.parentElement).toBe(container.querySelector('.pqc-root'))
      expect(container.querySelector('.pqc-tabs-row')).toBeNull()
   })

   it('puts the button after the tablist, named "Clear color", in every mode', () => {
      const { container } = render(<ColorPicker value="#112233" onChange={() => {}} onClear={() => {}} />)
      const tabList = screen.getByRole('tablist')
      expect(tabList.parentElement).toBe(container.querySelector('.pqc-tabs-row'))
      expect(tabList.nextElementSibling).toBe(clearButton())
      expect(tabList.contains(clearButton())).toBe(false)
      expect(container.querySelector('.pqc-hex-row')?.contains(clearButton())).toBe(false)
      expect(clearButton().getAttribute('aria-disabled')).toBeNull()
      for (const name of ['rgb', 'hsl', 'cmyk', 'hex']) {
         fireEvent.click(screen.getByRole('tab', { name }))
         expect(clearButton()).toBeTruthy()
      }
   })

   it('calls onClear once, with no onChange and no onColorCommitted', () => {
      const { onChange, onCommit, onClear, view } = setup('#112233')
      fireEvent.click(clearButton())
      expect(onClear).toHaveBeenCalledTimes(1)
      expect(onChange).not.toHaveBeenCalled()
      expect(onCommit).not.toHaveBeenCalled()
      expect(view.container.querySelector('.pqc-root--empty')).toBeTruthy()
   })

   it('keeps showing its color when the parent ignores onClear', () => {
      const { onClear, view } = setup('#112233', { respond: false })
      fireEvent.click(clearButton())
      expect(onClear).toHaveBeenCalledTimes(1)
      expect(view.container.querySelector('.pqc-root--empty')).toBeNull()
      expect(hexField().value).toBe('112233')
   })

   it('commits a pending hex edit first, then calls onClear', () => {
      const { log, onCommit, onClear } = setup('#112233')
      act(() => hexField().focus())
      fireEvent.change(hexField(), { target: { value: 'abc' } })
      expect(log).toEqual([])
      act(() => clearButton().focus())
      fireEvent.click(clearButton())
      expect(log).toEqual(['change', 'commit', 'clear'])
      expect(onCommit).toHaveBeenCalledWith('#aabbcc', 'input')
      expect(onClear).toHaveBeenCalledTimes(1)
   })

   it('keeps focus on the button after a clear', () => {
      setup('#112233')
      act(() => clearButton().focus())
      fireEvent.click(clearButton())
      expect(clearButton().getAttribute('aria-disabled')).toBe('true')
      expect(document.activeElement).toBe(clearButton())
   })

   it('is aria-disabled and inert while there is no color', () => {
      const { onClear } = setup(null)
      const button = clearButton()
      expect(button.getAttribute('aria-disabled')).toBe('true')
      expect(button.disabled).toBe(false)
      fireEvent.click(button)
      expect(onClear).not.toHaveBeenCalled()
   })

   it('translates the name with labels and stays English otherwise', () => {
      const { unmount } = render(<ColorPicker value="#112233" onChange={() => {}} onClear={() => {}} labels={{ clear: 'Effacer' }} />)
      expect(screen.getByRole('button', { name: 'Effacer' })).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'Clear color' })).toBeNull()
      unmount()
      render(<ColorPicker value="#112233" onChange={() => {}} onClear={() => {}} labels={{ red: 'Rouge' }} />)
      expect(clearButton()).toBeTruthy()
   })

   it('accepts a full translation typed ColorPickerLabels without the clear entry', () => {
      const full: ColorPickerLabels = {
         saturationBrightness: 'SV', saturationBrightnessValue: (saturation, brightness) => `${saturation} ${brightness}`,
         hue: 'Hue', opacity: 'Opacity', colorFormat: 'Format', hexInput: 'Hex', pickFromScreen: 'Pick', copyHex: 'Copy',
         copied: 'Copied', red: 'Red', green: 'Green', blue: 'Blue', saturation: 'Saturation', lightness: 'Lightness',
         cyan: 'Cyan', magenta: 'Magenta', yellow: 'Yellow', black: 'Black',
      }
      render(<ColorPicker value="#112233" onChange={() => {}} onClear={() => {}} labels={full} />)
      expect(clearButton()).toBeTruthy()
   })
})
