import { type NextRequest } from 'next/server'
import { apiSuccess, apiError, corsOptions, withReadLedger, readFailedResponse } from '@/lib/api-helpers'
import { getAgentDetail, getCohortAgentDetail } from '@/lib/api-data'
import { NATIVE_AGENT_LABELS, cohortAgentLabels } from '@/lib/gate-labels'

async function handleGET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    if (!id) return apiError('Agent ID is required', 400)

    // The scored AgentScore corpus first, then the ERC-8004 cohort (e.g. Captain Dackie): an
    // attested agent is never a 404. A genuinely unknown id is; a failed read throws → 503 read_failed.
    const data = await getAgentDetail(id)
    // Etap 14c: kind and the declared category, after every older key (lib/gate-labels.ts).
    if (data) return apiSuccess({ ...data, ...NATIVE_AGENT_LABELS })
    const cohort = await getCohortAgentDetail(id)
    if (!cohort) return apiError('Agent not found', 404)
    return apiSuccess({ ...cohort, ...cohortAgentLabels(cohort) })
  } catch (error) {
    console.error('[API] /agents/:id error:', error)
    return readFailedResponse()
  }
}

export async function OPTIONS() {
  return corsOptions()
}

// One read ledger per request: meta.dataAgeSeconds (lib/server-cache.ts).
export const GET = withReadLedger(handleGET)
