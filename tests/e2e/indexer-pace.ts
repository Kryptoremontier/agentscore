/**
 * The pages' side of the harness's indexer queue (indexer-pacer.cjs): every GraphQL request a page
 * makes takes a ticket first, like the server's (indexer-pace-server.cjs). One budget for both —
 * the indexer counts them as one caller — and the pages' identical reads share one answer.
 */
import { createHash } from 'node:crypto'
import type { Page } from '@playwright/test'

const PACER = `http://127.0.0.1:${Number(process.env.SHOTS_PACER_PORT ?? 3199)}`

/** Waits for this request's turn. No pacer answering → the request goes as it always did. */
export async function indexerTicket(): Promise<void> {
  try {
    await fetch(`${PACER}/ticket?who=browser`, { signal: AbortSignal.timeout(90_000) })
  } catch { /* not paced */ }
}

/** The answer another page already got for this exact read in this run; null = read it yourself. */
async function memoGet(key: string): Promise<string | null> {
  try {
    const res = await fetch(`${PACER}/memo?key=${key}`, { signal: AbortSignal.timeout(20_000) })
    return res.status === 200 ? await res.text() : null
  } catch {
    return null
  }
}

function memoPut(key: string, body: string): void {
  fetch(`${PACER}/memo?key=${key}`, { method: 'POST', body, signal: AbortSignal.timeout(5_000) }).catch(() => undefined)
}

/**
 * Every indexer request of the page goes through the harness's one queue, and identical reads
 * share one answer for the run (indexer-pacer.cjs says why). Register it before the page loads. A
 * route a shot adds later runs first (Playwright's order): one that answers from the network
 * itself takes its own ticket (early-trust-standin.ts), and what it does not touch it hands on
 * with `route.fallback()`, so it is paced and shared here.
 */
export async function paceIndexer(page: Page): Promise<void> {
  await page.route('**/v1/graphql', async (route) => {
    const request = route.request()
    const sent = request.method() === 'POST' ? request.postData() : null
    // Reads only: anything that is not a plain query goes to the indexer as it is.
    const key = sent && !/\bmutation\b|\bsubscription\b/.test(sent) ? createHash('sha1').update(sent).digest('hex') : null
    if (key) {
      const kept = await memoGet(key)
      if (kept !== null) return route.fulfill({ status: 200, contentType: 'application/json', body: kept })
    }
    await indexerTicket()
    if (!key) return route.fallback()
    try {
      const response = await route.fetch()
      const body = await response.text()
      // Only a complete answer is shared; a failure is this page's alone, as the indexer gave it.
      if (response.status() === 200 && !/^\s*\{\s*"errors"/.test(body) && !/"errors"\s*:\s*\[/.test(body.slice(-400))) memoPut(key, body)
      await route.fulfill({ response, body })
    } catch {
      await route.abort('failed').catch(() => undefined)
    }
  })
}

export interface PacerStats { perMinuteLimit: number; queued?: number; tickets: number; waited: number; maxWaitMs: number; byWho: Record<string, number>; perMinute: Record<string, number>; byRead?: Record<string, number>; refunded?: number; memoHits?: number; memoMisses?: number; serverMemoHits?: number; serverMemoMisses?: number; sharedByRead?: Record<string, number> }

export async function pacerStats(): Promise<PacerStats | null> {
  try {
    return await (await fetch(`${PACER}/stats`, { signal: AbortSignal.timeout(2_000) })).json() as PacerStats
  } catch {
    return null
  }
}

/** Resolves when nothing is waiting in the queue (or after `capMs`): the warm-up's pace between pages. */
export async function indexerQueueEmpty(capMs = 90_000): Promise<void> {
  const until = Date.now() + capMs
  while (Date.now() < until) {
    const s = await pacerStats()
    if (!s || !s.queued) return
    await new Promise((r) => setTimeout(r, 500))
  }
}
