/**
 * GitHub's limit for /admin/setup (Etap 16, run 1c), server only: is GITHUB_TOKEN set, and how many
 * requests are left. The numbers are the headers of one ordinary answer, about our own public
 * repository, and that request is counted like any other. `GET /rate_limit` costs nothing, but its
 * count is behind: on 2026-12-27 it said 4,994 of 5,000 left after dozens of reads. The token goes
 * to api.github.com and nowhere else; what comes back is a yes or no and three numbers.
 */

import type { SetupGithub } from './admin-setup'

const TIMEOUT_MS = 5_000
/** The call the map makes first for any repo, asked about our own. */
export const LIMIT_ASKED_OF = 'https://api.github.com/repos/Kryptoremontier/agentscore'

/** A header is a whole number, or it was not read. */
const whole = (header: string | null) => (header !== null && /^\d{1,12}$/.test(header) ? Number(header) : null)

export async function readGithubLimit(env: Record<string, string | undefined> = process.env, fetchImpl: typeof fetch = fetch): Promise<SetupGithub> {
  const token = env.GITHUB_TOKEN
  const set = Boolean(token)
  try {
    const res = await fetchImpl(LIMIT_ASKED_OF, {
      method: 'GET', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'agentscore-setup', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    })
    res.body?.cancel().catch(() => {})
    // 401: GitHub does not know this token (mistyped, expired or revoked).
    if (res.status === 401) return { set, limit: { status: set ? 'refused' : 'unread' } }
    // Any other answer carries the headers, a refusal too: that one says 0 left.
    const [limit, remaining, reset] = ['limit', 'remaining', 'reset'].map((name) => whole(res.headers.get(`x-ratelimit-${name}`)))
    if (limit === null || remaining === null || reset === null) return { set, limit: { status: 'unread' } }
    return { set, limit: { status: 'read', limit, remaining, resetsAt: new Date(reset * 1000).toISOString() } }
  } catch {
    return { set, limit: { status: 'unread' } }
  }
}
