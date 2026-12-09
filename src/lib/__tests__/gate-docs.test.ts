/**
 * Etap 13 — what a builder pastes (lib/gate-docs.ts) is one source for /llms.txt, SKILL.md and
 * /docs, and a command is printed only for a tool whose own documentation was read.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  ASK_FIRST_RULE, CLAUDE_CODE_ADD, CLAUDE_CODE_CHECK, CLAUDE_CODE_MCP_DOCS, CLAUDE_CODE_PROJECT_FILE, CLAUDE_CODE_PROJECT_JSON,
  CURSOR_NOT_VERIFIED, GATE_SIGNAL_MEANINGS, MCP_SERVER_URL,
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
    expect(CLAUDE_CODE_ADD).toBe(`claude mcp add --transport http agentscore ${MCP_SERVER_URL}`)
    expect(JSON.parse(CLAUDE_CODE_PROJECT_JSON)).toEqual({ mcpServers: { agentscore: { type: 'http', url: MCP_SERVER_URL } } })
    expect(CLAUDE_CODE_PROJECT_FILE).toBe('.mcp.json')
    expect(CLAUDE_CODE_CHECK).toBe('claude mcp get agentscore')
    expect(CLAUDE_CODE_MCP_DOCS).toBe('https://code.claude.com/docs/en/mcp')
  })

  it('Cursor: no command, no config file and no deeplink is printed, because its documentation was not read', () => {
    expect(CURSOR_NOT_VERIFIED).toMatch(/No Cursor command is printed here/)
    expect(CURSOR_NOT_VERIFIED).not.toMatch(/mcp\.json|cursor:\/\/|npx|\.cursor/)
    const everywhere = [readFileSync('SKILL.md', 'utf8'), readFileSync('src/app/docs/page.tsx', 'utf8'), readFileSync('src/app/llms.txt/route.ts', 'utf8'), readFileSync('src/lib/gate-docs.ts', 'utf8')]
    for (const text of everywhere) expect(text).not.toMatch(/\.cursor\/|cursor:\/\//)
  })
})

describe('the standing rule', () => {
  it('names the tool, the moment, each answer and what to hand the human', () => {
    expect(ASK_FIRST_RULE).toMatch(/^## Ask AgentScore first\n/)
    expect(ASK_FIRST_RULE).toContain('`should_i_trust`')
    for (const word of ['`allow`', '`deny`', '`unknown`', '`signal: "none"`', '`summary`', '`sayUrl`']) expect(ASK_FIRST_RULE).toContain(word)
    expect(ASK_FIRST_RULE).toMatch(/That is not a warning/)
    expect(ASK_FIRST_RULE).toMatch(/`unknown`: the answer could not be read\. Do not go on because of it/)
  })

  it('says nothing about money', () => {
    expect(ASK_FIRST_RULE).not.toMatch(/price|stake|pay for|buy|sell|token|tTRUST/i)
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
    expect(text).toContain(`MCP server (Streamable HTTP): ${MCP_SERVER_URL}`)
    expect(text).toContain(`  ${CLAUDE_CODE_ADD}`)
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
    expect(skill).toContain(`\`\`\`json\n${CLAUDE_CODE_PROJECT_JSON}\n\`\`\``)
    expect(skill).toContain(CURSOR_NOT_VERIFIED)
    expect(skill).toContain(ASK_FIRST_RULE)
  })

  it('/docs renders them from the module, never typed a second time', () => {
    const docs = readFileSync('src/app/docs/page.tsx', 'utf8')
    for (const name of ['MCP_SERVER_URL', 'CLAUDE_CODE_ADD', 'CLAUDE_CODE_PROJECT_JSON', 'CLAUDE_CODE_CHECK', 'CURSOR_NOT_VERIFIED', 'ASK_FIRST_RULE', 'GATE_SIGNAL_MEANINGS']) {
      expect(docs, name).toContain(`{${name}`)
    }
    expect(docs).not.toContain('claude mcp add')
    expect(docs).not.toContain('## Ask AgentScore first')
  })

  it('the module imports nothing, so the SKILL.md writer can load it with plain node', () => {
    expect(readFileSync('src/lib/gate-docs.ts', 'utf8')).not.toMatch(/^import /m)
  })
})
