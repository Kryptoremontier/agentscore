/**
 * One queue for everything asked of a registry (npm, PyPI, GitHub's records and files, OSV): at most
 * REGISTRY_LANES reads run at once in a server process, and each read's own time limit starts when
 * the read starts, not while it waits for its turn.
 *
 * Why (production, 2026-12-29, 16:10, 22:02 and 22:11 UTC): the home page asked about every package of
 * three repos in one moment. hermes-agent names 114 PyPI packages whose documents weigh 64 MB together;
 * read all at once they shared one processor and one line, every read's 6 s ran out in the same
 * instant, and each one logged an error of its own.
 *
 * A failed read says why in its error, and a run of reads says it once in the log: how many were read,
 * how many failed and what each registry did. Never which packages: an address can come from a
 * person's own pasted config.
 */

import { keepAlive } from './server-cache'

/** Reads running at once, per server process. */
export const REGISTRY_LANES = 8
/** A run is over when nothing has been read or waiting for this long; its one line is then written. */
export const RUN_QUIET_MS = 1_000

interface Run { reads: number; failed: Map<string, number>; startedAt: number }
interface Queue { running: number; waiting: Array<() => void>; run: Run | null; timer: ReturnType<typeof setTimeout> | null; close: (() => void) | null }

/** The process's queue, not a module instance's (`next dev` evaluates a module once per route). */
function queue(): Queue {
  const g = globalThis as { __agentscoreRegistryQueue?: Queue }
  return (g.__agentscoreRegistryQueue ??= { running: 0, waiting: [], run: null, timer: null, close: null })
}

/** The one line of a run, or null when every read of it answered. */
export function runLine(run: Pick<Run, 'reads' | 'failed'>): string | null {
  const total = Array.from(run.failed.values()).reduce((n, x) => n + x, 0)
  if (total === 0) return null
  const why = Array.from(run.failed.entries()).sort((a, b) => b[1] - a[1]).map(([reason, n]) => `${reason} (${n})`).join(', ')
  return `[registry] ${total} of ${run.reads} reads failed: ${why}`
}

function endRun(q: Queue): void {
  const line = q.run && runLine(q.run)
  q.run = null
  q.timer = null
  q.close?.()
  q.close = null
  if (line) console.warn(line)
}

/** Run `read` when a lane is free. Its error is passed on unchanged. */
export async function inRegistryQueue<T>(read: () => Promise<T>): Promise<T> {
  const q = queue()
  if (q.timer) {
    clearTimeout(q.timer)
    q.timer = null
  }
  if (!q.run) {
    q.run = { reads: 0, failed: new Map(), startedAt: Date.now() }
    // A serverless function can be stopped once its answer is sent: it stays until the line is written.
    keepAlive(new Promise<void>((done) => { q.close = done }))
  }
  const run = q.run
  run.reads++
  // A lane that is given up is handed to the first one waiting, so nobody new can step in between.
  if (q.running >= REGISTRY_LANES) await new Promise<void>((go) => q.waiting.push(go))
  else q.running++
  try {
    return await read()
  } catch (err) {
    const why = (err instanceof Error ? err.message : String(err)).slice(0, 80)
    run.failed.set(why, (run.failed.get(why) ?? 0) + 1)
    throw err
  } finally {
    const next = q.waiting.shift()
    if (next) next()
    else if (--q.running === 0) {
      q.timer = setTimeout(() => endRun(q), RUN_QUIET_MS)
      ;(q.timer as { unref?: () => void }).unref?.()
    }
  }
}

/** Our own time limit ran out (`AbortSignal.timeout`), whether before the answer or in the middle of its body. */
export const isTimeout = (err: unknown): boolean => {
  const e = err as { name?: unknown; cause?: unknown } | null
  return e?.name === 'TimeoutError' || (e?.cause as { name?: unknown } | undefined)?.name === 'TimeoutError'
}

/** `todo` through at most `lanes` of `task` at once, in order. */
export async function inLanes<T, R>(todo: readonly T[], lanes: number, task: (t: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(todo.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.min(lanes, todo.length) }, async () => {
    for (let i = next++; i < todo.length; i = next++) out[i] = await task(todo[i])
  }))
  return out
}

/** Tests only. */
export function resetRegistryQueueForTests(): void {
  const q = queue()
  if (q.timer) clearTimeout(q.timer)
  Object.assign(q, { running: 0, waiting: [], run: null, timer: null, close: null })
}
