# react-piqua-color

**[▶ Try the live demo](https://altervayne.github.io/react-piqua-color/)**

A portable, fully controlled React color picker. It renders an SV (saturation/value)
square, a hue bar, segmented mode tabs, and labelled channel sliders for
**hex / rgb / hsl / cmyk**. All the color math and the sticky-hue behaviour that keeps
hue stable through degenerate colors (black, white, gray) are baked in.

Styling is fully self-contained via a single stylesheet driven by CSS custom
properties, **no Tailwind, no CSS framework required**. Drop it into any React app.

<p align="center">
  <img src="assets/preview-light.png" alt="react-piqua-color in light mode" width="320" />
  <img src="assets/preview-dark.png" alt="react-piqua-color in dark mode" width="320" />
</p>

## Features

- SV (saturation/value) square, hue bar, and an optional opacity bar
- `hex` / `rgb` / `hsl` / `cmyk` modes, with a sticky hue that survives black,
  white, and gray
- Opt-in alpha: 8-digit hex plus an opacity slider
- "Default colors" and "recents" rows, placeable above or below the picker; the
  swatch matching the current color is shown selected
- Eyedropper (where the browser supports it) and copy-to-clipboard
- Fully keyboard operable and screen-reader labelled
- CSS custom-property theming, a ready-made dark preset, and per-part class hooks
- Fully controlled, zero runtime dependencies, TypeScript types included

## Install

```bash
npm install react-piqua-color
```

`react` and `react-dom` (>=18) are peer dependencies.

## Usage

```tsx
import { useState } from 'react'
import { ColorPicker } from 'react-piqua-color'
import 'react-piqua-color/style.css'

const DEFAULT_SWATCHES = ['#f97316', '#ef4444', '#22c55e', '#3b82f6', '#a855f7', '#000000', '#ffffff']

function Example() {
   const [color, setColor] = useState('#f97316')

   // The consumer owns recents storage. The picker never stores, caps, or dedupes.
   const [recents, setRecents] = useState<string[]>([])

   return (
      <ColorPicker
         value={color}
         onChange={setColor}                 // live: fires during slider drag / hex typing
         swatches={DEFAULT_SWATCHES}
         recentColors={recents}
         onColorCommitted={committedColor => {
            // discrete commit: swatch click, hex completed, slider pointer-up.
            setRecents(previous => [committedColor, ...previous.filter(existing => existing !== committedColor)].slice(0, 12))
         }}
      />
   )
}
```

The component is **fully controlled**: it renders `value`, calls `onChange` on every
live edit, and never holds the "official" color itself. The `swatches` and
`recentColors` arrays are **display-only**: the picker renders a clickable square per
entry and calls `onChange` then `onColorCommitted` when one is clicked. It stores,
caps, dedupes, and persists **nothing**; that is entirely the consumer's job.
Whichever swatch or recent equals the current `value` is shown selected (matched
case-insensitively and shorthand-aware, respecting alpha when `alpha` is on).

## Props

| Prop               | Type                        | Required | Description                                                                                 |
| ------------------ | --------------------------- | -------- | ------------------------------------------------------------------------------------------- |
| `value`            | `string \| null`            | yes      | Current color as `#rrggbb`, or `#rrggbbaa` when `alpha` is on; `null` is no color. Fully controlled.|
| `onChange`         | `(hex: string) => void`     | yes      | Live change, fires continuously during slider drag and hex typing. Same width as `value`.    |
| `alpha`            | `boolean`                   | no       | Enable the opacity channel: adds an alpha slider and widens hex to 8 digits. Default `false`.|
| `onColorCommitted` | `(hex, source) => void`     | no       | Discrete commit; `source` says which interaction (see [Commit source](#commit-source)).      |
| `onClear`          | `() => void`                | no       | Shows a clear button next to the format tabs, in every mode; see [No color](#no-color).                              |
| `swatches`         | `string[]`                  | no       | "Default colors" row. Clickable display only; omit to hide the row.                         |
| `recentColors`     | `string[]`                  | no       | Recents row. Clickable display only; omit to hide the row.                                  |
| `swatchesLabel`    | `string`                    | no       | Label above the swatches row. Default `"Default colors"`.                                   |
| `recentLabel`      | `string`                    | no       | Label above the recents row. Default `"Recent"`.                                             |
| `swatchesPosition` | `'top' \| 'bottom'`         | no       | Place the swatches + recents block above or below the picker body. Default `'bottom'`.       |
| `className`        | `string`                    | no       | Appended to the root's class, alongside `pqc-root`.                                          |
| `style`            | `React.CSSProperties`       | no       | Merged onto the root's inline style, handy for setting `--pqc-*` tokens inline.              |
| `classNames`       | `ColorPickerClassNames`     | no       | Extra classes for individual parts (see [Part-level classes](#part-level-classes)).          |
| `labels`           | `Partial<ColorPickerLabels>`| no       | Accessible names, for translation (see [Localization](#localization)).                       |

## Commit source

`onColorCommitted` receives the source of the change as its second argument, so you
can react differently per interaction, for example closing a popover only when a
swatch is clicked:

```tsx
<ColorPicker
   value={color}
   onChange={setColor}
   onColorCommitted={(hex, source) => {
      addToRecents(hex)
      if (source === 'swatch') closePicker()
   }}
/>
```

`source` is one of:

| Value | Interaction |
| --- | --- |
| `'swatch'` | A click in the "Default colors" row |
| `'recent'` | A click in the recents row |
| `'input'` | A value typed into the hex field or a channel number box |
| `'slider'` | A drag or keypress on the SV square, hue / opacity bar, or a channel slider |
| `'eyedropper'` | A color picked with the screen eyedropper |

The `CommitSource` union type is exported for your handlers. A clear is not a commit
source: `onClear` is its own callback and `onColorCommitted` does not fire for it.

## No color

`value` accepts `null` for "no color". Pass `onClear` to add a clear button next
to the format tabs, shown in every mode:

```tsx
const [color, setColor] = useState<string | null>('#f97316')

<ColorPicker
   value={color}
   onChange={setColor}                  // always a real hex, never null
   onClear={() => setColor(null)}       // the button appears only when this is passed
/>
```

While `value` is `null` the picker shows an empty state: the hex field and number boxes
are blank, the preview shows a slash over the checkerboard, the SV square, opacity bar
and channel sliders hide their thumbs (the hue thumb stays), no swatch is selected, and
the copy and clear buttons are inert. Every control stays live, so any edit, swatch
click, or eyedropper pick sets a color again, starting from the last color the picker
held at full opacity.

The picker stays controlled. Pressing the button only calls `onClear`: it looks empty
when you pass `value={null}`, and a parent that ignores `onClear` keeps showing its
color. `onChange` always receives a real hex, and `onColorCommitted` does not fire for a
clear. Without `onClear` there is no button, though a `null` value still displays
empty.

If you wrap the picker and type your own prop as `ColorPickerProps['value']` while
treating it as a `string`, that type is now `string | null`: handle `null` there.

## Alpha / opacity

Off by default. Pass `alpha` to add an opacity slider below the hue bar and switch
the whole component to 8-digit hex:

```tsx
const [color, setColor] = useState('#f97316ff')

<ColorPicker alpha value={color} onChange={setColor} />
```

With `alpha` on, `value` and every callback are `#rrggbbaa` (a 6-digit `value` is
read as fully opaque). The slider reads and announces whole **percent** (0–100%),
while opacity is stored at full 8-bit precision, so an imported `#rrggbbaa`
round-trips losslessly. With `alpha` off, everything stays `#rrggbb` exactly as
before. Swatches may carry alpha too; the checkerboard shows through wherever a
color is translucent.

The hex field accepts 3- and 6-digit input (plus 4- and 8-digit when `alpha` is
on); shorthand like `f80` expands to `#ff8800` on blur. Output is always full
length.

Beside the hex field are a **copy** button and, where the browser supports the
[EyeDropper API](https://developer.mozilla.org/docs/Web/API/EyeDropper), an
**eyedropper** to pick a color from anywhere on screen. The eyedropper button is
feature-detected and simply absent where unsupported (e.g. Firefox).

## Accessibility

Every control is keyboard operable and labelled for assistive tech:

| Control | Keys |
| --- | --- |
| SV square | Arrow keys move saturation (←→) and brightness (↑↓); Shift for a ×10 step; Home / End set saturation to 0 / 100 |
| Hue bar, opacity bar, channel sliders | Arrows adjust by 1; Shift+Arrow / PageUp / PageDown by 10; Home / End jump to the ends |
| Mode tabs | Left / Right / Home / End move between `hex` / `rgb` / `hsl` / `cmyk` |

Sliders expose `role="slider"` with live `aria-valuetext` (percentages, degrees, or
"No color" while `value` is `null`),
the tabs are a proper `role="tablist"`, and the swatch rows are labelled groups.
Focus rings appear for keyboard users only. Continuous edits fire `onChange`; the
discrete `onColorCommitted` fires once when a control that was edited is released or
left (handy for a recents list); tabbing through a field without changing it fires
nothing. Accessible names can be translated with [`labels`](#localization).

## Localization

The names a screen reader announces are English by default. Pass `labels` to translate
them; any entry you leave out keeps its English default, and the `ColorPickerLabels`
type is exported so TypeScript can flag a missing entry in a full translation. The
names for the clear button (`clear`) and the empty slider value text (`noColor`) are
optional, so a full table written before they existed still compiles; add them to
translate those two:

```tsx
import { ColorPicker, type ColorPickerLabels } from 'react-piqua-color'

const fr: ColorPickerLabels = {
   saturationBrightness: 'Saturation et luminosite',
   saturationBrightnessValue: (s, b) => `Saturation ${s} %, luminosite ${b} %`,
   hue: 'Teinte', opacity: 'Opacite', colorFormat: 'Format de couleur',
   hexInput: 'Couleur hexadecimale', pickFromScreen: "Prendre une couleur a l'ecran",
   copyHex: "Copier l'hexadecimal", copied: 'Copie',
   red: 'Rouge', green: 'Vert', blue: 'Bleu',
   saturation: 'Saturation', lightness: 'Luminosite',
   cyan: 'Cyan', magenta: 'Magenta', yellow: 'Jaune', black: 'Noir',
   clear: 'Effacer la couleur', noColor: 'Aucune couleur',   // optional
}

<ColorPicker value={color} onChange={setColor} labels={fr} swatchesLabel="Couleurs" recentLabel="Recentes" />
```

`hue` names both the hue bar and the HSL hue channel, and `hexInput` names the hex field
(it had no name before). Visible text is not translated by `labels`: the mode tabs
(`hex`, `rgb`, `hsl`, `cmyk`), the channel letters, and the hex placeholders. The two swatch
row labels keep their own props.

## Theming

Import the stylesheet once (`import 'react-piqua-color/style.css'`). Every knob is a
CSS custom property with a sensible **light-mode default**. Override any `--pqc-*`
token **on the picker itself** (via the `className`/`style` props) **or on any
ancestor**. Both inherit correctly.

### Dark mode

A ready-made dark theme ships as the opt-in `pqc-dark` class. Put it on the picker:

```tsx
<ColorPicker className="pqc-dark" value={color} onChange={setColor} />
```

or on any ancestor. To follow the OS preference, opt in through your own media query:

```css
@media (prefers-color-scheme: dark) {
   .my-panel .pqc-root { /* re-declare the pqc-dark tokens, or add the class in JS */ }
}
```

Fine-tune by overriding individual tokens after the class, e.g.
`style={{ ['--pqc-accent']: '#3b82f6' }}`.

### Overridable variables

| Variable            | Default            | Purpose                                          |
| ------------------- | ------------------ | ------------------------------------------------ |
| `--pqc-surface`     | `#ffffff`          | Raised surface: the active mode tab.             |
| `--pqc-bg`          | `#f1f2f4`          | Recessed background: tab strip, hex field.       |
| `--pqc-text`        | `#1a1d21`          | Primary text.                                    |
| `--pqc-muted`       | `#6b7280`          | Secondary / muted text.                          |
| `--pqc-border`      | `#d4d7dd`          | Hairline borders.                                |
| `--pqc-accent`      | `#f97316`          | Accent: focus rings.                             |
| `--pqc-thumb-ring`  | `#ffffff`          | Border color of the circular thumbs.             |
| `--pqc-font-mono`   | system mono stack  | Monospace font used for values and labels.       |
| `--pqc-font-size`   | `0.75rem`          | Base text size.                                  |
| `--pqc-radius`      | `0.5rem`           | Corner radius for larger surfaces.               |
| `--pqc-radius-sm`   | `0.375rem`         | Corner radius for small surfaces.                |
| `--pqc-gap`         | `0.625rem`         | Vertical gap between the picker's sections.      |
| `--pqc-sv-height`   | `120px`            | Height of the SV (saturation/value) square.      |
| `--pqc-hue-height`  | `0.75rem`          | Thickness of the hue bar.                        |
| `--pqc-track-height`| `0.5rem`           | Thickness of the channel slider tracks.          |
| `--pqc-thumb-size`  | `0.875rem`         | Diameter of the thumbs (the hue thumb is +2px).  |
| `--pqc-swatch-size` | `1.25rem`          | Size of the swatch / recent squares.             |
| `--pqc-focus-width` | `2px`              | Width of the keyboard focus rings.               |
| `--pqc-checker`     | `#c9ccd1`          | Tint of the transparency checkerboard.           |
| `--pqc-label-r` ... | follows the theme  | Color of one channel letter (see the list below). |

The channel letters have one token each: `--pqc-label-r`, `-g`, `-b` (RGB),
`-h`, `-s`, `-l` (HSL) and `-c`, `-m`, `-y`, `-k` (CMYK). By default they follow
your theme: H, S, L and K use `--pqc-muted`, and R, G, B, C, M and Y mix their
hue with `--pqc-text`, so they darken on light themes and lighten on dark ones
without `pqc-dark`. The defaults meet a 4.5:1 contrast ratio on a white background
and on the `pqc-dark` surfaces. Set a token on the picker or an ancestor to pin a
letter to one color. Browsers without `color-mix` get fixed light-theme colors
(lighter ones under `pqc-dark`).

The hex field and the number boxes draw a focus ring in `--pqc-accent`, sized by
`--pqc-focus-width`.

Genuinely dynamic values (the live hue, thumb positions, per-channel slider
gradients, and swatch fills) reach the stylesheet as inline `--pqc-_*` custom
properties, so every visual property still lives in a stylesheet rule that your
`classNames` can override.

### Part-level classes

For structural tweaks beyond the tokens, `classNames` adds a class to an individual
part, alongside its built-in `pqc-*` class:

```tsx
<ColorPicker
   value={color}
   onChange={setColor}
   classNames={{ swatch: 'rounded-full', tabActive: 'my-active-tab' }}
/>
```

Keys: `svSquare`, `svThumb`, `hueBar`, `hueThumb`, `alphaBar`, `alphaThumb`,
`tabList`, `tab`, `tabActive` (added to the active tab, on top of `tab`), `slider`,
`sliderThumb`, `swatch`. Your class lands beside the built-in `pqc-*` class, so
give it enough specificity to win (or load it after the stylesheet).

## License

MIT
