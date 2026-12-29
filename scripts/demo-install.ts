/**
 * Demo: an agent decides what to install (Etap 13; Etap 17 run B). `npm run demo:install`
 *
 * An agent is about to add three MCP servers, each an npm package its config names. Before each one
 * it asks AgentScore's MCP tool `should_i_trust` with the package's address, under one stated policy,
 * and prints the decision, what its registry warns about, what people have said, who they are and how
 * old the data is. Today's live data, whatever it says.
 * Nothing is installed, no address is fetched and nothing is sent anywhere but AgentScore.
 *
 * The three (Etap 17, run B): a name npm keeps with a security placeholder, a server its makers
 * archived, and one with no warning today.
 * `npm run demo:install -- --first-minute` asks under `minAgeDays: 0` (everyone counts from their
 * first minute) instead of the default 7 days.
 *
 * AGENTSCORE_URL (default the production deployment) picks the AgentScore server.
 * Self-contained (fetch only) so plain `node` runs it.
 */

const BASE = (process.env.AGENTSCORE_URL ?? 'https://agentscore-gilt.vercel.app').replace(/\/$/, '')
const FIRST_MINUTE = process.argv.includes('--first-minute')
const POLICY = FIRST_MINUTE ? { minPeople: 1, minAgeDays: 0 } : { minPeople: 1 }
const POLICY_WORDS = FIRST_MINUTE
  ? 'at least 1 person trusts it, counted from their first minute'
  : 'at least 1 person has trusted it for 7 days or more'

export const SERVERS = [
  'npmjs.com/package/crossenv',
  'npmjs.com/package/@modelcontextprotocol/server-github',
  'npmjs.com/package/@playwright/mcp',
]

type Person = { name: string | null; wallet: string; context: string; since: string | null; counts: boolean; countsFrom: string | null }
type Gate = {
  decision: 'allow' | 'deny' | 'unknown'
  reason: string
  summary: string
  signal: 'trusted' | 'none' | 'unknown'
  people: Person[]
  peopleMore: number
  sayUrl: string | null
  meta: { dataAgeSeconds: number; dataReadAt: string }
  /** Etap 17, run B: what its registry says. Absent on an AgentScore older than that. */
  warnings?: string[]
  facts?: { status: 'read' | 'partial' | 'unread' | 'none'; sources: string[]; unread: string[] }
}

/** One MCP tools/call over HTTP — what any agent framework sends. */
async function shouldITrust(address: string): Promise<Gate> {
  try {
    const res = await fetch(`${BASE}/api/mcp/mcp`, {
      method: 'POST',
      // X-AgentScore-Internal: this demo is ours — it is not counted as an outside gate call (stats gateCalls7d).
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'x-agentscore-internal': '1' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'should_i_trust', arguments: { address, ...POLICY } } }),
    })
    const raw = await res.text()
    const line = raw.split('\n').find((l) => l.startsWith('data:'))
    const rpc = JSON.parse(line ? line.slice(5) : raw)
    const text = rpc?.result?.content?.[0]?.text
    if (!res.ok || rpc?.result?.isError || typeof text !== 'string') throw new Error(text ?? rpc?.error?.message ?? `HTTP ${res.status}`)
    const gate = JSON.parse(text)
    // An answer without the fields this demo prints is not an answer it can act on.
    if (typeof gate?.signal !== 'string' || !Array.isArray(gate?.people)) throw new Error('the answer has no signal or people: is this AgentScore older than Etap 13?')
    return gate
  } catch (err) {
    // Fail closed, like the gate itself: no answer is not a yes.
    const why = err instanceof Error ? err.message : String(err)
    return { decision: 'unknown', reason: `No answer from AgentScore (${why}). Not a yes.`, summary: 'No answer from AgentScore.', signal: 'unknown', people: [], peopleMore: 0, sayUrl: null, meta: { dataAgeSeconds: 0, dataReadAt: '' } }
  }
}

const age = (s: number) => (s < 60 ? `${s} s ago` : s < 3600 ? `${Math.floor(s / 60)} min ago` : `${Math.floor(s / 3600)} h ago`)
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : null)
const short = (wallet: string) => `${wallet.slice(0, 6)}…${wallet.slice(-4)}`
const say = (line = '') => console.log(line)

function personLine(p: Person): string {
  const who = p.name ? `${p.name} (${short(p.wallet)})` : short(p.wallet)
  const since = day(p.since) ? `since ${day(p.since)}` : 'since an unknown date'
  const counts = p.counts ? 'counts' : day(p.countsFrom) ? `counts from ${day(p.countsFrom)}` : 'does not count yet'
  return `${who} · ${p.context} · ${since} · ${counts}`
}

/** What its registry says: every warning, or that these sources flagged nothing, or that they could not be read. Never "clean". */
function registryLines(gate: Gate): string[] {
  const facts = gate.facts
  if (!facts) return ['not in this answer']
  if (facts.status === 'none') return ['there is no registry to ask about this address']
  if (facts.status === 'unread') return ['could not be read, which is not "no warnings"']
  const from = facts.sources.length ? ` (${facts.sources.join(', ')})` : ''
  const missing = facts.unread.length ? [`could not read: ${facts.unread.join(', ')}`] : []
  const warnings = gate.warnings ?? []
  return warnings.length ? [...warnings, ...missing] : [`no warning${from}. That is not safety: these sources flagged nothing.`, ...missing]
}

async function main() {
  say('AgentScore: an agent decides what to install')
  say()
  say('An agent is about to add three MCP servers from npm. Before each one it asks AgentScore: should I trust this?')
  say(`Its policy: ${POLICY_WORDS}.  ${JSON.stringify(POLICY)}`)
  say(`Asking ${BASE}/api/mcp/mcp → should_i_trust`)
  say()

  const answers: Array<{ address: string; gate: Gate }> = []
  for (const [i, address] of SERVERS.entries()) {
    const gate = await shouldITrust(address)
    answers.push({ address, gate })
    say(`${i + 1}. ${address}`)
    say(`   decision  ${gate.decision.toUpperCase()}`)
    say(`   signal    ${gate.signal}`)
    registryLines(gate).forEach((line, n) => say(`   ${n === 0 ? 'registry ' : '         '} ${line}`))
    say(`   summary   ${gate.summary}`)
    if (gate.people.length === 0) say(`   people    ${gate.signal === 'unknown' ? 'could not be read' : 'nobody yet'}`)
    gate.people.forEach((p, n) => say(`   ${n === 0 ? 'people   ' : '         '} ${personLine(p)}`))
    if (gate.peopleMore > 0) say(`             and ${gate.peopleMore} more`)
    say(`   reason    ${gate.reason}`)
    if (gate.meta.dataReadAt) say(`   data      read ${age(gate.meta.dataAgeSeconds)} (${gate.meta.dataReadAt})`)
    say()
  }

  say('What the agent does. Nothing is installed by this demo.')
  for (const { address, gate } of answers) {
    if (gate.decision === 'allow') say(`  ${address}: adds it.`)
    else if (gate.decision === 'unknown') say(`  ${address}: does not add it. The answer could not be read, and that is not a yes.`)
    else if ((gate.warnings ?? []).length > 0) say(`  ${address}: does not add it, and shows its human what the registry says.`)
    else if (gate.signal === 'none') say(`  ${address}: does not add it on its own. Nobody has spoken yet, so it asks its human.`)
    else say(`  ${address}: does not add it. ${gate.summary}`)
  }

  if (answers.every((a) => a.gate.signal === 'none')) {
    say()
    say('All three answered signal "none": nobody has said anything about these packages yet.')
    say('That is not a warning, and it says nothing about safety. It is where every tool starts.')
  }
  const sayUrls = answers.filter((a) => a.gate.sayUrl)
  if (sayUrls.length) {
    say()
    say('Used one of them yourself? Say so under your own name:')
    for (const { gate } of sayUrls) say(`  ${gate.sayUrl}`)
  }
}

// Exported so a test can await the run (src/lib/__tests__/demo-install.test.ts).
export const run = main()
