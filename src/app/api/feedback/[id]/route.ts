import { NextRequest, NextResponse } from 'next/server'
import { NO_FEEDBACK_STORE, feedbackFailure, feedbackStore, isJsonRequest, requireFeedbackAdmin } from '@/lib/feedback-store'

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authError = requireFeedbackAdmin(req)
  if (authError) return authError

  if (!isJsonRequest(req)) {
    return NextResponse.json(
      { error: 'Content-Type must be application/json.' },
      { status: 415 },
    )
  }

  const { id } = await params
  let body: { resolved?: unknown }
  try {
    body = await req.json() as { resolved?: unknown }
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const store = feedbackStore()
  if (!store) return NextResponse.json({ error: NO_FEEDBACK_STORE }, { status: 503 })
  try {
    const entry = await store.resolve(id, typeof body.resolved === 'boolean' ? body.resolved : null)
    return entry ? NextResponse.json(entry) : NextResponse.json({ error: 'Not found' }, { status: 404 })
  } catch (error) {
    return feedbackFailure(error, 'read')
  }
}
