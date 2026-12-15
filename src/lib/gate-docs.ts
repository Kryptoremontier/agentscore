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

/** The MCP endpoint (Streamable HTTP; mcp-handler under /api/mcp). */
export const MCP_SERVER_URL = `${SITE}/api/mcp/mcp`

/** Claude Code — https://code.claude.com/docs/en/mcp, read 2026-12-08: `claude mcp add --transport http <name> <url>`. */
export const CLAUDE_CODE_MCP_DOCS = 'https://code.claude.com/docs/en/mcp'
export const CLAUDE_CODE_ADD = `claude mcp add --transport http agentscore ${MCP_SERVER_URL}`
/** The same server for everyone who opens the repository: `.mcp.json` at its root (project scope, same page). */
export const CLAUDE_CODE_PROJECT_FILE = '.mcp.json'
export const CLAUDE_CODE_PROJECT_JSON = JSON.stringify({ mcpServers: { agentscore: { type: 'http', url: MCP_SERVER_URL } } }, null, 2)
export const CLAUDE_CODE_CHECK = 'claude mcp get agentscore'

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
 * /docs and the MCP tool. A context is shown under one name and is one atom on Intuition; for some the
 * two differ, and `area` takes either.
 */
export const GATE_AREA_LABELS_FIELDS = 'areaLabels [{ area, onChainLabel, termId }]'
export const GATE_AREA_LABELS_MEANING =
  'every trust context the answer names (the policy\'s `area`, `areas`, `areasAgainst`, each person\'s `context`), with the name answers use (`area`), ' +
  'the label of its atom on Intuition (`onChainLabel`) and that atom\'s term id (`termId`, the same on testnet and mainnet). ' +
  'For most contexts the two names are the same; "Payments / Commerce" is the atom `payment`. ' +
  'In a request `area` takes either name, in any letter case (`area=payment` and `area=Payments / Commerce` are one policy), and every answer uses the first. ' +
  'An answer that names no context has an empty list. It changes no count and no decision.'
/** The page that shows a decision live: the same answer, read again every few seconds. */
export const GATE_LIVE_PAGE = `${SITE}/gate`
export const GATE_LIVE_PAGE_EXAMPLE = `${SITE}/gate?q=github.com/intuition-box/ARP&minPeople=1`

/** Where "Make your agent ask first" is on /docs: the block's anchor, inside the API & MCP tab. */
export const ASK_FIRST_ANCHOR = 'ask-first'
export const ASK_FIRST_HREF = `/docs#${ASK_FIRST_ANCHOR}`

/**
 * The standing rule, for the builder's own CLAUDE.md, AGENTS.md or rules file. It names the tool,
 * the moment, what each answer means and what to hand the human afterwards.
 */
export const ASK_FIRST_RULE = [
  '## Ask AgentScore first',
  '',
  'Before you add an MCP server, a skill or a plugin, and before you call or pay a tool or an agent',
  'you have not used in this project, call `should_i_trust` with its address',
  '(for example `github.com/owner/repo`, `npmjs.com/package/name` or the MCP server\'s URL).',
  '',
  '- `allow`: go on.',
  '- `deny`: stop and tell me the `summary`. `signal: "none"` means nobody has said anything about it',
  '  yet. That is not a warning; ask me whether to go on.',
  '- `unknown`: the answer could not be read. Do not go on because of it; ask again or ask me.',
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
  { signal: 'none', meaning: 'nobody has said anything about it yet. Not a warning: most tools are simply new here' },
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
