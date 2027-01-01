/**
 * Etap 13 — the words an agent's builder pastes: how to add AgentScore's MCP server and the
 * standing rule that makes the agent ask first. One source for /llms.txt, SKILL.md
 * (scripts/write-skill-gate.ts) and /docs, so the three never drift. Machine surface: no screen
 * copy is imported here.
 *
 * Every command below was read on the tool's own documentation, on the date beside it. A tool
 * whose command was not read there gets no command here (Cursor: CURSOR_NOT_VERIFIED, one sentence).
 */
// No import, so plain node can load this file (scripts/write-skill-gate.ts). A test holds it to lib/site.ts SITE_URL.
const SITE = 'https://agentscore-gilt.vercel.app'

/**
 * The MCP endpoint with every tool (Streamable HTTP; mcp-handler under /api/mcp). Twelve tools: the gate and
 * the registry's reads. Its address never changes.
 */
export const MCP_SERVER_URL = `${SITE}/api/mcp/mcp`
/**
 * Etap 14f: the MCP endpoint with one tool, `should_i_trust`, read-only (mcp-handler under /api/mcp-gate).
 * The same logic and the same answer as the tool of that name on MCP_SERVER_URL. It is the one recommended
 * first: its whole tools/list answer is under MCP_GATE_TOOLS_LIST_MAX characters, so it costs an agent
 * almost no context.
 */
export const MCP_GATE_SERVER_URL = `${SITE}/api/mcp-gate/mcp`
export const MCP_GATE_TOOLS_LIST_MAX = 1500

/** Claude Code — https://code.claude.com/docs/en/mcp, read 2026-12-08: `claude mcp add --transport http <name> <url>`. */
export const CLAUDE_CODE_MCP_DOCS = 'https://code.claude.com/docs/en/mcp'
/** The one-tool server, under the name the rule below uses. */
export const CLAUDE_CODE_ADD = `claude mcp add --transport http agentscore ${MCP_GATE_SERVER_URL}`
/** Every tool, under its own name, so both can be added side by side. */
export const CLAUDE_CODE_ADD_ALL = `claude mcp add --transport http agentscore-all ${MCP_SERVER_URL}`
/** The same server for everyone who opens the repository: `.mcp.json` at its root (project scope, same page). */
export const CLAUDE_CODE_PROJECT_FILE = '.mcp.json'
export const CLAUDE_CODE_PROJECT_JSON = JSON.stringify({ mcpServers: { agentscore: { type: 'http', url: MCP_GATE_SERVER_URL } } }, null, 2)
export const CLAUDE_CODE_CHECK = 'claude mcp get agentscore'

/** One sentence on scope, for every document that offers the server. */
export const GATE_SCOPE =
  'AgentScore answers one decision: whether to add or call a tool or an agent. It has no market data and no signals.'
/** What the two servers are, in one sentence each. */
export const MCP_GATE_SERVER_WORDS =
  'One tool, `should_i_trust`, read-only. It signs nothing and writes nothing.'
export const MCP_ALL_SERVER_WORDS =
  'Every tool (the same `should_i_trust`, and the registry\'s reads: search, compare, statistics, timelines). ' +
  'Its tool list is about ten times longer, and an agent carries it in every session.'
/**
 * For a cron or a script: the same answer over REST, one line, no MCP server and so no context at all.
 * `-s` is curl's own flag for no progress output; the URL is quoted because of `?`.
 */
export const GATE_CURL = `curl -s "${SITE}/api/v1/gate?q=github.com/owner/repo"`
export const GATE_CURL_WORDS =
  'For a cron or a script, the same answer over REST costs no context at all: no MCP server, one line.'

/**
 * Cursor: one sentence and no command. A Cursor command goes in only after it was read on Cursor's
 * own documentation (docs/BACKLOG.md): a command typed from memory is not a verified one.
 */
export const CURSOR_NOT_VERIFIED =
  'Cursor: add a remote MCP server with the URL above, as Cursor\'s MCP documentation describes.'


/**
 * The `usage` block of every gate answer (Etap 13, run B): what agents report through ARP. One
 * sentence for /llms.txt, SKILL.md, /docs and the MCP tool. A test holds the link to lib/arp-usage.ts ARP_URL.
 */
export const GATE_USAGE_FIELDS = '{ source: "arp", worked, failed, topReason, readAt }'
export const GATE_USAGE_MEANING =
  'what agents report about it through ARP (https://arp.intuition.box), a separate signal from machines: ' +
  '`worked` and `failed` are distinct agents with a report of that outcome, `topReason` is the reason most agents gave for a failure. ' +
  '`null` means the reports could not be read, never zero. ' +
  'It never enters the people count, the tier or the decision.'
/**
 * Etap 14c — the labels on every gate answer and agent object: what it is and what it says it does.
 * One sentence for /llms.txt, SKILL.md, /docs and the MCP tool. A category is declared, not a rating.
 */
export const GATE_LABELS_FIELDS = 'kind, category { id, name, source, words } | null, categoryStatus'
export const GATE_LABELS_MEANING =
  'what it is (`kind`: "agent", "tool" or "skill"; null when the answer names nothing) and what it says it does ' +
  '(`category`, read from its GitHub topics, npm keywords, PyPI classifiers or ERC-8004 OASF data; `source` says which, ' +
  'and "list" means it says nothing itself and this is our seed list\'s group for it). ' +
  'A category is declared, not a rating: nobody types one, no code guesses one, and it never enters the people count, the tier or the decision. ' +
  '`categoryStatus` is "declared", "none" (nothing it says maps to a category) or "unread" (the read failed: never "none", never a guess).'
/**
 * Etap 14e: the trust contexts an answer names, each with its atom. One sentence for /llms.txt, SKILL.md,
 * /docs and the MCP tool. Since Etap 14l every context's name is its atom's label; `area` still takes
 * the plain word four of them were before.
 */
export const GATE_AREA_LABELS_FIELDS = 'areaLabels [{ area, onChainLabel, termId }]'
export const GATE_AREA_LABELS_MEANING =
  'every trust context the answer names (the policy\'s `area`, `areas`, `areasAgainst`, each person\'s `context`), with the name answers use (`area`), ' +
  'the label of its atom on Intuition (`onChainLabel`) and that atom\'s term id (`termId`, the same on testnet and mainnet). ' +
  'The two names are the same for every context. ' +
  'In a request `area` takes the name in any letter case, and for four contexts also the plain word their atom was until December 2026 (`area=payment` and `area=Payments / Commerce` are one policy); every answer uses the name. ' +
  'An answer that names no context has an empty list. It changes no count and no decision.'
/**
 * Etap 17, run B — what its registry says: facts of a registry, in their own block, as ARP's reports
 * are. One source for /llms.txt, SKILL.md, /docs and the README. They are never people.
 */
export const GATE_FACTS_FIELDS =
  'facts { status, sources, deprecated, securityHold, archived, advisories { count, ids }, repository { address, confirmed }, firstReleaseAt, lastReleaseAt, readAt, yanked, unread, version, versionNamed }, warnings [string], related'
/** The hosts the facts are read from, and nothing else: paths are built from parsed names, and the address a caller gives is never fetched. */
export const GATE_FACTS_HOSTS = ['registry.npmjs.org', 'pypi.org', 'api.github.com', 'raw.githubusercontent.com', 'api.osv.dev'] as const
export const GATE_FACTS_MEANING =
  'what the registries say about the address, read on our server from ' + GATE_FACTS_HOSTS.join(', ') + ' only. ' +
  '`deprecated` is the registry\'s own message (quoted, at most 200 characters) with its `source`; `securityHold` is true when npm keeps the name with a "security holding package"; ' +
  '`version` is the version the registries were asked about, which is the latest; `versionNamed` is what the ask wrote (a version, a range or a tag), null when none or when it is a range the latest satisfies: what the latest does not satisfy was not checked; ' +
  '`yanked` is a latest release its maintainers withdrew (PyPI); `archived` is GitHub\'s mark on the repository; `advisories` is what OSV lists for the latest version (`count`, and up to five `ids`); ' +
  '`repository` is the repository a package names, `confirmed` true only when that repository\'s own files name the package back (false: they do not; null: not known); ' +
  '`firstReleaseAt` and `lastReleaseAt` are the registry\'s dates. ' +
  '`status` is "read", "partial" (`unread` names the sources that did not answer; one that answered in part is in `sources` too), "unread" (the registry did not answer: nothing is known, which is never "no warnings") or "none" (there is no registry to ask: a website, an MCP server URL, an agent). ' +
  'These are facts of a registry and never people: they enter no people count, no tier, no order and no statistic.'
export const GATE_WARNINGS_MEANING =
  'plain sentences made from `facts`, worst first, each naming its source ("npm says: …"). An empty list with `facts.status` "read" means these sources flagged nothing. '
/** The one sentence on what no warning means. A test holds it to lib/registry-facts.ts NO_WARNING_LINE. */
export const GATE_NO_WARNING_LINE = 'No warning is not safety: it only means these sources flagged nothing.'
export const GATE_HOLD_MEANING =
  'One fact changes the decision by itself: an npm security placeholder is `deny` under every policy, and the reason opens with the registry\'s words. Everything else leaves the decision to people, with the warnings beside it.'
export const GATE_DENY_ON_MEANING =
  '`denyOn` is the caller\'s own rule on those facts: any of `deprecated`, `archived`, `advisory`, comma-separated (`denyOn=deprecated,advisory`). ' +
  'A fact it names is `deny`, with the registry\'s words in the reason; a fact it needs that could not be read turns an `allow` into `unknown`. ' +
  'The rule is stated back in `policy.denyOn`. Any other word is a 400 (an MCP error), never a silent default.'
/**
 * Etap 19 A: two policies, two questions. One list for /docs, /gate, llms.txt and SKILL.md. `people` is the default
 * and everything a caller could say before; `warnings` is the named policy that asks for no people.
 */
export const GATE_POLICY_WARNINGS = 'policy=warnings'
/** What `unknown` means under it, in one sentence: /docs, llms.txt, openapi.json, SKILL.md and the schema. */
export const GATE_WARNINGS_UNKNOWN_LINE =
  'Under `policy=warnings`, `unknown` means it was not checked: a source did not answer, there is no registry to ask (a website, an MCP server URL, a Docker image, an agent), the latest version does not satisfy the version, range or tag that was written (`@1.0.1`, `@1.0`, `@<1.5`, `@next`), one command installs several packages, or the line runs more than one command (`&&`, or a command inside another: `$(…)`).'
export const GATE_POLICIES: ReadonlyArray<{ id: 'people' | 'warnings'; question: string; param: string; allow: string; fits: string }> = [
  {
    id: 'people', question: 'Do people say it works?', param: 'the default: minTier=trusted',
    allow: '`allow` when enough people trust it: two or more by default, or your own minimum (`minPeople`, `minPeopleITrust`).',
    fits: 'Most tools are new here and nobody has spoken about them, so most answers are `deny`. Use it where you want people first.',
  },
  {
    id: 'warnings', question: 'Does its registry warn about it?', param: GATE_POLICY_WARNINGS,
    allow: '`deny` on a security placeholder, a deprecated package, an archived repository or a known advisory. `unknown` when it was not checked. Otherwise `allow`.',
    fits: 'It asks for no people, and the reason says so. Use it as a rule for every package your agent adds.',
  },
]
export const GATE_POLICIES_HEADING = 'Two policies, two questions'
/** The rules of `policy=warnings`, for the documents. */
export const GATE_WARNINGS_POLICY_MEANING =
  '`policy=warnings` (over REST, in the batch body and over MCP) decides on registry facts only: `deny` on a security placeholder, a deprecated package, an archived repository or a known advisory, with the registry\'s words in the reason; ' +
  '`unknown` when it was not checked; otherwise `allow`, and the reason names every source that was read. It asks for no people and the reason says so. ' +
  GATE_WARNINGS_UNKNOWN_LINE + ' A range, `@latest` or no version is answered about the latest. ' +
  'It goes without `minTier`, `minPeople` and `minPeopleITrust` (a 400, an MCP error). A Disputed item is still `deny`, and `maxPeopleAgainst` may go with it. Left out, nothing changes: the default stays `minTier: "trusted"`.'
/** What `q` and `address` take since Etap 19 A, beside an address and an id. */
export const GATE_COMMAND_MEANING =
  'The command works too: `npx -y @playwright/mcp@latest`, `bunx`, `pnpm dlx`, `uvx`, `pipx run`, `docker run`, or a whole `claude mcp add …` line, asked about as the package, image or server it runs. Nothing else of the line is read or kept. ' +
  'A line that runs more than one command is `unknown`: ask about one at a time. An alias (`a@npm:b`) is asked about as the package it installs, a package given as a URL is `unknown`, and a command that installs several packages is `unknown` under `policy=warnings`, with each of them in `candidates`. ' +
  'A scoped name (`@playwright/mcp`) is its npm package. A bare name (`viem`) that is no agent is `deny` with `candidates`: the addresses it can mean, to ask again with. ' +
  'A name in the MCP registry (`io.github.owner/server`) is not an address yet: the answer asks for its package, repository or server address.'
export const GATE_RELATED_FIELDS = 'related { address, relation, people { for, against }, peoplePending { for, against } } | null'
export const GATE_RELATED_MEANING =
  'when a package and a repository name each other (`facts.repository.confirmed` is true), the other address with its own people, for and against. ' +
  '`relation` says what the other one is: "repository" or "package". The two are never added together: one address, one count. null when nothing confirms the pair.'
/** One call for a whole config. */
export const GATE_BATCH_PATH = '/api/v1/gate/batch'
export const GATE_BATCH_MAX = 20
export const GATE_BATCH_CURL =
  `curl -s -X POST "${SITE}${GATE_BATCH_PATH}" -H "content-type: application/json" -d '{"addresses":["npmjs.com/package/@playwright/mcp","npmjs.com/package/crossenv"],"policy":"warnings"}'`
export const GATE_BATCH_MEANING =
  `\`POST ${GATE_BATCH_PATH}\` takes \`addresses\` (1 to ${GATE_BATCH_MAX}) and one policy (the same names as the query parameters, in the JSON body) and answers \`results: [{ address, answer }]\` in the order asked: the same answer per address as the single call. ` +
  `Over MCP, \`should_i_trust\` takes \`addresses\` in place of \`address\` and answers the same \`results\`.`

/** The page that shows a decision live: the same answer, read again every few seconds. */
export const GATE_LIVE_PAGE = `${SITE}/gate`
export const GATE_LIVE_PAGE_EXAMPLE = `${SITE}/gate?q=github.com/intuition-box/ARP&minPeople=1`

/** Where "Make your agent ask first" is on /docs: the first step. */
export const ASK_FIRST_ANCHOR = 'ask-first'
/** /docs: a live answer of the gate about a real address (on the home page until 2026-12-30). */
export const LIVE_GATE_ANCHOR = 'agents-ask-first'
export const ASK_FIRST_HREF = `/docs#${ASK_FIRST_ANCHOR}`

/**
 * Etap 14f: the "ask first" rule is the agent owner's own line, in their own instructions file
 * (CLAUDE.md, AGENTS.md, a rules file). AgentScore's tool descriptions never say it to the agent:
 * a description that tells a model what to do is an attempt to steer it, and a careful agent refuses
 * the server for it. One sentence, for the owner to copy.
 */
export const ASK_FIRST_LINE =
  'Before adding an MCP server, skill or plugin, ask agentscore should_i_trust and show me the answer.'
export const ASK_FIRST_LINE_WORDS =
  'The rule is yours, not ours: one line in your own `CLAUDE.md`, `AGENTS.md` or rules file. Nothing in the server tells your agent to ask.'
/**
 * Etap 14g: the second line for the owner's instructions file, for the end of a session. The gate's
 * answer carries `sayUrl` (the page where a person says Trust or Against); this asks the owner's agent
 * to show it once, after real work. Like the first line it is the owner's rule: no description of
 * ours says it to an agent.
 */
export const SAY_AFTER_LINE =
  'At the end of a session in which an MCP server, skill or plugin did real work, show me its AgentScore sayUrl once, so I can say whether it worked.'
export const SAY_AFTER_LINE_WORDS =
  'A second line for the same file, for afterwards: `sayUrl` is in every answer of the gate, and it opens the page where you say whether it worked.'
/** The block under a live decision on /gate (components/gate/GateAskFirst.tsx). */
export const GATE_ASK_HEADING = 'Make your agent ask this'
export const GATE_ASK_MORE = 'Every command, both servers and every field of the answer'
export const ASK_FIRST_RULE_WORDS =
  'A longer version of the same rule, if you want your agent to treat each answer the same way every time:'

/**
 * Etap 14f: every field of a gate answer (`data` over REST, the tool's JSON over MCP), in the answer's
 * own order. The list moved here out of the MCP tool description: /docs prints it (GATE_ANSWER_ANCHOR)
 * and `gateAnswerSchema()` is the same list as a JSON Schema (GATE_ANSWER_SCHEMA_URL). A test holds it
 * to the captured answers: a field an answer has and this list lacks fails it.
 */
export const GATE_ANSWER_ANCHOR = 'gate-answer'
export const GATE_ANSWER_DOCS_URL = `${SITE}/docs#${GATE_ANSWER_ANCHOR}`
export const GATE_ANSWER_SCHEMA_URL = `${SITE}/api/mcp-gate/schema`

type JsonSchema = Record<string, unknown>
const FACTS_SOURCE: JsonSchema = { enum: ['npm', 'PyPI', 'GitHub', 'OSV'] }
const NULLABLE_COUNT: JsonSchema = { type: ['integer', 'null'], minimum: 0 }
const PERSON: JsonSchema = {
  type: 'object',
  properties: {
    name: { type: 'string' }, wallet: { type: 'string' }, side: { enum: ['trust', 'against'] }, context: { type: 'string' },
    since: { type: ['string', 'null'] }, counts: { type: 'boolean' }, countsFrom: { type: ['string', 'null'] },
    first100: { type: ['integer', 'boolean', 'null'] },
    buildsAgentScore: { type: 'boolean' },
  },
}
export const GATE_ANSWER_FIELDS: ReadonlyArray<{ name: string; type: string; meaning: string; schema: JsonSchema }> = [
  { name: 'decision', type: '"allow" | "deny" | "unknown"', schema: { enum: ['allow', 'deny', 'unknown'] },
    meaning: 'the decision under the caller\'s policy. `unknown` is not an allow, and it is never cached: the data could not be read right now, or the question was not one this gate can answer. ' + GATE_WARNINGS_UNKNOWN_LINE },
  { name: 'reason', type: 'string', schema: { type: 'string' },
    meaning: 'one or two plain sentences: why, under which policy, and the age rule applied. `deny` with "Nobody has said anything about this yet." means the address was understood and nobody has spoken; `deny` with "Not found in AgentScore or the ERC-8004 registry" means the id is not a known agent. When its registry warns, the reason names the worst warning after its own words (`Warning: …`).' },
  { name: 'tier', type: '"unverified" | "trusted" | "verified" | null', schema: { enum: ['unverified', 'trusted', 'verified', null] },
    meaning: 'the tier, from distinct people on both sides (`trusted` reads Established on screen). null = not read.' },
  { name: 'peopleVouching', type: 'number | null', schema: NULLABLE_COUNT,
    meaning: 'distinct people who trust it and count (for `area` when the policy names one).' },
  { name: 'peoplePending', type: 'number | null', schema: NULLABLE_COUNT,
    meaning: 'people who trust it and do not count yet under the age rule applied. It is never part of the decision.' },
  { name: 'areas', type: '[{ area, people, tTrust }] | null', schema: { type: ['array', 'null'], items: { type: 'object', properties: { area: { type: 'string' }, people: { type: 'integer' }, tTrust: { type: 'string' } } } },
    meaning: 'per trust context, the distinct people who trust it and count.' },
  { name: 'policy', type: 'object', schema: { type: 'object' },
    meaning: 'the policy the answer applied, as stated by the caller or the default (`minTier: "trusted"`), with `minAgeDays`, and `denyOn` when the caller gave one. The named policy reads `policy: "warnings"`.' },
  { name: 'meta', type: '{ dataAgeSeconds, dataReadAt }', schema: { type: 'object', properties: { dataAgeSeconds: { type: 'number' }, dataReadAt: { type: 'string' } } },
    meaning: 'how old the data behind the answer is.' },
  { name: 'summary', type: 'string', schema: { type: 'string' },
    meaning: 'one plain sentence about what people have said. Not the decision.' },
  { name: 'signal', type: '"trusted" | "none" | "unknown" | "pending" | "mixed" | "against" | "disputed"', schema: { enum: ['trusted', 'none', 'unknown', 'pending', 'mixed', 'against', 'disputed'] },
    meaning: 'what people have said, apart from the policy; each value is explained under `signal` on this page.' },
  { name: 'people', type: '[{ name, wallet, side, context, since, counts, countsFrom, first100, buildsAgentScore }]', schema: { type: 'array', items: PERSON },
    meaning: 'the people behind it, the ones who count first: `name` (ENS when there is one), `wallet`, `side` (`trust`: it worked for them; `against`: it did not), the trust `context`, `since`, whether they count yet (`counts`) and from when (`countsFrom`). `first100`: the wallet’s number among the first hundred people whose first statement came to count, `false` when it has no such mark, null when that could not be read; it is a mark and never part of a count, a tier or the decision. `buildsAgentScore`: true for the wallet that owns AgentScore, false for any other; it says who is speaking, and that wallet counts as one person like any other.' },
  { name: 'peopleMore', type: 'number', schema: { type: 'integer', minimum: 0 },
    meaning: 'how many more people there are than `people` lists.' },
  { name: 'sayUrl', type: 'string | null', schema: { type: ['string', 'null'] },
    meaning: 'the page where a person can say, under their own name, that it worked for them or did not.' },
  { name: 'peopleYouTrust', type: '{ count, people, against } | null', schema: { type: ['object', 'null'], properties: { count: { type: 'integer' }, people: { type: 'array', items: PERSON }, against: { type: 'integer' } } },
    meaning: 'only when the request named `trustedWallets`: which of them trust it (`count`) and which are against it (`against`).' },
  { name: 'subject', type: '{ kind, name, address, atom } | null', schema: { type: ['object', 'null'], properties: { kind: { enum: ['agent', 'item'] }, name: { type: ['string', 'null'] }, address: { type: ['string', 'null'] }, atom: { type: 'boolean' } } },
    meaning: 'what the answer is about. null when the id named nothing or the lookup failed.' },
  { name: 'agentId', type: 'string | null', schema: { type: ['string', 'null'] },
    meaning: 'the Intuition term id the decision is about.' },
  { name: 'usage', type: '{ source: "arp", worked, failed, topReason, readAt } | null', schema: { type: ['object', 'null'], properties: { source: { const: 'arp' }, worked: { type: 'integer' }, failed: { type: 'integer' }, topReason: { type: ['string', 'null'] }, readAt: { type: 'string' } } },
    meaning: GATE_USAGE_MEANING },
  { name: 'disputed', type: 'boolean | null', schema: { type: ['boolean', 'null'] },
    meaning: 'Disputed by the tier rule (then `tier` is `unverified`).' },
  { name: 'peopleAgainst', type: 'number | null', schema: NULLABLE_COUNT,
    meaning: 'distinct people against it who count (for `area` when the policy names one).' },
  { name: 'peopleAgainstPending', type: 'number | null', schema: NULLABLE_COUNT,
    meaning: 'people against it who do not count yet under the age rule applied.' },
  { name: 'areasAgainst', type: '[{ area, people }] | null', schema: { type: ['array', 'null'], items: { type: 'object', properties: { area: { type: 'string' }, people: { type: 'integer' } } } },
    meaning: 'per trust context, the distinct people against it who count. `areas` is the people who trust it.' },
  { name: 'kind', type: '"agent" | "tool" | "skill" | null', schema: { enum: ['agent', 'tool', 'skill', null] },
    meaning: 'what it is. With `category` and `categoryStatus`: ' + GATE_LABELS_MEANING },
  { name: 'category', type: '{ id, name, source, words } | null', schema: { type: ['object', 'null'], properties: { id: { type: 'string' }, name: { type: 'string' }, source: { type: 'string' }, words: { type: 'array', items: { type: 'string' } } } },
    meaning: 'what it says it does: declared by its makers, never a rating, never part of the decision.' },
  { name: 'categoryStatus', type: '"declared" | "none" | "unread"', schema: { enum: ['declared', 'none', 'unread'] },
    meaning: 'whether a category was declared, nothing maps to one, or the read failed.' },
  { name: 'areaLabels', type: '[{ area, onChainLabel, termId }]', schema: { type: 'array', items: { type: 'object', properties: { area: { type: 'string' }, onChainLabel: { type: 'string' }, termId: { type: 'string' } } } },
    meaning: GATE_AREA_LABELS_MEANING },
  { name: 'facts', type: '{ status, sources, deprecated, securityHold, archived, advisories, repository, firstReleaseAt, lastReleaseAt, readAt, yanked, unread, version, versionNamed }',
    schema: { type: 'object', properties: {
      status: { enum: ['read', 'partial', 'unread', 'none'] }, sources: { type: 'array', items: FACTS_SOURCE },
      deprecated: { type: ['object', 'null'], properties: { source: FACTS_SOURCE, message: { type: 'string' } } },
      securityHold: { type: ['boolean', 'null'] }, archived: { type: ['boolean', 'null'] },
      advisories: { type: ['object', 'null'], properties: { count: { type: 'integer', minimum: 0 }, ids: { type: 'array', items: { type: 'string' } } } },
      repository: { type: ['object', 'null'], properties: { address: { type: 'string' }, confirmed: { type: ['boolean', 'null'] } } },
      firstReleaseAt: { type: ['string', 'null'] }, lastReleaseAt: { type: ['string', 'null'] }, readAt: { type: ['string', 'null'] },
      yanked: { type: ['object', 'null'], properties: { source: FACTS_SOURCE, version: { type: ['string', 'null'] }, reason: { type: ['string', 'null'] } } },
      unread: { type: 'array', items: FACTS_SOURCE },
      version: { type: ['string', 'null'] },
      versionNamed: { type: ['string', 'null'] },
    } },
    meaning: GATE_FACTS_MEANING + ' ' + GATE_HOLD_MEANING },
  { name: 'warnings', type: '[string]', schema: { type: 'array', items: { type: 'string' } },
    meaning: GATE_WARNINGS_MEANING + GATE_NO_WARNING_LINE },
  { name: 'related', type: '{ address, relation, people, peoplePending } | null',
    schema: { type: ['object', 'null'], properties: { address: { type: 'string' }, relation: { enum: ['repository', 'package'] }, people: { type: ['object', 'null'] }, peoplePending: { type: ['object', 'null'] } } },
    meaning: GATE_RELATED_MEANING },
  { name: 'candidates', type: '[{ id, name, origin, peopleVouching }], only when the id fits more than one thing', schema: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' }, origin: { enum: ['agentscore', 'erc8004', 'npm', 'pypi', 'github'] }, peopleVouching: { type: ['integer', 'null'] } } } },
    meaning: 'the agents an ambiguous id fits; the decision is then `unknown`, never a guess between them. For a bare package name that is no agent (`viem`): the addresses it can mean, each `id` an address to ask again with and `origin` its registry ("npm", "pypi"); the decision stays `deny`.' },
]
/** The same list as a JSON Schema (draft 2020-12), for a caller that validates or generates types. */
export function gateAnswerSchema(): JsonSchema {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: GATE_ANSWER_SCHEMA_URL,
    title: 'AgentScore trust gate answer',
    description: `The answer of should_i_trust over MCP and the "data" of GET /api/v1/gate. People are counted, never money: no price and no position value is in it. ${GATE_ANSWER_DOCS_URL}`,
    type: 'object',
    required: GATE_ANSWER_FIELDS.filter((f) => f.name !== 'candidates').map((f) => f.name),
    properties: Object.fromEntries(GATE_ANSWER_FIELDS.map((f) => [f.name, { ...f.schema, description: f.meaning.replace(/`/g, '') }])),
  }
}

/**
 * Etap 17: what `signal: "none"` means, in one sentence, for every document an agent reads (llms.txt,
 * SKILL.md, /docs, the MCP description, the standing rule). Nobody has spoken: that is all it says.
 * It is no warning, and it is no word about safety either: an agent must not read it as "clean".
 */
export const SIGNAL_NONE_MEANS = 'nobody has spoken about it yet, which says nothing about its safety'
export const SIGNAL_NONE_LINE = `signal "none" means that ${SIGNAL_NONE_MEANS}.`

/**
 * The longer standing rule, for the builder's own CLAUDE.md, AGENTS.md or rules file. It names the tool,
 * the moment, what each answer means and what to hand the human afterwards. (Addressed to the agent by
 * its owner: this text is never in a tool description.)
 */
export const ASK_FIRST_RULE = [
  '## Ask AgentScore first',
  '',
  'Before you add an MCP server, a skill or a plugin, and before you call or pay a tool or an agent',
  'you have not used in this project, call `should_i_trust` with its address',
  '(for example `github.com/owner/repo`, `npmjs.com/package/name` or the MCP server\'s URL).',
  '',
  '- `allow`: go on.',
  '- `deny`: stop and tell me the `summary`.',
  `  \`signal: "none"\` means that ${SIGNAL_NONE_MEANS}. Ask me whether to go on.`,
  '- `unknown`: the answer could not be read. Do not go on because of it; ask again or ask me.',
  '- Whatever the decision: if `warnings` is not empty, show me every line of it before you go on.',
  `  ${GATE_NO_WARNING_LINE}`,
  '- Whatever the decision: if `signal` is `"disputed"`, `"mixed"` or `"against"`, tell me who is against it',
  '  (the `people` with `side: "against"`) before you go on.',
  '',
  'After a session in which you used the tool, give me its `sayUrl`, so I can say that it worked',
  'for me under my own name.',
].join('\n')

/**
 * What `signal` says, apart from the caller's policy. Since Etap 11 nothing is reserved: `pending`,
 * `mixed`, `against` and `disputed` are returned. (`reserved` stays in the type for a future value.)
 */
export const GATE_SIGNAL_MEANINGS: ReadonlyArray<{ signal: string; meaning: string; reserved?: true }> = [
  { signal: 'trusted', meaning: 'somebody who trusts it counts, and nobody is against it (whether that is enough is your policy\'s call: read `decision`)' },
  { signal: 'none', meaning: `${SIGNAL_NONE_MEANS}. Not a warning either: most tools are simply new here` },
  { signal: 'unknown', meaning: 'it could not be read right now. Do not proceed on this answer' },
  { signal: 'pending', meaning: 'people have spoken and none of them counts yet (a person counts after the days your policy applies). Before Etap 11 this read `trusted`' },
  { signal: 'mixed', meaning: 'people on both sides: some trust it, some are against it, and it is not Disputed. Read `people`, each with its `side`' },
  { signal: 'against', meaning: 'only people against it, and it is not Disputed (one person, or too little behind them)' },
  { signal: 'disputed', meaning: 'Disputed by the tier rule (`disputed: true`): at least 2 people against, 0.05 tTRUST behind them, and at least one in three of everyone who counts' },
]

/** `maxPeopleAgainst`, in the machine surfaces' own words: /docs, llms.txt, SKILL.md. */
export const GATE_MAX_AGAINST_MEANING =
  '`maxPeopleAgainst` (with `minPeople` or `minPeopleITrust`): the most people against it, who count, that you accept. ' +
  '`0` = nobody may be against it. Left out = no limit on the number, but a Disputed item is denied; pass it to let a Disputed item ' +
  'through under exactly your limit. `minTier` needs none: a Disputed item is never Established or Verified, so `minTier` always denies it.'
