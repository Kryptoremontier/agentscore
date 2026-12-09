// AgentScore trust gate: ask before you add a tool, or pay or delegate to another agent. No dependencies.
// `what` is an address (github.com/owner/repo, npmjs.com/package/name, an MCP server URL) or an agent id.
// Your policy decides; "unknown" (or AgentScore unreachable) is a no. signal "none" = nobody has spoken yet.
type Policy = { minTier: 'trusted' | 'verified' } | { minPeople: number; area?: string; minAgeDays?: number; maxPeopleAgainst?: number }
type Gate = { decision: 'allow' | 'deny' | 'unknown'; reason: string; peopleVouching: number | null; peopleAgainst?: number | null
  signal?: 'trusted' | 'none' | 'unknown' | 'pending' | 'mixed' | 'against' | 'disputed'; summary?: string; sayUrl?: string | null; meta?: { dataAgeSeconds: number } }

export async function trustGate(what: string, policy: Policy = { minTier: 'trusted' },
  base = 'https://agentscore-gilt.vercel.app'): Promise<Gate> {
  const query = new URLSearchParams([['q', what], ...Object.entries(policy).map(([k, v]) => [k, String(v)])])
  try {
    const res = await fetch(`${base}/api/v1/gate?${query}`)
    const body = await res.json()
    if (res.ok && body?.data?.decision) return body.data
    return { decision: 'unknown', reason: body?.error ?? `AgentScore answered HTTP ${res.status}`, peopleVouching: null }
  } catch (err) {
    return { decision: 'unknown', reason: `AgentScore unreachable: ${err instanceof Error ? err.message : err}`, peopleVouching: null }
  }
}

// const ok = await trustGate('github.com/owner/repo', { minPeople: 1, maxPeopleAgainst: 0 })   // nobody may be against it
// if (ok.decision !== 'allow') return refuse(ok.reason)   // afterwards, hand your human ok.sayUrl
