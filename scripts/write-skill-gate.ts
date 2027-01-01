/**
 * Writes the trust gate's examples into SKILL.md from src/lib/gate-example.ts (captured by
 * scripts/capture-gate-example.ts) — the main answer, one answer per kind of address question
 * (Etap 13) and one per id form (Etap 9), never hand-typed — and the "make your agent ask first"
 * block from src/lib/gate-docs.ts. Run from the repo root, after a capture:
 *   node --experimental-strip-types scripts/write-skill-gate.ts
 * gate-example.test.ts checks SKILL.md carries exactly these.
 */
import { readFileSync, writeFileSync } from 'node:fs'
// A computed path: node strips the types at run time; the type-check doesn't follow it.
const modulePath = new URL('../src/lib/gate-example.ts', import.meta.url).href
const { EXAMPLE_GATE, GATE_ID_EXAMPLES, GATE_ADDRESS_EXAMPLES } = (await import(modulePath)) as typeof import('../src/lib/gate-example')
const docsPath = new URL('../src/lib/gate-docs.ts', import.meta.url).href
const DOCS = (await import(docsPath)) as typeof import('../src/lib/gate-docs')
const SITE = 'https://agentscore-gilt.vercel.app'
let s = readFileSync('SKILL.md', 'utf8')
// 1. the main example's JSON block
const a = s.indexOf('Real response (Captain Dackie):')
const b = s.indexOf('- `data.decision` is `allow`')
if (a < 0 || b < 0) throw new Error('anchors')
s = s.slice(0, a) + 'Real response (Captain Dackie):\n\n```json\n' + JSON.stringify(EXAMPLE_GATE.answer, null, 2) + '\n```\n\n' + s.slice(b)
// 2. the generated sections, after the gate's bullet list: any address, any id, make your agent ask first
const START = '### Any address'
const END = '## The full trust breakdown'
const section = [
  '### Any address',
  '',
  '`q` (and `address` or `agentId` over MCP) is the address of a tool — `github.com/owner/repo`, `npmjs.com/package/name`, `pypi.org/project/name`, an MCP server URL, a website — or an agent id (below). AgentScore never fetches the address. An address nobody has said anything about is `deny` with `signal: "none"`: not an error. ' + DOCS.SIGNAL_NONE_LINE,
  '',
  DOCS.GATE_COMMAND_MEANING,
  '',
  `### ${DOCS.GATE_POLICIES_HEADING}`,
  '',
  '| The question | The policy | The answer | Where it fits |',
  '|---|---|---|---|',
  ...DOCS.GATE_POLICIES.map((p) => `| ${p.question} | \`${p.param}\` | ${p.allow} | ${p.fits} |`),
  '',
  DOCS.GATE_WARNINGS_POLICY_MEANING,
  '',
  '### Real responses',
  '',
  'One real response per kind of question (`data` only):',
  '',
  ...GATE_ADDRESS_EXAMPLES.flatMap((ex) => [
    `**${ex.what}**`,
    '',
    '```bash',
    `curl "${SITE}${ex.request}"`,
    '```',
    '',
    '```json',
    JSON.stringify(ex.data),
    '```',
    '',
  ]),
  '### What its registry says',
  '',
  `\`${DOCS.GATE_FACTS_FIELDS}\`: ${DOCS.GATE_FACTS_MEANING}`,
  '',
  `\`warnings\`: ${DOCS.GATE_WARNINGS_MEANING}${DOCS.GATE_NO_WARNING_LINE}`,
  '',
  DOCS.GATE_HOLD_MEANING,
  '',
  DOCS.GATE_DENY_ON_MEANING,
  '',
  `\`${DOCS.GATE_RELATED_FIELDS}\`: ${DOCS.GATE_RELATED_MEANING}`,
  '',
  '### A whole config in one call',
  '',
  DOCS.GATE_BATCH_MEANING,
  '',
  '```bash',
  DOCS.GATE_BATCH_CURL,
  '```',
  '',
  '### Any id',
  '',
  '`:id` (and `agentId` over MCP) is the agent\'s Intuition term id, its ERC-8004 id (`8453:1380` or the CAIP form), the wallet that registered it, or its exact name — percent-encode it in the path. `data.agentId` is the term id the decision is about. If more than one agent fits, the answer is `unknown` with `data.candidates` (ask again with one term id) — never a guess between them.',
  '',
  'One real response per id form (`data` only):',
  '',
  ...GATE_ID_EXAMPLES.flatMap((ex) => [
    `**${ex.form}**`,
    '',
    '```bash',
    `curl "${SITE}${ex.request}"`,
    '```',
    '',
    '```json',
    JSON.stringify(ex.data),
    '```',
    '',
  ]),
  `A ~20-line client to paste (fetch only, no dependencies; \`unknown\` and an unreachable AgentScore are both a no): [examples/trust-gate.ts](https://github.com/Kryptoremontier/agentscore/blob/main/examples/trust-gate.ts)`,
  '',
  '### Make your agent ask first',
  '',
  DOCS.GATE_SCOPE,
  '',
  `MCP server, one tool (Streamable HTTP): \`${DOCS.MCP_GATE_SERVER_URL}\``,
  '',
  `${DOCS.MCP_GATE_SERVER_WORDS} Its whole tool list is under ${DOCS.MCP_GATE_TOOLS_LIST_MAX} characters. This is the one to add first.`,
  '',
  `Claude Code ([its MCP documentation](${DOCS.CLAUDE_CODE_MCP_DOCS})):`,
  '',
  '```bash',
  DOCS.CLAUDE_CODE_ADD,
  '```',
  '',
  `Or, for everyone who opens the repository, \`${DOCS.CLAUDE_CODE_PROJECT_FILE}\` at its root:`,
  '',
  '```json',
  DOCS.CLAUDE_CODE_PROJECT_JSON,
  '```',
  '',
  `Check it with \`${DOCS.CLAUDE_CODE_CHECK}\`.`,
  '',
  DOCS.CURSOR_NOT_VERIFIED,
  '',
  DOCS.ASK_FIRST_LINE_WORDS,
  '',
  '```markdown',
  DOCS.ASK_FIRST_LINE,
  '```',
  '',
  DOCS.SAY_AFTER_LINE_WORDS,
  '',
  '```markdown',
  DOCS.SAY_AFTER_LINE,
  '```',
  '',
  DOCS.GATE_CURL_WORDS,
  '',
  '```bash',
  DOCS.GATE_CURL,
  '```',
  '',
  `MCP server, every tool (Streamable HTTP): \`${DOCS.MCP_SERVER_URL}\``,
  '',
  DOCS.MCP_ALL_SERVER_WORDS,
  '',
  '```bash',
  DOCS.CLAUDE_CODE_ADD_ALL,
  '```',
  '',
  `Every field of an answer: [${DOCS.GATE_ANSWER_DOCS_URL}](${DOCS.GATE_ANSWER_DOCS_URL}) (JSON Schema: ${DOCS.GATE_ANSWER_SCHEMA_URL}).`,
  '',
  DOCS.ASK_FIRST_RULE_WORDS,
  '',
  '```markdown',
  DOCS.ASK_FIRST_RULE,
  '```',
  '',
  '',
].join('\n')
const i = s.indexOf(START)
const j = s.indexOf(END)
if (j < 0) throw new Error('end anchor')
s = (i >= 0 ? s.slice(0, i) : s.slice(0, j)) + section + s.slice(j)
writeFileSync('SKILL.md', s)
console.log('SKILL.md updated')
