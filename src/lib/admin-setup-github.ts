/**
 * GitHub's limit for /admin/setup (Etap 16, run 1c), server only: is GITHUB_TOKEN set, and how many
 * requests are left. One request to `GET /rate_limit`, which GitHub does not count. The token goes
 * to api.github.com and nowhere else; what comes back is a yes or no and three numbers.
 */

import type { SetupGithub } from './admin-setup'

const TIMEOUT_MS = 5_000

export async function readGithubLimit(env: Record<string, string | undefined> = process.env, fetchImpl: typeof fetch = fetch): Promise<SetupGithub> {
  const token = env.GITHUB_TOKEN
  const set = Boolean(token)
  try {
    const res = await fetchImpl('https://api.github.com/rate_limit', {
      method: 'GET', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'agentscore-setup', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    })
    if (res.status !== 200) {
      res.body?.cancel().catch(() => {})
      // 401: GitHub does not know this token (mistyped, expired or revoked).
      return { set, limit: { status: set && res.status === 401 ? 'refused' : 'unread' } }
    }
    const core = ((await res.json()) as { resources?: { core?: { limit?: unknown; remaining?: unknown; reset?: unknown } } })?.resources?.core
    const [limit, remaining, reset] = [core?.limit, core?.remaining, core?.reset]
    if (![limit, remaining, reset].every((n) => Number.isSafeInteger(n) && (n as number) >= 0)) return { set, limit: { status: 'unread' } }
    return { set, limit: { status: 'read', limit: limit as number, remaining: remaining as number, resetsAt: new Date((reset as number) * 1000).toISOString() } }
  } catch {
    return { set, limit: { status: 'unread' } }
  }
}
