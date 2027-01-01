/** Etap 16: what a config or a package file runs on, and what is never taken out of it. */
import { describe, it, expect } from 'vitest'
import { packageLedger,
  addressOfCommand, addressOfServer, joinRead, packageNameOf, parseJsonc, parseTomlTables, readMcpConfig, readPackageJson,
  readPasted, readPyproject, readRequirements, NOTHING_READ, VIA_MAX,
} from '../map-read'

const addresses = (r: { tools: Array<{ address: string }> } | null) => r?.tools.map((t) => t.address)
const cmd = (line: string) => { const [c, ...a] = line.split(' '); return addressOfCommand(c, a) }

describe('a command names its tool through a runner', () => {
  it.each([
    ['npx -y @playwright/mcp@latest', 'github.com/microsoft/playwright-mcp'],
    ['npx @modelcontextprotocol/server-filesystem /Users/me/secret-folder', 'github.com/modelcontextprotocol/servers'],
    ['npx --yes --package=firecrawl-mcp firecrawl-mcp', 'npmjs.com/package/firecrawl-mcp'],
    ['npx -p @scope/tool@1.2.3 run-it', 'npmjs.com/package/@scope/tool'],
    ['/usr/local/bin/npx -y exa-mcp-server', 'npmjs.com/package/exa-mcp-server'],
    ['bunx tavily-mcp', 'npmjs.com/package/tavily-mcp'],
    ['pnpm dlx tavily-mcp', 'npmjs.com/package/tavily-mcp'],
    ['npm exec -- tavily-mcp', 'npmjs.com/package/tavily-mcp'],
    ['cmd /c npx -y tavily-mcp', 'npmjs.com/package/tavily-mcp'],
    ['npx -y mcp-remote https://mcp.sentry.dev/mcp', 'github.com/getsentry/sentry-mcp'],
    ['npx -y mcp-remote@0.1.2 https://mcp.linear.app/sse', 'mcp.linear.app'],
    ['uvx mcp-server-git --repository /home/me/work', 'github.com/modelcontextprotocol/servers'],
    ['uvx --from git+https://github.com/oraios/serena@v1 serena start', 'github.com/oraios/serena'],
    ['uvx Some_Tool[cli]', 'pypi.org/project/some-tool'],
    ['pipx run duckduckgo-mcp-server', 'pypi.org/project/duckduckgo-mcp-server'],
    ['docker run -i --rm -e GITHUB_TOKEN ghcr.io/github/github-mcp-server:latest', 'github.com/github/github-mcp-server'],
    ['docker run -i --rm --env=K=v acme/tool:1.0 --flag', 'hub.docker.com/r/acme/tool'],
  ])('%s', (line, address) => expect((cmd(line) as { address: string }).address).toBe(address))

  it('a package that belongs to a listed tool keeps its own registry page beside the tool (Etap 17, run B)', () => {
    // People speak about the tool; a registry can only be asked about the package that is installed.
    expect(cmd('npx -y @playwright/mcp@latest')).toEqual({ address: 'github.com/microsoft/playwright-mcp', via: 'npmjs.com/package/@playwright/mcp' })
    expect(cmd('npx @modelcontextprotocol/server-filesystem /Users/me/secret-folder')).toEqual({ address: 'github.com/modelcontextprotocol/servers', via: 'npmjs.com/package/@modelcontextprotocol/server-filesystem' })
    expect(cmd('uvx mcp-server-git --repository /home/me/work')).toEqual({ address: 'github.com/modelcontextprotocol/servers', via: 'pypi.org/project/mcp-server-git' })
    // A package that is its own address has no second page; a server's host and an image name no package.
    expect(cmd('npx -y exa-mcp-server')).toEqual({ address: 'npmjs.com/package/exa-mcp-server' })
    // The bridge is a package that runs too: it is a question of its own, beside the server (Etap 20 A2).
    expect(cmd('npx -y mcp-remote@0.1.2 https://mcp.sentry.dev/mcp')).toEqual({ address: 'github.com/getsentry/sentry-mcp', more: [{ address: 'npmjs.com/package/mcp-remote', version: '0.1.2' }] })
    expect(cmd('docker run -i --rm -e GITHUB_TOKEN ghcr.io/github/github-mcp-server:latest')).toEqual({ address: 'github.com/github/github-mcp-server' })
  })
  it('two servers of one listed tool are one tool with both pages, at most VIA_MAX of them', () => {
    const config = { mcpServers: { files: { command: 'npx', args: ['@modelcontextprotocol/server-filesystem', '/tmp'] }, memory: { command: 'npx', args: ['@modelcontextprotocol/server-memory'] }, git: { command: 'uvx', args: ['mcp-server-git'] } } }
    expect(joinRead([readMcpConfig(JSON.stringify(config))!]).tools).toEqual([{
      address: 'github.com/modelcontextprotocol/servers', in: 'mcp',
      via: ['npmjs.com/package/@modelcontextprotocol/server-filesystem', 'npmjs.com/package/@modelcontextprotocol/server-memory', 'pypi.org/project/mcp-server-git'],
    }])
    const many = Array.from({ length: VIA_MAX + 3 }, (_, i) => ({ address: 'github.com/modelcontextprotocol/servers', in: 'mcp' as const, via: [`npmjs.com/package/p${i}`] }))
    const joined = joinRead([{ tools: many, own: 0, unnamed: 0 }]).tools
    expect(joined).toHaveLength(1)
    expect(joined[0].via).toHaveLength(VIA_MAX)
  })

  it('stops at the first argument it does not know: its value is never read as a package', () => {
    expect(cmd('npx --token sk-live-secret some-package')).toBe('unnamed')
    expect(cmd('uvx --api-key sk-live-secret some-package')).toBe('unnamed')
    expect(cmd('docker run --secret sk-live-secret acme/tool')).toBe('unnamed')
  })
  it.each(['node dist/index.js', 'python -m my_server', 'uv run server.py', './bin/server', '/opt/tools/mine', 'npx ./local', 'npx -y mcp-remote http://localhost:3000/mcp'])('%s runs from the person\'s own files', (line) =>
    expect(cmd(line)).toBe('own'))
  it('a command with no runner we know is not named', () => expect(cmd('some-binary serve')).toBe('unnamed'))
})

describe('a server\'s URL gives its host, never its path or query', () => {
  it('a host on the list is the listed tool, a subdomain rule included', () => {
    expect(addressOfServer('https://mcp.figma.com/mcp')).toEqual({ address: 'github.com/figma/mcp-server-guide' })
    expect(addressOfServer('https://observability.mcp.cloudflare.com/sse')).toEqual({ address: 'github.com/cloudflare/mcp-server-cloudflare' })
  })
  it('any other keeps the host alone', () => {
    expect(addressOfServer('https://mcp.example.dev/u/4f9a-private/mcp?key=abc')).toEqual({ address: 'mcp.example.dev' })
  })
  it.each(['http://localhost:8080/mcp', 'http://127.0.0.1/mcp', 'http://192.168.1.4/mcp', 'http://[::1]/mcp', 'https://tools.acme.internal/mcp', 'https://mcp.acme.dev:8443/mcp'])('%s has no public address', (u) =>
    expect(addressOfServer(u)).toBe('own'))
  it('a URL that is not a server\'s names nothing', () => expect(addressOfServer('file:///etc/passwd')).toBe('unnamed'))
})

describe('the config files', () => {
  const servers = { notion: { command: 'npx', args: ['-y', '@notionhq/notion-mcp-server'] }, mine: { command: 'node', args: ['x.js'] }, odd: { command: 'thing' } }
  it('reads every client\'s name for the table, nested or not', () => {
    for (const config of [{ mcpServers: servers }, { servers }, { mcp: { servers } }, { projects: { '/home/me': { mcpServers: servers } } }, { context_servers: servers }, servers]) {
      expect(readMcpConfig(JSON.stringify(config))).toEqual({ tools: [{ address: 'github.com/makenotion/notion-mcp-server', in: 'mcp', via: ['npmjs.com/package/@notionhq/notion-mcp-server'] }], own: 1, unnamed: 1, unread: ['odd'] })
    }
  })
  it('reads opencode\'s one-list command and its remote servers', () => {
    expect(addresses(readMcpConfig(JSON.stringify({ mcp: { a: { type: 'local', command: ['npx', '-y', 'tavily-mcp'] }, b: { type: 'remote', url: 'https://mcp.context7.com/mcp' } } }))))
      .toEqual(['npmjs.com/package/tavily-mcp', 'github.com/upstash/context7'])
  })
  it('allows comments and trailing commas, and keeps a // inside a string', () => {
    expect(parseJsonc('{ // note\n "u": "https://a.dev/x", /* b */ "l": [1,2,], }')).toEqual({ u: 'https://a.dev/x', l: [1, 2] })
    expect(parseJsonc('not json')).toBeUndefined()
    expect(readMcpConfig('nope')).toBeNull()
  })
  it('a config with no server is empty, not an error', () => expect(readMcpConfig('{}')).toEqual(NOTHING_READ))
})

describe('package files', () => {
  it('package.json: dependencies only, without types and without the repo\'s own packages', () => {
    const text = JSON.stringify({
      name: '@me/app',
      dependencies: { ai: '^5', viem: '^2', '@types/node': '20', '@me/core': 'workspace:*', '@me/ui': '^1.0.0', local: 'file:../x', aliased: 'npm:preact@10', fork: 'github:acme/fork#main', tar: 'https://host.dev/x.tgz' },
      devDependencies: { vitest: '4' }, peerDependencies: { react: '18' },
    })
    expect(addresses(readPackageJson(text, packageLedger(new Set(['@me/ui']))))).toEqual(['github.com/vercel/ai', 'npmjs.com/package/viem', 'npmjs.com/package/preact', 'github.com/acme/fork'])
    expect(packageNameOf(text)).toBe('@me/app')
    expect(readPackageJson('{')).toBeNull()
  })
  it('requirements.txt', () => {
    expect(addresses(readRequirements('# tools\nlanggraph>=0.2  # graph\n-r other.txt\n--index-url https://user:pass@pypi.acme.dev/simple\nPy_Yaml==6\nrequests[socks]; python_version > "3"\nmine @ git+https://github.com/acme/mine\n./local\n')))
      .toEqual(['github.com/langchain-ai/langgraph', 'pypi.org/project/py-yaml', 'pypi.org/project/requests', 'github.com/acme/mine'])
  })
  it('pyproject.toml: the project\'s list, and Poetry\'s table', () => {
    expect(addresses(readPyproject('[project]\nname = "me"\ndependencies = [\n  "crewai[tools]>=0.1", # agents\n  \'httpx\',\n]\n[project.optional-dependencies]\ndev = ["pytest"]\n')))
      .toEqual(['github.com/crewAIInc/crewAI', 'pypi.org/project/httpx'])
    expect(addresses(readPyproject('[tool.poetry]\nname="me"\n[tool.poetry.dependencies]\npython = "^3.11"\nfastapi = "^0.1"\nlanggraph = {version = "1", extras=["x"]}\n[tool.poetry.group.dev.dependencies]\npytest="8"\n')))
      .toEqual(['pypi.org/project/fastapi', 'github.com/langchain-ai/langgraph'])
  })
  it('TOML: a # in a string is not a comment, a value of another kind is only there', () => {
    const t = parseTomlTables('a = "x#y" # note\nb = 3\n[t.u]\nc = ["1", "2"]')
    expect(t.get('')!.get('a')).toBe('x#y')
    expect(t.get('')!.get('b')).toBe(true)
    expect(t.get('t.u')!.get('c')).toEqual(['1', '2'])
  })
})

describe('what a person pastes', () => {
  it('one repository\'s address is read as a repo', () => {
    for (const t of ['github.com/intuition-box/Atlas', ' https://github.com/intuition-box/Atlas.git\n', 'https://github.com/intuition-box/Atlas/tree/main/app']) expect(readPasted(t)).toEqual({ kind: 'repo', repo: 'intuition-box/Atlas' })
  })
  it('a list of addresses is a list, bullets and commas allowed', () => {
    const p = readPasted('- github.com/microsoft/playwright-mcp\n* npmjs.com/package/viem, https://cursor.com/download?ref=me\nsome words about it\n')
    expect(p.kind).toBe('tools')
    expect(addresses(p.kind === 'tools' ? p.read : null)).toEqual(['github.com/microsoft/playwright-mcp', 'npmjs.com/package/viem', 'cursor.com'])
  })
  it('a command to add a server is read from its runner on', () => {
    const p = readPasted('claude mcp add playwright -- npx -y @playwright/mcp@latest')
    expect(addresses(p.kind === 'tools' ? p.read : null)).toEqual(['github.com/microsoft/playwright-mcp'])
  })
  it('Codex\'s TOML', () => {
    const p = readPasted('model = "x"\n[mcp_servers.git]\ncommand = "uvx"\nargs = ["mcp-server-git"]\n[mcp_servers.git.env]\nTOKEN = "sk"\n')
    expect(addresses(p.kind === 'tools' ? p.read : null)).toEqual(['github.com/modelcontextprotocol/servers'])
  })
  it('a package.json', () => {
    const p = readPasted('{"dependencies":{"zod":"4"}}')
    expect(addresses(p.kind === 'tools' ? p.read : null)).toEqual(['npmjs.com/package/zod'])
  })
  it('nothing in it: an empty box, prose, a broken config', () => {
    for (const t of ['', 'hello there', '{"mcpServers": {"a": {"command": "npx", ']) expect(readPasted(t).kind).toBe('nothing')
  })
})

describe('several files as one', () => {
  it('each tool once, an MCP entry winning over a dependency; the counts add up', () => {
    expect(joinRead([
      { tools: [{ address: 'github.com/vercel/ai', in: 'package' }], own: 1, unnamed: 0 },
      { tools: [{ address: 'github.com/Vercel/ai', in: 'mcp' }], own: 1, unnamed: 2 },
    ])).toEqual({ tools: [{ address: 'github.com/Vercel/ai', in: 'mcp' }], own: 2, unnamed: 2 })
  })
})
