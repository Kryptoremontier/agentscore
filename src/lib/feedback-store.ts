/**
 * Bug reports (Etap 20 A: "Report a bug"). Until then a report was written to `data/feedback.json` in the app's own
 * folder, which on Vercel is read-only, so none could be kept there. They are now in the Upstash store the counters use:
 * one key per report with its own expiry of 12 months, and one sorted set of their ids by the time they were sent.
 *
 * Kept of a report: what the person wrote, the name or address they chose to add, when, and whether it is done. Never
 * an IP address. At most `FEEDBACK_MAX` at a time: past it a new one is refused and the person is told, because
 * dropping an older one would lose it without a word.
 *
 * No store: `feedbackStore()` is null and the form says so before anybody writes (app/api/feedback/status).
 */

import { NextRequest, NextResponse } from 'next/server'
import { upstashCommandFromEnv, type UpstashCommand } from './snapshot-store'

export interface FeedbackEntry {
  id: string
  sender: string
  message: string
  createdAt: string
  resolved: boolean
}

export const FEEDBACK_KEEP_SECONDS = 365 * 86_400
export const FEEDBACK_MAX = 500
export const FEEDBACK_MESSAGE_MIN = 10
export const FEEDBACK_MESSAGE_MAX = 4_000
export const FEEDBACK_SENDER_MAX = 200
const DEV_ADMIN_TOKEN = 'dev-admin'

export class FeedbackStoreError extends Error {
  constructor(message: string, /** The store holds as many as it may. */ readonly full = false) {
    super(message)
    this.name = 'FeedbackStoreError'
  }
}

export interface FeedbackStore {
  add(entry: FeedbackEntry, now?: number): Promise<void>
  /** Newest first. */
  list(now?: number): Promise<FeedbackEntry[]>
  /** null = there is no such report (or it has left). Its expiry does not change. */
  resolve(id: string, resolved: boolean | null): Promise<FeedbackEntry | null>
}

const prefix = () => `agentscore:${process.env.NEXT_PUBLIC_NETWORK || 'testnet'}:feedback:v1`
const ID = /^\d{13}-[a-z0-9]{6,12}$/
const keyOf = (id: string) => `${prefix()}:${id}`
/** The form waits for the answer, so this may take a little longer than a counter. */
const WAIT_MS = 4_000

function entryOf(raw: unknown): FeedbackEntry | null {
  if (typeof raw !== 'string') return null
  try {
    const e = JSON.parse(raw) as FeedbackEntry
    return typeof e?.id === 'string' && typeof e.message === 'string' ? e : null
  } catch {
    return null
  }
}

/** The store over one Redis command. The tests run this very code on a small Redis of their own. */
export function feedbackStoreOn(call: UpstashCommand): FeedbackStore {
  const index = () => `${prefix()}:index`
  const dropOld = (now: number) => call(['ZREMRANGEBYSCORE', index(), '-inf', now - FEEDBACK_KEEP_SECONDS * 1000], WAIT_MS)
  return {
    add: async (entry, now = Date.now()) => {
      await dropOld(now)
      if (Number(await call(['ZCARD', index()], WAIT_MS)) >= FEEDBACK_MAX) throw new FeedbackStoreError('We hold as many reports as we can right now, so this one was not kept.', true)
      await call(['SET', keyOf(entry.id), JSON.stringify(entry), 'EX', FEEDBACK_KEEP_SECONDS], WAIT_MS)
      await call(['ZADD', index(), now, entry.id], WAIT_MS)
    },
    list: async (now = Date.now()) => {
      await dropOld(now)
      const ids = await call(['ZRANGE', index(), 0, -1, 'REV'], WAIT_MS)
      if (!Array.isArray(ids)) throw new FeedbackStoreError('The store’s answer could not be read.')
      if (ids.length === 0) return []
      const values = await call(['MGET', ...ids.map((id) => keyOf(String(id)))], WAIT_MS)
      if (!Array.isArray(values)) throw new FeedbackStoreError('The store’s answer could not be read.')
      return values.map(entryOf).filter((e): e is FeedbackEntry => e !== null)
    },
    resolve: async (id, resolved) => {
      if (!ID.test(id)) return null
      const had = entryOf(await call(['GET', keyOf(id)], WAIT_MS))
      if (!had) return null
      const next = { ...had, resolved: resolved ?? !had.resolved }
      // KEEPTTL: it still leaves 12 months after it was sent. XX: one that has just left is not written again.
      await call(['SET', keyOf(id), JSON.stringify(next), 'XX', 'KEEPTTL'], WAIT_MS)
      return next
    },
  }
}

let override: FeedbackStore | null | undefined
/** The configured store, or null: there is nowhere to keep a report. */
export function feedbackStore(): FeedbackStore | null {
  if (override !== undefined) return override
  const call = upstashCommandFromEnv()
  return call ? feedbackStoreOn(call) : null
}
/** Tests only. */
export function setFeedbackStoreForTests(store: FeedbackStore | null | undefined): void { override = store }

export const newFeedbackId = (now: number = Date.now()): string => `${now}-${Math.random().toString(36).slice(2, 10).padEnd(6, '0')}`

export function getConfiguredAdminToken(): string | null {
  const token = process.env.FEEDBACK_ADMIN_TOKEN?.trim()
  if (token) return token
  return process.env.NODE_ENV === 'production' ? null : DEV_ADMIN_TOKEN
}

export function requireFeedbackAdmin(req: NextRequest): NextResponse | null {
  const token = getConfiguredAdminToken()
  if (!token) {
    return NextResponse.json(
      { error: 'FEEDBACK_ADMIN_TOKEN is not configured.' },
      { status: 503 },
    )
  }

  if (req.headers.get('x-admin-token') !== token) {
    return NextResponse.json({ error: 'Invalid admin token.' }, { status: 401 })
  }

  return null
}

export function isJsonRequest(req: NextRequest): boolean {
  return req.headers.get('content-type')?.toLowerCase().includes('application/json') ?? false
}

export const NO_FEEDBACK_STORE = 'Reports have nowhere to be kept on this deployment.'
/** What went wrong, in words for a person; the store's own error goes to the log, never the report. */
export function feedbackFailure(error: unknown, doing: 'keep' | 'read'): NextResponse {
  if (error instanceof FeedbackStoreError) return NextResponse.json({ error: error.message }, { status: error.full ? 507 : 500 })
  console.warn(`[feedback] could not ${doing}:`, error instanceof Error ? error.message : error)
  return NextResponse.json({ error: doing === 'keep' ? 'The report could not be kept right now. Try again in a minute.' : 'The reports could not be read right now.' }, { status: 502 })
}
