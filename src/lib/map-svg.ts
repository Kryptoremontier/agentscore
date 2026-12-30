/**
 * The map in a README (Etap 16, run 2): GET /map/<owner>/<repo>.svg. One still-looking picture that
 * moves a little: the repo, "runs on N tools", and whether anybody has said if they work. Pure.
 *
 * - 760 x 200, no script, no font or image from outside, nothing a browser would fetch.
 * - Every text that comes from a repo is escaped, and tool names are not printed at all.
 * - The light on a tool somebody spoke about breathes (a CSS animation inside the picture, off with
 *   reduced motion). A picture that does not move is the same picture, finished.
 * - People are counted nowhere here: `worked` and `didnt` are how many of the tools have anybody for
 *   and anybody against, as the list's own read says (lib/map-data.ts), counted apart.
 */

import { MAP_COLORS, MAP_LINES } from './map-icons'
import { decodeCategory } from './item-category'
import { countedOf, drawnOf, groupOf, inMapOrder, type MapGroupId, type MapTool } from './map-tools'

export const SVG_WIDTH = 760
export const SVG_HEIGHT = 200
/** Dots drawn round the middle; the number in words is the whole count. */
export const SVG_DOTS_MAX = 16

/** Our CDN keeps a picture ten minutes and serves the kept one while it asks again; GitHub's image proxy and a browser, five. */
export const SVG_CACHE = 'public, max-age=300, s-maxage=600, stale-while-revalidate=86400'
/** A picture that says there is no map: asked for again soon. */
export const SVG_CACHE_NEUTRAL = 'public, max-age=60, s-maxage=60'

/** What one picture says. Small on purpose: this is all that is kept for a repo (lib/map-svg-store.ts). */
export interface SvgPicture {
  /** The repo's own name, as GitHub spells it. */
  name: string
  /** The headline number: what its main folder names, as on /map. */
  tools: number
  /** Of everything read: tools with anybody for, and with anybody against. null = who spoke could not be read. */
  spoken: { worked: number; didnt: number } | null
  /** The dots: [group, lit]. */
  dots: Array<[MapGroupId, 0 | 1]>
}

/** What a neutral picture says when there is no map to draw. */
export const SVG_WORDS = {
  footer: 'AgentScore, on Intuition',
  invite: 'Used one? Say if it worked',
  unreadSpoken: 'Couldn’t read who has spoken right now',
  noTools: 'names no tools in the files we read',
  unknown: { head: 'Not on the map yet', line: 'Open the map once to read this repo' },
  missing: { head: 'No public repo here', line: 'GitHub has nothing at this address' },
  unread: { head: 'Couldn’t read it right now', line: 'This does not mean it runs on nothing' },
  busy: { head: 'Many requests right now', line: 'The picture is back in a minute' },
} as const

export const svgRunsOn = (n: number) => (n === 0 ? SVG_WORDS.noTools : `runs on ${n === 1 ? '1 tool' : `${n} tools`}`)
/** "4 worked for someone, 1 didn’t": the two sides counted apart, each only when there is one. */
export function svgSpoken(spoken: SvgPicture['spoken']): string {
  if (!spoken) return SVG_WORDS.unreadSpoken
  const { worked, didnt } = spoken
  if (worked === 0 && didnt === 0) return SVG_WORDS.invite
  if (didnt === 0) return `${worked} worked for someone`
  if (worked === 0) return `${didnt} didn’t work for someone`
  return `${worked} worked for someone, ${didnt} didn’t`
}

/** What a repo's read makes of itself. */
export function pictureOf(name: string, tools: readonly MapTool[]): SvgPicture {
  const drawn = drawnOf(inMapOrder(tools), SVG_DOTS_MAX)
  return {
    name,
    tools: countedOf(tools).main,
    spoken: tools.some((t) => t.people === null) ? null : { worked: tools.filter((t) => t.people!.for > 0).length, didnt: tools.filter((t) => t.people!.against > 0).length },
    dots: drawn.map((t) => [groupOf(decodeCategory(t.category)), t.people && t.people.for + t.people.against > 0 ? 1 : 0]),
  }
}

/** Is this a picture as this build keeps it? What is in the store may be another build's, or not ours. */
export function isPicture(v: unknown): v is SvgPicture {
  const p = v as SvgPicture | null
  return !!p && typeof p.name === 'string' && p.name.length <= 200 && Number.isSafeInteger(p.tools) && p.tools >= 0
    && (p.spoken === null || (!!p.spoken && Number.isSafeInteger(p.spoken.worked) && Number.isSafeInteger(p.spoken.didnt)))
    && Array.isArray(p.dots) && p.dots.length <= SVG_DOTS_MAX && p.dots.every((d) => Array.isArray(d) && typeof d[0] === 'string' && d[0] in MAP_COLORS && (d[1] === 0 || d[1] === 1))
}

/** Every character that means something in XML, as a number, and no control or direction mark: nothing a repo is called can open a tag or an attribute, or turn our words around. */
export const escapeXml = (text: string): string => text.replace(/[^\x20-\x7E\u00A0-\uD7FF\uE000-\uFFFD]/g, '').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '').replace(/[&<>"'`=]/g, (c) => `&#${c.charCodeAt(0)};`)

const X = 560
const Y = 100
const n1 = (v: number) => (Math.round(v * 10) / 10).toString()
const STYLE = '<style>@keyframes b{0%,100%{opacity:.5}50%{opacity:1}}.l{animation:b 3s ease-in-out infinite}@media (prefers-reduced-motion:reduce){.l{animation:none}}</style>'
const DEFS = '<defs><radialGradient id="g"><stop offset="0" stop-color="#ffd27a"/><stop offset=".4" stop-color="#f5a524" stop-opacity=".45"/><stop offset="1" stop-color="#f5a524" stop-opacity="0"/></radialGradient></defs>'
const open = (label: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${SVG_WIDTH}" height="${SVG_HEIGHT}" viewBox="0 0 ${SVG_WIDTH} ${SVG_HEIGHT}" role="img" aria-label="${escapeXml(label)}" font-family="Inter,Segoe UI,Helvetica,Arial,sans-serif"><title>${escapeXml(label)}</title>`
const card = `<rect x=".5" y=".5" width="${SVG_WIDTH - 1}" height="${SVG_HEIGHT - 1}" rx="12" fill="#0b0b11" stroke="#2c2a33"/>`
const middle = `<circle cx="${X}" cy="${Y}" r="15" fill="#14110a" stroke="#f5a524" stroke-width="2"/><path d="m${X + 3} ${Y + 5} 5-5-5-5m-6 0-5 5 5 5" fill="none" stroke="#ffd27a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`
const footer = `<text x="28" y="172" fill="#8d8675" font-size="14">${SVG_WORDS.footer}</text>`

/** The name over the number: one line, or two smaller ones for a long name. Never cut. */
function nameLines(name: string): string {
  const safe = name.slice(0, 200)
  if (safe.length <= 34) return `<text x="28" y="60" fill="#ffd27a" font-size="19" font-weight="600">${escapeXml(safe)}</text>`
  const size = safe.length > 100 ? 9 : 12
  const per = Math.ceil(safe.length / 2)
  return [safe.slice(0, per), safe.slice(per)].map((l, i) => `<text x="28" y="${46 + i * 16}" fill="#ffd27a" font-size="${size}" font-weight="600">${escapeXml(l)}</text>`).join('')
}

export function mapSvg(p: SvgPicture): string {
  const m = p.dots.length
  const lit = p.dots.filter((d) => d[1]).length
  let lines = ''
  let dots = ''
  p.dots.forEach(([group, on], i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / m
    const k = m > 9 && i % 2 ? 0.62 : 1
    const [x, y] = [n1(X + Math.cos(a) * 150 * k), n1(Y + Math.sin(a) * 72 * k)]
    lines += `<path d="M${X} ${Y}L${x} ${y}" stroke="${on ? MAP_LINES.lit : '#6b6a66'}" stroke-width="${on ? 1.6 : 1}" opacity="${on ? '.7' : '.5'}"/>`
    if (on) dots += `<circle class="l" cx="${x}" cy="${y}" r="17" fill="url(#g)" style="animation-delay:${n1(i * 0.31)}s"/>`
    dots += `<circle cx="${x}" cy="${y}" r="${on ? 8 : 6.5}" fill="${MAP_COLORS[group]}" fill-opacity="${on ? 1 : '.45'}" stroke="${on ? '#ffd27a' : '#8d8675'}"/>`
  })
  const runs = svgRunsOn(p.tools)
  const said = p.tools === 0 ? '' : svgSpoken(p.spoken)
  return `${open(`${p.name} ${runs}${said ? `. ${said}` : ''}`)}${STYLE}${DEFS}${card}`
    + `<ellipse cx="${X}" cy="${Y}" rx="150" ry="95" fill="url(#g)" opacity="${n1(0.14 + 0.03 * Math.min(lit, 9))}"/>${lines}${dots}${middle}`
    + `${nameLines(p.name)}<text x="28" y="98" fill="#f4f1ea" font-size="${p.tools === 0 ? 20 : 28}" font-weight="700">${escapeXml(runs)}</text>`
    + `<text x="28" y="132" fill="#c9c4b8" font-size="18">${escapeXml(said)}</text>${footer}</svg>`
}

/** No map to draw: the same card, the middle alone and dark, and two plain lines. `name`: the repo as it was asked for, already parsed. */
export function neutralSvg(words: { head: string; line: string }, name: string | null): string {
  return `${open(`${name ? `${name}: ` : ''}${words.head}. ${words.line}`)}${card}<circle cx="${X}" cy="${Y}" r="15" fill="#14110a" stroke="#8d8675" stroke-width="2" stroke-dasharray="4 4"/>`
    + `${name ? nameLines(name) : ''}<text x="28" y="98" fill="#f4f1ea" font-size="24" font-weight="700">${escapeXml(words.head)}</text>`
    + `<text x="28" y="132" fill="#c9c4b8" font-size="18">${escapeXml(words.line)}</text>${footer}</svg>`
}
