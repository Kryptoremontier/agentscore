import { NextRequest, NextResponse } from 'next/server'
import {
  FEEDBACK_MESSAGE_MAX, FEEDBACK_MESSAGE_MIN, FEEDBACK_SENDER_MAX, NO_FEEDBACK_STORE,
  feedbackFailure, feedbackStore, isJsonRequest, newFeedbackId, requireFeedbackAdmin, type FeedbackEntry,
} from '@/lib/feedback-store'
import { clientIp, createRateLimiter } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

/** In this process's memory for a minute, to stop a flood. The address of the caller is never stored with a report. */
const limiter = createRateLimiter({ limit: 5, windowMs: 60_000 })

export async function GET(req: NextRequest) {
  const authError = requireFeedbackAdmin(req)
  if (authError) return authError

  const store = feedbackStore()
  if (!store) return NextResponse.json({ error: NO_FEEDBACK_STORE }, { status: 503 })
  try {
    return NextResponse.json(await store.list())
  } catch (error) {
    return feedbackFailure(error, 'read')
  }
}

export async function POST(req: NextRequest) {
  const store = feedbackStore()
  if (!store) return NextResponse.json({ error: NO_FEEDBACK_STORE }, { status: 503 })
  if (!limiter.take(clientIp(req.headers)).ok) return NextResponse.json({ error: 'That was many reports in one minute. Wait a minute and try again.' }, { status: 429 })
  if (!isJsonRequest(req)) {
    return NextResponse.json(
      { error: 'Content-Type must be application/json.' },
      { status: 415 },
    )
  }

  let body: { sender?: unknown; message?: unknown }
  try {
    body = await req.json() as { sender?: unknown; message?: unknown }
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const message = typeof body.message === 'string' ? body.message.trim() : ''
  if (message.length < FEEDBACK_MESSAGE_MIN) {
    return NextResponse.json(
      { error: `Message must be at least ${FEEDBACK_MESSAGE_MIN} characters.` },
      { status: 400 },
    )
  }
  if (message.length > FEEDBACK_MESSAGE_MAX) {
    return NextResponse.json(
      { error: `Message must be ${FEEDBACK_MESSAGE_MAX} characters or less.` },
      { status: 400 },
    )
  }

  const sender = typeof body.sender === 'string' ? body.sender.trim() : ''
  if (sender.length > FEEDBACK_SENDER_MAX) {
    return NextResponse.json(
      { error: `Sender must be ${FEEDBACK_SENDER_MAX} characters or less.` },
      { status: 400 },
    )
  }

  const entry: FeedbackEntry = {
    id: newFeedbackId(),
    sender: sender || 'Anonymous',
    message,
    createdAt: new Date().toISOString(),
    resolved: false,
  }

  try {
    await store.add(entry)
  } catch (error) {
    return feedbackFailure(error, 'keep')
  }

  return NextResponse.json(entry, { status: 201 })
}
