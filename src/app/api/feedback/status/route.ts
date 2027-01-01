import { NextResponse } from 'next/server'
import { feedbackStore } from '@/lib/feedback-store'

/**
 * GET /api/feedback/status: is there anywhere to keep a report? The form asks when it opens, so a person is told
 * before they write and not after (Etap 20 A). It says whether a store is configured, and nothing else.
 */
export const dynamic = 'force-dynamic'

export function GET() {
  return NextResponse.json({ keeps: feedbackStore() !== null }, { headers: { 'Cache-Control': 'no-store' } })
}
