/**
 * Etap 16, the hard rule: what a person pastes stays in their browser. What `readPasted` returns is
 * all the page may use, so every secret put in a pasted text is looked for in everything it returns
 * (and in everything it logs or throws). The harness checks the same against the page's own requests.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { readPasted } from '../map-read'
import { parseItemAddress } from '../item-address'

const SECRETS = [
  'sk-live-4f9aSECRET', 'ghp_SECRETtokenSECRETtoken', 'Bearer-SECRET-123', 'secret-path-9c1d', 'secret-query-77aa', 'hunter2SECRET',
  'SECRET-arg-value', '/Users/me/SECRET-folder', 'SECRET_ENV_NAME', 'secret-server-name', 'eyJhbGciSECRET.eyJzdWIiSECRET.sigSECRETabc', 'secret-user',
]
const [KEY, GH, BEARER, PATHPART, QUERY, PASS, ARG, FOLDER, ENVNAME, SERVERNAME, JWT, USER] = SECRETS

const TEXTS: Record<string, string> = {
  'a Claude config': JSON.stringify({ mcpServers: {
    [SERVERNAME]: { command: 'npx', args: ['-y', '@playwright/mcp@latest', '--token', ARG], env: { [ENVNAME]: KEY } },
    b: { type: 'http', url: `https://mcp.example.dev/s/${PATHPART}/mcp?key=${QUERY}`, headers: { Authorization: BEARER } },
    c: { url: `https://${USER}:${PASS}@mcp.example.dev/mcp` },
    d: { command: 'npx', args: ['--api-key', KEY, 'tavily-mcp'] },
    e: { command: 'docker', args: ['run', '-i', '--rm', '-e', `T=${GH}`, '-v', `${FOLDER}:/data`, 'acme/tool', ARG] },
    f: { command: `${FOLDER}/bin/server`, args: [ARG] },
    g: { command: 'npx', args: ['-y', 'mcp-remote', `https://mcp.other.dev/${PATHPART}`, '--header', BEARER] },
    h: { command: 'uvx', args: ['mcp-server-git', '--repository', FOLDER] },
    i: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem', FOLDER] },
  } }),
  'the same, broken': `{"mcpServers": {"${SERVERNAME}": {"command": "npx", "env": {"${ENVNAME}": "${KEY}"`,
  'a config with comments': `{ // ${KEY}\n "servers": { "x": { "url": "https://mcp.example.dev/${PATHPART}" }, }, }`,
  'Codex\'s TOML': `[mcp_servers.${SERVERNAME}]\ncommand = "npx"\nargs = ["-y", "tavily-mcp", "${ARG}"]\nenv = { ${ENVNAME} = "${KEY}" }\n[mcp_servers.${SERVERNAME}.env]\n${ENVNAME} = "${KEY}"\n`,
  'a list with keys between': `github.com/vercel/ai\n${ENVNAME}=${KEY}\n${JWT}\nhttps://mcp.example.dev/${PATHPART}?k=${QUERY}\nhttps://${USER}:${PASS}@example.dev/x\n${USER}@example.dev\nAuthorization: ${BEARER}\ncurl -H ${BEARER} https://api.example.dev/${PATHPART}\n`,
  'a command': `claude mcp add ${SERVERNAME} -e ${ENVNAME}=${KEY} -- npx -y tavily-mcp --token ${ARG}`,
  'a repository link with a token': `https://github.com/acme/tool?token=${QUERY}#${KEY}`,
  'a package.json': JSON.stringify({ name: SERVERNAME, scripts: { x: `echo ${KEY}` }, dependencies: { viem: '^2', x: `git+https://${GH}@github.com/acme/tool.git`, y: `https://host.dev/${PATHPART}.tgz` } }),
}

afterEach(() => vi.restoreAllMocks())

describe('nothing private leaves the box', () => {
  for (const [name, text] of Object.entries(TEXTS)) {
    it(name, () => {
      const said: unknown[] = []
      for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, m).mockImplementation((...a) => { said.push(a) })
      const out = readPasted(text)
      const all = JSON.stringify([out, said]).toLowerCase()
      for (const s of SECRETS) expect(all, s).not.toContain(s.toLowerCase())
      expect(said).toEqual([])
      // What does come out is public addresses, each one the address parser gives back as it is.
      const tools = out.kind === 'repo' ? [`github.com/${out.repo}`] : out.read.tools.map((t) => t.address)
      for (const a of tools) { const p = parseItemAddress(a); expect(p.status === 'item' && p.item.address).toBe(a) }
    })
  }
  it('and the tools are still found (the test above is not passing on nothing)', () => {
    const p = readPasted(TEXTS['a Claude config'])
    expect(p.kind === 'tools' && p.read.tools.map((t) => t.address)).toEqual([
      'github.com/microsoft/playwright-mcp', 'mcp.example.dev', 'hub.docker.com/r/acme/tool', 'mcp.other.dev', 'github.com/modelcontextprotocol/servers',
    ])
  })
})
