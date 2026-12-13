/**
 * What the error screen prints about a crash (Etap 12e), so a screenshot of it is enough to find
 * the cause: the error's own message, the page, the components it happened in, where in the
 * shipped scripts, and a short reference. Pure: the boundary (components/shared/ErrorBoundary.tsx)
 * gives it what it caught.
 *
 * Nothing here is secret: an error's message and the names of this app's own components and script
 * files. No address, no amount and nothing a person typed is added by this module.
 */

export interface CrashInput {
  /** What was thrown: usually an Error, but anything can be. */
  error: unknown
  /** React's component stack for the throw (`componentDidCatch`'s `errorInfo.componentStack`). */
  componentStack?: string | null
  /** The page it happened on (pathname only: a query can carry what a person typed). */
  path?: string | null
  /** When it was caught. */
  at?: Date | null
  /** The deployed commit, when the build knows it. */
  build?: string | null
}

export interface CrashReport {
  /** "TypeError: Cannot read properties of undefined (reading 'shares')", one line, capped. */
  message: string
  /** The innermost components, innermost first: ["BackingLines", "AgentsPageContent"]. */
  components: string[]
  /** The innermost script positions, innermost first: ["page-1a2b.js:1:5567"]. */
  frames: string[]
  /** Next's own digest for an error thrown on the server, else a short hash of the message and position. */
  ref: string
  /** The lines the screen prints under its buttons. */
  lines: string[]
  /** Everything, for `console.error`: the full message, stack and component stack. */
  logText: string
}

export const CRASH_MESSAGE_MAX = 200
export const CRASH_COMPONENTS_MAX = 5
export const CRASH_FRAMES_MAX = 3

/** What the screen says when the thrown value carries no message at all. */
export const CRASH_NO_MESSAGE = 'An error with no message'

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()
const capped = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

function textOf(value: unknown): string {
  try {
    if (typeof value === 'string') return value
    if (value === null || value === undefined) return ''
    if (typeof value === 'object' || typeof value === 'function') {
      const message = (value as { message?: unknown }).message
      if (typeof message === 'string') return message
      return JSON.stringify(value) ?? ''
    }
    return String(value)
  } catch {
    return ''
  }
}

function fieldOf(value: unknown, key: 'name' | 'stack' | 'digest'): string {
  try {
    const v = value !== null && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined
    return typeof v === 'string' ? v : ''
  } catch {
    return ''
  }
}

/**
 * The component names of a React component stack, innermost first. Chromium writes
 * "    at Name (https://…)", Safari and Firefox "Name@https://…" (and a bare "Suspense"); a development build may add
 * "(created by Parent)". Lines that name no component (a bare URL, "div") are skipped.
 */
export function componentsOf(componentStack: string | null | undefined, max = CRASH_COMPONENTS_MAX): string[] {
  const names: string[] = []
  for (const raw of (componentStack ?? '').split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const name = /^at\s+([^\s(]+)/.exec(line)?.[1] ?? /^([^@\s(]+)@/.exec(line)?.[1] ?? /^in\s+([^\s(]+)/.exec(line)?.[1] ?? /^([A-Z][\w.]*)$/.exec(line)?.[1]
    // A host element ("div"), an anonymous frame or a URL is not a component of ours.
    if (!name || /^[a-z]/.test(name) && !name.includes('.') || /[/:]/.test(name)) continue
    names.push(name)
    if (names.length >= max) break
  }
  return names
}

/**
 * The script positions of an error's stack, innermost first, as "file.js:line:column" (the file's
 * own name, without its folder or its `?dpl=` query), in Chromium's and Safari's stack formats.
 */
export function framesOf(stack: string | null | undefined, max = CRASH_FRAMES_MAX): string[] {
  const frames: string[] = []
  const position = /([A-Za-z0-9_.\-[\]%]+\.(?:m?js|tsx?))(?:\?[^:\s)]*)?:(\d+):(\d+)/
  for (const line of (stack ?? '').split('\n')) {
    const m = position.exec(line)
    if (!m) continue
    const frame = `${m[1]}:${m[2]}:${m[3]}`
    if (frames[frames.length - 1] !== frame) frames.push(frame)
    if (frames.length >= max) break
  }
  return frames
}

/** A short, stable reference for one crash: the same error at the same place gives the same one. */
export function crashRef(text: string): string {
  // FNV-1a, 32 bits: no crypto needed (and none available in every runtime this runs in).
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

const stamp = (at: Date) => {
  const t = at.getTime()
  return Number.isNaN(t) ? '' : `${at.toISOString().slice(0, 16).replace('T', ' ')} UTC`
}

/** Never throws: the error screen must not crash on the error it is reporting. */
export function crashReportOf(input: CrashInput): CrashReport {
  const name = fieldOf(input.error, 'name')
  const raw = oneLine(textOf(input.error))
  const named = raw ? (name && name !== 'Error' && !raw.startsWith(`${name}:`) ? `${name}: ${raw}` : raw) : (name || CRASH_NO_MESSAGE)
  const message = capped(named, CRASH_MESSAGE_MAX)
  const stack = fieldOf(input.error, 'stack')
  const components = componentsOf(input.componentStack)
  const frames = framesOf(stack)
  const digest = fieldOf(input.error, 'digest')
  const ref = digest || crashRef(`${named}|${frames[0] ?? ''}|${components[0] ?? ''}`)
  const path = (input.path ?? '').split(/[?#]/)[0]
  const when = input.at ? stamp(input.at) : ''
  const build = (input.build ?? '').slice(0, 7)
  const where = [path && `at ${path}`, when, build && `build ${build}`].filter(Boolean).join(' · ')
  const lines = [
    message,
    where,
    components.length ? `in ${components.join(' < ')}` : '',
    frames.length ? `stack ${frames.join(' < ')}` : '',
    `ref ${ref}`,
  ].filter(Boolean)
  const logText = [
    `[crash ${ref}] ${named}`,
    where,
    stack ? `stack:\n${stack}` : 'stack: none',
    input.componentStack ? `component stack:${input.componentStack.startsWith('\n') ? '' : '\n'}${input.componentStack}` : 'component stack: none',
  ].filter(Boolean).join('\n')
  return { message, components, frames, ref, lines, logText }
}
