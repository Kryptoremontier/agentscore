/**
 * Etap 13 — what a builder pastes (lib/gate-docs.ts) is one source for /llms.txt, SKILL.md and
 * /docs, and a command is printed only for a tool whose own documentation was read.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  ASK_FIRST_LINE, ASK_FIRST_RULE, CLAUDE_CODE_ADD, CLAUDE_CODE_ADD_ALL, CLAUDE_CODE_CHECK, GATE_CURL, GATE_SCOPE, CLAUDE_CODE_MCP_DOCS, CLAUDE_CODE_PROJECT_FILE, CLAUDE_CODE_PROJECT_JSON,
  CURSOR_NOT_VERIFIED, GATE_ANSWER_FIELDS, GATE_SIGNAL_MEANINGS, MCP_GATE_SERVER_URL, MCP_SERVER_URL, SIGNAL_NONE_LINE, SIGNAL_NONE_MEANS,
} from '../gate-docs'
import { SITE_URL } from '../site'
import { GATE_SIGNALS, GATE_SIGNALS_RESERVED } from '../trust-gate'

const llmsText = async () => (await (await import('@/app/llms.txt/route')).GET()).text()

describe('the MCP server a builder adds', () => {
  it('is this site\'s Streamable HTTP endpoint, the route that exists in the app', () => {
    expect(MCP_SERVER_URL).toBe(`${SITE_URL}/api/mcp/mcp`)
    expect(readFileSync('src/app/api/mcp/[transport]/route.ts', 'utf8')).toContain("basePath: '/api/mcp'")
  })

  it('Claude Code: the command and the project file name the same server, in the shape its documentation gives', () => {
    // Etap 14f: the server recommended first is the one-tool server; every tool is its own command, under its own name.
    expect(CLAUDE_CODE_ADD).toBe(`claude mcp add --transport http agentscore ${MCP_GATE_SERVER_URL}`)
    expect(CLAUDE_CODE_ADD_ALL).toBe(`claude mcp add --transport http agentscore-all ${MCP_SERVER_URL}`)
    expect(JSON.parse(CLAUDE_CODE_PROJECT_JSON)).toEqual({ mcpServers: { agentscore: { type: 'http', url: MCP_GATE_SERVER_URL } } })
    expect(CLAUDE_CODE_PROJECT_FILE).toBe('.mcp.json')
    expect(CLAUDE_CODE_CHECK).toBe('claude mcp get agentscore')
    expect(CLAUDE_CODE_MCP_DOCS).toBe('https://code.claude.com/docs/en/mcp')
  })

  it('Cursor: one sentence, the same on every surface; no command, no config file and no deeplink (none was read on its documentation)', () => {
    expect(CURSOR_NOT_VERIFIED).toBe("Cursor: add a remote MCP server with the URL above, as Cursor's MCP documentation describes.")
    expect(CURSOR_NOT_VERIFIED).not.toMatch(/mcp\.json|cursor:\/\/|npx|\.cursor/)
    for (const file of ['README.md', 'SKILL.md']) {
      const text = readFileSync(file, 'utf8')
      expect(text).toContain(CURSOR_NOT_VERIFIED)
      expect(text).not.toMatch(/could not be read when/)
    }
    const everywhere = [readFileSync('SKILL.md', 'utf8'), readFileSync('README.md', 'utf8'), readFileSync('src/app/docs/page.tsx', 'utf8'), readFileSync('src/app/llms.txt/route.ts', 'utf8'), readFileSync('src/lib/gate-docs.ts', 'utf8')]
    for (const text of everywhere) expect(text).not.toMatch(/\.cursor\/|cursor:\/\//)
  })
})

describe('the standing rule', () => {
  it('names the tool, the moment, each answer and what to hand the human', () => {
    expect(ASK_FIRST_RULE).toMatch(/^## Ask AgentScore first\n/)
    expect(ASK_FIRST_RULE).toContain('`should_i_trust`')
    for (const word of ['`allow`', '`deny`', '`unknown`', '`signal: "none"`', '`summary`', '`sayUrl`']) expect(ASK_FIRST_RULE).toContain(word)
    // Etap 17: "none" is no word about safety, and the rule says so in the one sentence every document uses.
    expect(ASK_FIRST_RULE).toContain('`signal: "none"` means that ' + SIGNAL_NONE_MEANS + '. Ask me whether to go on.')
    expect(ASK_FIRST_RULE).toMatch(/`unknown`: the answer could not be read\. Do not go on because of it/)
  })

  it('says nothing about money', () => {
    expect(ASK_FIRST_RULE).not.toMatch(/price|stake|pay for|buy|sell|token|tTRUST/i)
  })
})

describe('what agents report, and the live page', () => {
  it('the usage sentence is one source: /llms.txt, SKILL.md, /docs and the MCP tool carry it', async () => {
    const { GATE_USAGE_FIELDS, GATE_USAGE_MEANING } = await import('../gate-docs')
    const { ARP_URL } = await import('../arp-usage')
    expect(GATE_USAGE_FIELDS).toBe('{ source: "arp", worked, failed, topReason, readAt }')
    expect(GATE_USAGE_MEANING).toContain(ARP_URL)
    expect(GATE_USAGE_MEANING).toMatch(/`null` means the reports could not be read, never zero\./)
    expect(GATE_USAGE_MEANING).toMatch(/It never enters the people count, the tier or the decision\.$/)
    expect(await llmsText()).toContain(GATE_USAGE_MEANING.replace(/`/g, '"'))
    expect(readFileSync('SKILL.md', 'utf8')).toContain(`\`data.usage\` \`${GATE_USAGE_FIELDS}\`: ${GATE_USAGE_MEANING}`)
    expect(readFileSync('src/app/docs/page.tsx', 'utf8')).toMatch(/<code>usage<\/code> <code>\{GATE_USAGE_FIELDS\}<\/code>: \{GATE_USAGE_MEANING/)
    // Etap 14f: the MCP description links to the list of fields; the list carries the sentence.
    expect(GATE_ANSWER_FIELDS.find((f) => f.name === 'usage')!.meaning).toBe(GATE_USAGE_MEANING)
  })
  it('Etap 14c: the labels, in the same words on all four, declared and never a rating', async () => {
    const { GATE_LABELS_FIELDS, GATE_LABELS_MEANING } = await import('../gate-docs')
    expect(GATE_LABELS_FIELDS).toBe('kind, category { id, name, source, words } | null, categoryStatus')
    expect(GATE_LABELS_MEANING).toMatch(/A category is declared, not a rating: nobody types one, no code guesses one, and it never enters the people count, the tier or the decision\./)
    expect(GATE_LABELS_MEANING).toMatch(/"unread" \(the read failed: never "none", never a guess\)/)
    expect(await llmsText()).toContain(GATE_LABELS_MEANING.replace(/`/g, '"'))
    expect(readFileSync('SKILL.md', 'utf8')).toContain(`(\`${GATE_LABELS_FIELDS}\`; also on every agent object): ${GATE_LABELS_MEANING}`)
    expect(readFileSync('src/app/docs/page.tsx', 'utf8')).toMatch(/<code>\{GATE_LABELS_FIELDS\}<\/code>[^:]*: \{GATE_LABELS_MEANING/)
    expect(GATE_ANSWER_FIELDS.find((f) => f.name === 'kind')!.meaning).toContain(GATE_LABELS_MEANING)
  })

  it('the live page is linked with a real address and a policy, on this site', async () => {
    const { GATE_LIVE_PAGE, GATE_LIVE_PAGE_EXAMPLE, ASK_FIRST_HREF } = await import('../gate-docs')
    const { gatePagePath } = await import('../gate-page')
    const { LANDING_GATE_ADDRESS, LANDING_GATE_POLICY } = await import('../landing-data')
    const { gatePolicyQuery } = await import('../gate-page')
    expect(GATE_LIVE_PAGE).toBe(`${SITE_URL}/gate`)
    expect(GATE_LIVE_PAGE_EXAMPLE).toBe(`${SITE_URL}${gatePagePath(LANDING_GATE_ADDRESS, gatePolicyQuery(LANDING_GATE_POLICY))}`)
    expect(await llmsText()).toContain(GATE_LIVE_PAGE_EXAMPLE)
    expect(readFileSync('SKILL.md', 'utf8')).toContain(GATE_LIVE_PAGE_EXAMPLE)
    expect(readFileSync('src/app/docs/page.tsx', 'utf8')).toContain('href={GATE_LIVE_PAGE_EXAMPLE}')
    expect(ASK_FIRST_HREF).toBe('/docs#ask-first')
  })
})

describe('what each signal means', () => {
  it('covers the signals the gate returns, then the reserved ones, marked', () => {
    expect(GATE_SIGNAL_MEANINGS.filter((m) => !m.reserved).map((m) => m.signal)).toEqual([...GATE_SIGNALS])
    expect(GATE_SIGNAL_MEANINGS.filter((m) => m.reserved).map((m) => m.signal)).toEqual([...GATE_SIGNALS_RESERVED])
    for (const m of GATE_SIGNAL_MEANINGS.filter((x) => x.reserved)) expect(m.meaning).toMatch(/^reserved: /)
    expect(GATE_SIGNAL_MEANINGS.find((m) => m.signal === 'none')!.meaning).toMatch(/Not a warning/)
    expect(GATE_SIGNAL_MEANINGS.find((m) => m.signal === 'unknown')!.meaning).toMatch(/Do not proceed on this answer/)
  })
})

describe('every surface carries the same words', () => {
  it('/llms.txt', async () => {
    const text = await llmsText()
    expect(text).toContain(`MCP server, one tool (Streamable HTTP): ${MCP_GATE_SERVER_URL}`)
    expect(text).toContain(`MCP server, every tool (Streamable HTTP): ${MCP_SERVER_URL}`)
    expect(text.indexOf(MCP_GATE_SERVER_URL)).toBeLessThan(text.indexOf(MCP_SERVER_URL)) // the one-tool server first
    expect(text).toContain(`  ${CLAUDE_CODE_ADD}`)
    expect(text).toContain(`  ${CLAUDE_CODE_ADD_ALL}`)
    expect(text).toContain(`  ${ASK_FIRST_LINE}`)
    expect(text).toContain(GATE_SCOPE)
    expect(text).toContain(`  ${GATE_CURL}`)
    expect(text).toContain(CLAUDE_CODE_PROJECT_JSON.split('\n').map((l) => `  ${l}`).join('\n'))
    expect(text).toContain(CLAUDE_CODE_CHECK)
    expect(text).toContain(CURSOR_NOT_VERIFIED)
    expect(text).toContain(ASK_FIRST_RULE)
    for (const m of GATE_SIGNAL_MEANINGS) expect(text).toContain(`"${m.signal}" = `)
  })

  it('SKILL.md (written by scripts/write-skill-gate.ts)', () => {
    const skill = readFileSync('SKILL.md', 'utf8')
    expect(skill).toContain('### Make your agent ask first')
    expect(skill).toContain(`\`\`\`bash\n${CLAUDE_CODE_ADD}\n\`\`\``)
    expect(skill).toContain(`\`\`\`bash\n${CLAUDE_CODE_ADD_ALL}\n\`\`\``)
    expect(skill).toContain(`\`\`\`bash\n${GATE_CURL}\n\`\`\``)
    expect(skill).toContain(`\`\`\`markdown\n${ASK_FIRST_LINE}\n\`\`\``)
    expect(skill).toContain(GATE_SCOPE)
    expect(skill.indexOf(MCP_GATE_SERVER_URL)).toBeGreaterThan(-1)
    expect(skill).toContain(`\`\`\`json\n${CLAUDE_CODE_PROJECT_JSON}\n\`\`\``)
    expect(skill).toContain(CURSOR_NOT_VERIFIED)
    expect(skill).toContain(ASK_FIRST_RULE)
  })

  it('/docs renders them from the module, never typed a second time', () => {
    const docs = readFileSync('src/app/docs/page.tsx', 'utf8')
    for (const name of ['MCP_GATE_SERVER_URL', 'CLAUDE_CODE_ADD_ALL', 'ASK_FIRST_LINE', 'GATE_SCOPE', 'GATE_CURL', 'MCP_SERVER_URL', 'CLAUDE_CODE_ADD', 'CLAUDE_CODE_PROJECT_JSON', 'CLAUDE_CODE_CHECK', 'CURSOR_NOT_VERIFIED', 'ASK_FIRST_RULE', 'GATE_SIGNAL_MEANINGS']) {
      expect(docs, name).toContain(`{${name}`)
    }
    expect(docs).not.toContain('claude mcp add')
    expect(docs).not.toContain('## Ask AgentScore first')
  })

  it('the module imports nothing, so the SKILL.md writer can load it with plain node', () => {
    expect(readFileSync('src/lib/gate-docs.ts', 'utf8')).not.toMatch(/^import /m)
  })
})

describe('Etap 17: signal "none" says nothing about safety, in one sentence from one constant', () => {
  it('the sentence', () => {
    expect(SIGNAL_NONE_LINE).toBe('signal "none" means that nobody has spoken about it yet, which says nothing about whether it is safe.')
    expect(SIGNAL_NONE_LINE).toBe(`signal "none" means that ${SIGNAL_NONE_MEANS}.`)
    // One sentence.
    expect(SIGNAL_NONE_LINE.match(/[.!?](?:\s|$)/g)).toHaveLength(1)
  })
  it('llms.txt, SKILL.md, /docs and the MCP description all carry it', async () => {
    const { MCP_TOOL_TEXT } = await import('../mcp-tool-text')
    expect(await llmsText()).toContain(SIGNAL_NONE_LINE)
    expect(await llmsText()).toContain(`"none" = ${SIGNAL_NONE_MEANS}`)
    const skill = readFileSync('SKILL.md', 'utf8')
    expect(skill).toContain(SIGNAL_NONE_LINE)
    expect(skill).toContain(`\`none\` = ${SIGNAL_NONE_MEANS}`)
    expect(readFileSync('src/app/docs/page.tsx', 'utf8')).toContain('{SIGNAL_NONE_LINE}')
    expect(MCP_TOOL_TEXT.should_i_trust.description).toContain(`"none" means ${SIGNAL_NONE_MEANS}.`)
    expect(GATE_SIGNAL_MEANINGS.find((m) => m.signal === 'none')!.meaning.startsWith(SIGNAL_NONE_MEANS)).toBe(true)
  })
  it('no document for agents calls such an address fine', async () => {
    for (const text of [await llmsText(), readFileSync('SKILL.md', 'utf8'), ASK_FIRST_RULE]) {
      expect(text).not.toMatch(/the address\s+is fine/)
    }
  })
})
