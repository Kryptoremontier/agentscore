import { type NextRequest } from 'next/server'
import { apiSuccess, apiError, corsOptions, withReadLedger } from '@/lib/api-helpers'
import { getEvaluatorProfile } from '@/lib/api-data'
import { first100Field } from '@/lib/first-100'
import { getFirstHundred } from '@/lib/first-100-data'

async function handleGET(
  _request: NextRequest,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    const { address } = await params
    if (!address) return apiError('Address is required', 400)

    if (!/^0x[0-9a-fA-F]{40}$/.test(address)) {
      return apiError('Invalid Ethereum address format', 400)
    }

    const profile = await getEvaluatorProfile(address.toLowerCase())
    if (!profile) return apiError('Evaluator not found or has no positions', 404)

    // Etap 14h: the wallet's "First 100" mark, after every older key: its number, false, or null (not read).
    // Read beside the profile; nothing that scores or weighs an evaluator reads it.
    const first100 = first100Field(await getFirstHundred(), address)
    return apiSuccess({ ...profile, first100 })
  } catch (error) {
    console.error('[API] /evaluators/:address error:', error)
    return apiError('Internal server error', 500)
  }
}

export async function OPTIONS() {
  return corsOptions()
}

// One read ledger per request: meta.dataAgeSeconds (lib/server-cache.ts).
export const GET = withReadLedger(handleGET)
