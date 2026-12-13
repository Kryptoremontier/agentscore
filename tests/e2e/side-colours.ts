/**
 * Etap 12g: green and red mean only the two sides of a statement (Trust, Against) on agent and item
 * surfaces. Everything else there (backing, a score, a trend, a tab, a chart) is neutral.
 *
 * `greenOrRedOutsideSideWords` walks every drawn element under a root and reads what the browser
 * actually paints: the text colour (when the element holds text of its own), the background, the
 * visible borders, and an SVG's fill and stroke. A colour is green or red by its hue (green 80°–170°,
 * red 340°–15°), when it is saturated enough to read as a colour (saturation ≥ 0.35, lightness 0.2–0.85)
 * and not nearly transparent (alpha ≥ 0.12). The only places allowed one are inside an element marked
 * `data-side-word` (the words "Trust" and "Against", the two buttons that say them, the Trust / Against
 * choice in the dialog), and a tier chip (`data-tier-chip`: the owner kept Established green, 2026-12-13).
 * The answer lists what it found, so a failure names the element.
 */
import type { Locator, Page } from '@playwright/test'

export interface ColourHit {
  where: string
  prop: string
  colour: string
}

/** Runs in the page: every green or red outside the side words, under `root` (or the whole body). */
export async function greenOrRedOutsideSideWords(page: Page, root?: Locator): Promise<ColourHit[]> {
  const handle = root ? await root.elementHandle() : await page.$('body')
  if (!handle) return [{ where: 'root', prop: 'missing', colour: '' }]
  return handle.evaluate((rootEl) => {
    const hits: { where: string; prop: string; colour: string }[] = []
    const parse = (c: string): [number, number, number, number] | null => {
      const m = c.match(/rgba?\(([^)]+)\)/)
      if (!m) return null
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number)
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]
    }
    const greenOrRed = (c: string): boolean => {
      const v = parse(c)
      if (!v) return false
      const [r, g, b, a] = v
      if (a < 0.12) return false
      const R = r / 255, G = g / 255, B = b / 255
      const max = Math.max(R, G, B), min = Math.min(R, G, B)
      const l = (max + min) / 2
      if (max === min) return false
      const d = max - min
      const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
      if (s < 0.35 || l < 0.2 || l > 0.85) return false
      let h: number
      if (max === R) h = ((G - B) / d) % 6
      else if (max === G) h = (B - R) / d + 2
      else h = (R - G) / d + 4
      h = (h * 60 + 360) % 360
      return (h >= 80 && h <= 170) || h >= 340 || h <= 15
    }
    const describe = (el: Element): string => {
      const id = el.getAttribute('data-testid')
      const text = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)
      const cls = (el.getAttribute('class') ?? '').split(/\s+/).slice(0, 3).join('.')
      return `<${el.tagName.toLowerCase()}${id ? ` data-testid=${id}` : ''}${cls ? ` .${cls}` : ''}> "${text}"`
    }
    const ownText = (el: Element) => Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '')
    const all = [rootEl, ...Array.from(rootEl.querySelectorAll('*'))]
    for (const el of all) {
      if (el.closest('[data-side-word], [data-tier-chip]')) continue
      const box = (el as HTMLElement).getBoundingClientRect?.()
      if (!box || box.width === 0 || box.height === 0) continue
      const cs = getComputedStyle(el)
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue
      const check = (prop: string, value: string) => { if (greenOrRed(value)) hits.push({ where: describe(el), prop, colour: value }) }
      if (ownText(el)) check('color', cs.color)
      check('background-color', cs.backgroundColor)
      for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) {
        if (parseFloat(cs[`border${side}Width` as 'borderTopWidth']) > 0 && cs[`border${side}Style` as 'borderTopStyle'] !== 'none') {
          check(`border-${side.toLowerCase()}`, cs[`border${side}Color` as 'borderTopColor'])
        }
      }
      if (el instanceof SVGElement) {
        if (cs.fill && cs.fill !== 'none') check('fill', cs.fill)
        if (cs.stroke && cs.stroke !== 'none') check('stroke', cs.stroke)
      }
    }
    return hits
  })
}

/** Fails with the first hits named, when anything green or red is outside the side words. */
export async function onlySideWordsAreGreenOrRed(page: Page, root?: Locator, what = 'the page'): Promise<void> {
  const hits = await greenOrRedOutsideSideWords(page, root)
  if (hits.length > 0) {
    const list = hits.slice(0, 8).map((h) => `${h.where} ${h.prop} ${h.colour}`).join('\n  ')
    throw new Error(`${what}: ${hits.length} green or red outside the Trust / Against words:\n  ${list}`)
  }
}
