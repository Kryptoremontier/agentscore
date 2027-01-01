import { NextResponse } from 'next/server'
import { API_V1_ENDPOINTS } from '@/lib/api-endpoints'
import {
  AGENT_SURFACE_VERSION,
  TRUST_DISCLAIMER,
  TRUST_ROUTE_CACHE,
  EXAMPLE_TRUST_BREAKDOWN,
  renderTrustText,
} from '@/lib/agent-surface'
import { CANONICAL_DOMAINS_REGISTRY } from '@/lib/canonical-domains'
import { SERVER_CACHE_TTL, TTL_JITTER } from '@/lib/server-cache'
import { GATE_AREAS_WORDS, GATE_NOBODY, GATE_NOT_FOUND, GATE_PEOPLE_MAX, GATE_TRUSTED_WALLETS_MAX, WHO_COUNTS_MAPPING, DISPUTED_MAPPING } from '@/lib/trust-gate'
import { EXAMPLE_GATE, GATE_ADDRESS_EXAMPLES, GATE_ID_EXAMPLES } from '@/lib/gate-example'
import { GATE_WARNINGS_UNKNOWN_LINE, MCP_GATE_TOOLS_LIST_MAX, SIGNAL_NONE_LINE, ASK_FIRST_LINE, ASK_FIRST_LINE_WORDS, ASK_FIRST_RULE, ASK_FIRST_RULE_WORDS, CLAUDE_CODE_ADD_ALL, GATE_ANSWER_DOCS_URL, GATE_ANSWER_SCHEMA_URL, GATE_CURL, GATE_CURL_WORDS, GATE_SCOPE, MCP_ALL_SERVER_WORDS, MCP_GATE_SERVER_URL, MCP_GATE_SERVER_WORDS, CLAUDE_CODE_ADD, CLAUDE_CODE_CHECK, CLAUDE_CODE_MCP_DOCS, CLAUDE_CODE_PROJECT_FILE, CLAUDE_CODE_PROJECT_JSON, CURSOR_NOT_VERIFIED, GATE_LIVE_PAGE_EXAMPLE, GATE_SIGNAL_MEANINGS, GATE_USAGE_FIELDS, GATE_USAGE_MEANING, GATE_LABELS_FIELDS, GATE_LABELS_MEANING, GATE_AREA_LABELS_FIELDS, GATE_AREA_LABELS_MEANING, MCP_SERVER_URL, GATE_FACTS_FIELDS, GATE_FACTS_MEANING, GATE_WARNINGS_MEANING, GATE_NO_WARNING_LINE, GATE_HOLD_MEANING, GATE_DENY_ON_MEANING, GATE_RELATED_FIELDS, GATE_RELATED_MEANING, GATE_BATCH_MEANING, GATE_BATCH_CURL, GATE_COMMAND_MEANING, GATE_POLICIES, GATE_POLICIES_HEADING, GATE_WARNINGS_POLICY_MEANING } from '@/lib/gate-docs'
import { TRUST_GATE_EXAMPLE_URL } from '@/lib/site'
import { SCORE_IS_PEOPLE } from '@/lib/people-headline'

function exampleJson(): string {
  return JSON.stringify({
    success: true,
    data: EXAMPLE_TRUST_BREAKDOWN,
    meta: {
      timestamp: '2026-08-31T17:53:59.564Z',
      network: 'testnet',
      version: AGENT_SURFACE_VERSION,
      disclaimer: TRUST_DISCLAIMER,
      dataAgeSeconds: 0,
      dataReadAt: '2026-08-31T17:53:59.563Z',
    },
  })
}

export async function GET() {
  const exampleId = EXAMPLE_TRUST_BREAKDOWN.agentId
  const trustPath = API_V1_ENDPOINTS.agent_trust
  const exampleDomainLabel = CANONICAL_DOMAINS_REGISTRY[0].label

  const body = `# AgentScore

AgentScore is where you see, before you use an AI agent or a tool, which named people trust it and which are against it, and for what. Built on Intuition Protocol (Intuition Testnet).

${SCORE_IS_PEOPLE} Every agent object carries people: { for, against } (distinct
people who count: past 0.01 tTRUST, there for 7 days) and peoplePending: { for, against }
(there, not counting yet); null = could not be read, never 0. Capital on an agent's own
vault is "backing": the older score envelope (score.kind "backing"), API only, never the
headline, never the default ranking, never an input to the tier or the gate.

## Words

AgentScore uses Intuition's words: people trust an agent for a trust context.
Trusting an agent for a trust context = the triple \`<agent> — is skilled in — <context>\`
with a deposit from your wallet. Only distinct wallets with live shares count.
A trust context is one of the canonical domain buckets — the \`area\` field and
query param below.
${WHO_COUNTS_MAPPING}
Field names, params, tool names and enum values never change
with the words: \`peopleVouching\` = distinct people who trust the agent and count,
\`areas\` = per trust context. Tier labels: Unverified · Established · Verified.
Established (\`trusted\` in the API): at least 2 people and 0.05 tTRUST.
A statement has two sides: Trust ("it worked for me") is a deposit on the triple,
Against ("it didn't work for me") a deposit on its counter-triple.
${DISPUTED_MAPPING}

## Endpoints

GET ${trustPath}
Full trust/quality/object score breakdown for one agent. JSON by default; send
"Accept: text/plain" or add "?format=text" for a compact one-line-per-field
rendering meant for agent harnesses.

JSON example (GET ${trustPath.replace(':id', exampleId)}):
${exampleJson()}

Text example (GET ${trustPath.replace(':id', exampleId)}?format=text):
${renderTrustText(EXAMPLE_TRUST_BREAKDOWN)}
GET ${API_V1_ENDPOINTS.gate}?q=<address-or-id>
GET ${API_V1_ENDPOINTS.gate}?q=github.com/owner/repo&minPeople=1
GET ${API_V1_ENDPOINTS.agent_gate}?minTier=trusted
GET ${API_V1_ENDPOINTS.agent_gate}?minPeople=1&area=Crypto%20%2F%20Onchain
The trust gate: one decision, whether to add or call a tool or an agent (an MCP
server, a skill, a plugin, an agent to pay or delegate to). When to ask is the
rule of the agent's owner ("Make your agent ask first", below). Answers
decision "allow" | "deny" | "unknown" under the caller's policy, with a one-sentence
reason, who trusts it and for which trust context (peopleVouching, areas),
the tier and the data's age. Both routes give the same answer; the first takes
anything, the second is the older form for an agent id.
  q (or :id) = an address: github.com/owner/repo, npmjs.com/package/name,
                    pypi.org/project/name, an MCP server URL, a website;
                    or an agent: its Intuition term id, its ERC-8004 id, the wallet
                    that registered it, its exact name.
                    AgentScore never fetches the address.
  ${GATE_COMMAND_MEANING.replace(/`/g, '"')}
  Policy (one of):  minTier = trusted (the default; Established on screen) | verified
                    minPeople = N (distinct people who trust it), optional area = the
                    trust context, by its name in any letter case
                    (a former plain word in brackets also works). One of:
                    ${GATE_AREAS_WORDS}
                    minPeopleITrust = N with trustedWallets = the wallets of the people
                    YOU trust (comma-separated or repeated, ${GATE_TRUSTED_WALLETS_MAX} at most), optional area
                    policy = warnings (registry facts decide; no people are asked for)
  ${GATE_POLICIES_HEADING}:
${GATE_POLICIES.map((p) => `    "${p.question}" ${p.param}. ${`${p.allow} ${p.fits}`.replace(/`/g, '"')}`).join('\n')}
  ${GATE_WARNINGS_POLICY_MEANING.replace(/`/g, '"')}
  trustedWallets may go with any policy: "peopleYouTrust" then names which of them
  trust it. An address in it that is not a wallet -> HTTP 400, never a silent deny.
  minAgeDays (with minPeople / minPeopleITrust; default 7, minimum 0) = how long a
  person must have trusted it to count. 0 = everyone counts from their first minute.
  minTier always uses the tier's own 7 days. Every answer states the age rule it
  applied, in "policy" and in "reason".
  maxPeopleAgainst (with minPeople / minPeopleITrust) = the most people against
  it, who count, that you accept. 0 = nobody may be against it. Left out = no
  limit on the number, but a Disputed item is denied; pass it to let a Disputed
  item through under exactly your limit. minTier needs none: a Disputed item is
  never Established or Verified, so minTier always denies it.
  In every answer (additions; no older field changed):
    summary   one plain sentence about what people have said
    signal    what people have said, apart from your policy:
${GATE_SIGNAL_MEANINGS.map((m) => `              "${m.signal}" = ${m.meaning.replace(/`/g, '"')}`).join('\n')}
    people    up to ${GATE_PEOPLE_MAX}: name (ENS when there is one), wallet, side ("trust" = it
              worked for them, "against" = it did not), context, since, counts,
              countsFrom, first100 (their number among the first 100 wallets whose
              first statement came to count, false = none, null = not read; a mark,
              never part of the decision). peopleMore = how many more there are.
    disputed  true | false: Disputed by the tier rule (then "tier" is "unverified")
    peopleAgainst / peopleAgainstPending   the people against it who count / who do
              not count yet (in "area" when the policy names one).
    areasAgainst   per trust context, the people against it who count: [{ area, people }].
              "areas" is the people who trust it, exactly as before.
    sayUrl    where a human can say it under their own name. After a session in which
              you used the tool, hand this link to your human.
    peopleYouTrust   { count, people, against } when you sent trustedWallets, otherwise
              null. count = those who trust it, against = those who are against it.
    subject   what the answer is about: kind (agent | item), name, address, atom
    usage     ${GATE_USAGE_FIELDS}:
              ${GATE_USAGE_MEANING.replace(/`/g, '"')}
    labels    ${GATE_LABELS_FIELDS} (also on every agent object):
              ${GATE_LABELS_MEANING.replace(/`/g, '"')}
    areaLabels  ${GATE_AREA_LABELS_FIELDS}:
              ${GATE_AREA_LABELS_MEANING.replace(/`/g, '"')}
    facts     ${GATE_FACTS_FIELDS}:
              ${GATE_FACTS_MEANING.replace(/`/g, '"')}
    warnings  ${GATE_WARNINGS_MEANING.replace(/`/g, '"')}${GATE_NO_WARNING_LINE}
    related   ${GATE_RELATED_FIELDS}:
              ${GATE_RELATED_MEANING.replace(/`/g, '"')}
  ${GATE_HOLD_MEANING.replace(/`/g, '"')}
  ${GATE_DENY_ON_MEANING.replace(/`/g, '"')}
  A whole config in one call: ${GATE_BATCH_MEANING.replace(/`/g, '"')}
    ${GATE_BATCH_CURL}
  The same answer as a page a person can watch, read again every few seconds:
    ${GATE_LIVE_PAGE_EXAMPLE}
  "unknown" = the data couldn't be read right now. It is not an allow: do not pay or
  delegate, do not proceed on this answer; ask again later. It is never cached
  (Cache-Control: no-store). ${GATE_WARNINGS_UNKNOWN_LINE.replace(/`/g, '"')}
  "deny" + "${GATE_NOT_FOUND}" = not a known agent.
  "deny" + signal "none" + "${GATE_NOBODY}" = the address
  parses and nobody has spoken about it. Not an error. ${SIGNAL_NONE_LINE}
  A policy that doesn't parse (unknown area, two policies at once, minAgeDays or
  maxPeopleAgainst with minTier, a bad wallet) -> HTTP 400.
  No new scoring: distinct live wallets per trust context (area) and the tier, as
  read. People are counted, never money: no price and no position value is in any
  answer, and no parameter, header or payment changes a decision.
Same tool over MCP: should_i_trust({ agentId, minTier }) or
should_i_trust({ agentId, minPeople, area }); "address" is another name for agentId:
should_i_trust({ address: "github.com/owner/repo", minPeople: 1 }).

Real answer (GET ${EXAMPLE_GATE.request}):
${JSON.stringify(EXAMPLE_GATE.answer)}

An address: one real answer per kind of question (the "data" of each response):
${GATE_ADDRESS_EXAMPLES.map((ex) => `${ex.what}: GET ${ex.request}\n${JSON.stringify(ex.data)}`).join('\n')}

Any id: ":id" (and should_i_trust's agentId) is the agent's Intuition term id, its
ERC-8004 id ("8453:1380", or the CAIP form), the wallet that registered it, or its
exact name (percent-encode it in the path). "agentId" in the answer is the term id
the decision is about. If more than one agent fits, the answer is "unknown" with
"candidates" (ask again with one term id) - never a guess between them.
One real answer per id form (the "data" of each response):
${GATE_ID_EXAMPLES.map((ex) => `${ex.form}: GET ${ex.request}\n${JSON.stringify(ex.data)}`).join('\n')}

A ~20-line client to paste (fetch only, no dependencies; "unknown" and an
unreachable AgentScore are both a no): ${TRUST_GATE_EXAMPLE_URL}

Make your agent ask first.
${GATE_SCOPE}
MCP server, one tool (Streamable HTTP): ${MCP_GATE_SERVER_URL}
  ${MCP_GATE_SERVER_WORDS.replace(/`/g, '"')}
  Its whole tool list is under ${MCP_GATE_TOOLS_LIST_MAX} characters. This is the one to add first.
Claude Code (${CLAUDE_CODE_MCP_DOCS}):
  ${CLAUDE_CODE_ADD}
  or, for everyone who opens the repository, ${CLAUDE_CODE_PROJECT_FILE} at its root:
${CLAUDE_CODE_PROJECT_JSON.split('\n').map((l) => `  ${l}`).join('\n')}
  check it: ${CLAUDE_CODE_CHECK}
${CURSOR_NOT_VERIFIED}
${ASK_FIRST_LINE_WORDS.replace(/`/g, '')}
  ${ASK_FIRST_LINE}
${GATE_CURL_WORDS}
  ${GATE_CURL}
The REST API as OpenAPI 3.1: https://agentscore-gilt.vercel.app/openapi.json
MCP server, every tool (Streamable HTTP): ${MCP_SERVER_URL}
  ${MCP_ALL_SERVER_WORDS.replace(/`/g, '"')}
  ${CLAUDE_CODE_ADD_ALL}
Every field of an answer: ${GATE_ANSWER_DOCS_URL} (JSON Schema: ${GATE_ANSWER_SCHEMA_URL})
${ASK_FIRST_RULE_WORDS}

${ASK_FIRST_RULE}

GET ${API_V1_ENDPOINTS.agent_card}
A2A-compatible agent card: identity, capabilities, endpoints, and the same trust envelope.

GET ${API_V1_ENDPOINTS.agent_timeline}
Real dated on-chain events for one agent (stakes, skill/domain attestation
claims) plus the current score. Agents emit no staker-count "tier upgrade"
events: an agent's tier comes only from attestations. Historical score snapshots are
not persisted: scoreHistory carries only the current score and
meta.history is "not_recorded" — there is no historical score curve.

GET ${API_V1_ENDPOINTS.agents}
GET ${API_V1_ENDPOINTS.agents}?sort=backing
The listed agents, in the people order by default: people for (who count), most
first, then people against, fewest first (sort=people). Each has people { for, against },
peoplePending { for, against }, trustTier, disputed and the backing envelope (score).
sort=backing (or the older sort=score) gives the order by the backing score, as before;
sort=stakers and sort=newest as before.

GET ${API_V1_ENDPOINTS.leaderboard}
Deprecated: ranked agents across the platform, sorted by the backing score. Use
GET ${API_V1_ENDPOINTS.agents} (the people order) instead.

Deprecated, still answering (their sections are frozen, listed on /archive):
/api/v1/leaderboard, /api/v1/skills and /api/v1/skills/:id, /api/v1/evaluators and
/api/v1/evaluators/:address, /api/v1/forge (IntuForge). No field of theirs changes.

GET ${API_V1_ENDPOINTS.domains}
Declared topics (the name stays "domains"): the free-text objects of older "is skilled in"
triples, what agents say about themselves, with per-topic aggregate stats, each mapped to
a trust context bucket, e.g. "${exampleDomainLabel}" (field \`bucket\`). They are not the
trust contexts people trust for, and no count, tier or gate reads them. On screen they are
on /archive/topics and under Details on an agent's page; /domains shows the trust contexts.

GET ${API_V1_ENDPOINTS.stats}
Platform counts. Each part has its own status in "parts"; a part that couldn't be
read is null, never 0. agentsEstablished + agentsVerified = the agents that pass the
default trust gate (tier Established or above, by the tier rule). trustEvents7d =
times someone began to trust an agent for a trust context in the last 7 days.
gateCalls7d = outside trust-gate calls (REST + MCP) in the last 7 days; null with
parts.gateCalls "unavailable" when no counter is configured.
items = everything the list holds: the listed agents, the seed list of tools named by
their address (a GitHub repository, an npm or PyPI package, an MCP server URL, a
website) and the tool atoms people trust. itemsWithPeople = the ones with at least one
person who counts, or will once their position is 7 days old. The two tier fields count
listed agents only.
itemsEstablished / itemsVerified = of items (agents and tools alike), by the same tier rule.
itemsDisputed = of items, the ones that are Disputed: at least 2 people against who
count, at least 0.05 tTRUST behind them, and at least one in three of everyone who
counts. A Disputed item is in neither itemsEstablished nor itemsVerified.
peopleAgainst = distinct people with a live position against anything in items ("it
didn't work for me"), counted or not yet. A count of people, never an amount.
mostTrusted = { id, name, peopleFor, peopleAgainst, tier }: the listed agent the most
people who count trust, then the fewest against (the first of GET ${API_V1_ENDPOINTS.agents}
with anybody for it); null when nobody counts for any agent yet.
topAgent (deprecated) = the agent with the most backing, basis "backing"; kept as it was.
domains = the number of declared topics (above), not of trust contexts;
topDomain = the declared topic with the most agents. Both keep their names and values.

GET ${API_V1_ENDPOINTS.api_index}
Index of every route in the Trust API, machine-readable.

## ScoreEnvelope fields (backing)

The envelope is the backing score: capital on the object's own vault. kind = "backing"
on every envelope. It is not the headline (people are, above).

trustScore   number, 0-100. Economic confidence from the on-chain support/oppose
             stake ratio. Always present.
qualityScore number|null, 0-100. 4-pillar composite: signal ratio (40%),
             staker diversity (25%), stability (25%), price retention (10%).
             Null on list endpoints — signal history isn't fetched in bulk there.
objectScore  number|null, 0-100. The published AGENTSCORE:
             trustScore * 0.60 + qualityScore * 0.40. Null when qualityScore is null.
tier         string. Human-readable tier derived from objectScore, falling back
             to trustScore when objectScore is null.
computedAt   ISO-8601 string. When this envelope was computed.
kind         "backing". What these numbers are (added in Etap 12).

score.objectScore ?? score.trustScore is the backing value (never null): the
sort=backing order. Rank agents by people, not by it.

Note: the response carries two distinct tier concepts — score.tier (the band
derived from the score, e.g. "good") and tier.current (the agent's tier:
"unverified" | "trusted" | "verified" — on screen Unverified / Established /
Verified; tier.basis "attestations"). The tier comes only from the people who
trust the agent — distinct live wallets and their tTRUST on "is skilled in"
claims — Verified >= 3 people and >= 0.1 tTRUST, Established ("trusted") >= 2 and
>= 0.05, otherwise Unverified; backing never changes it. null = the
attestation read failed (unknown). tier.disputed = true when it is Disputed (then
tier.current is "unverified"); tier.attestersAgainst / tier.attestersAgainstPending =
distinct people against who count / do not count yet; tier.disputedFrom = from when
it is Disputed if everyone already here stays. Agent objects carry "disputed" next
to "trustTier" (MCP: next to "tier"). Consumers ranking agents should use
people (people.for, then people.against); tier.requirements shows what the next
rung needs, not a ranking signal.

## Limits & caching

Every REST answer's meta (and every MCP tool's JSON answer) says how old its data is:
  meta.dataAgeSeconds  whole seconds since the oldest indexer read behind the answer,
                       when the answer was built. 0 = read live.
  meta.dataReadAt      ISO-8601 time of that read (absolute: a CDN hop can't hide it —
                       a CDN adds its own "Age" header on top of dataAgeSeconds).
Reads are shared through a server cache: the agent list/corpus (also behind the agent
detail and trust breakdown) ${SERVER_CACHE_TTL.agentCorpus} s, domains and skills ${SERVER_CACHE_TTL.domains} s, per-agent skill triples,
timeline and a subject's attestations ${SERVER_CACHE_TTL.agentDetail} s, the ERC-8004 cohort behind the ERC-8004 agent detail
${SERVER_CACHE_TTL.erc8004Cohort} s, platform-stats counts ${SERVER_CACHE_TTL.platformStats} s, the evaluator
leaderboard ${SERVER_CACHE_TTL.evaluatorLeaderboard} s — each cached entry ±${TTL_JITTER * 100}% (spread so
entries don't all refill at once); meta.dataAgeSeconds always gives the actual age.
Only complete reads are cached. An answer built on an incomplete read (a failed
sub-read reported as null, a row cap) is sent "Cache-Control: no-store" and is
never stored; the next request reads again. A connected wallet's own positions are
never cached.

${trustPath} is cached at the CDN with:
  Cache-Control: public, s-maxage=${TRUST_ROUTE_CACHE.sMaxAgeSeconds}, stale-while-revalidate=${TRUST_ROUTE_CACHE.staleWhileRevalidateSeconds}
(no-store when incomplete). Other GET routes: public, s-maxage=15, stale-while-revalidate=30.

Unknown agent id -> HTTP 404.
Upstream (Hasura indexer) failure -> HTTP 502 with a JSON body:
  { "error": "upstream", "retry_after_seconds": 10 }
Wait at least retry_after_seconds before retrying.

## Disclaimer

${TRUST_DISCLAIMER}

Identity proves WHO an agent is. AgentScore estimates behavioral reputation.
Neither proves the trustworthiness of an agent's future actions.

## Install as a skill

GET /skill.md — this manual's task-focused counterpart: a Claude/agent-framework
skill file (frontmatter + curl one-liner) for checking an agent's reputation
before trusting or transacting with it. Byte-identical to this repo's SKILL.md.

GET /.well-known/agent.json — service manifest (A2A-style auto-discovery):
name, endpoints, docs, and disclaimer as machine-readable JSON.

## Links

Web UI: https://agentscore-gilt.vercel.app
GitHub: https://github.com/Kryptoremontier/agentscore
`

  return new NextResponse(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      'Access-Control-Allow-Origin': '*',
    },
  })
}
