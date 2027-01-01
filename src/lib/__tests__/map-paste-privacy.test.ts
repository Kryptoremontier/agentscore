/**
 * Etap 16, the hard rule: what a person pastes stays in their browser. What `readPasted` returns is
 * all the page may use, so every secret put in a pasted text is looked for in everything it returns
 * (and in everything it logs or throws). The harness checks the same against the page's own requests.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { readPasted } from '../map-read'
import { foundInPaste, lookOf, type PasteFound } from '../../components/map/MapPaste'
import { LIST_KINDS, listHref, listOfRead, parseList } from '../map-list'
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
      'github.com/microsoft/playwright-mcp', 'mcp.example.dev', 'hub.docker.com/r/acme/tool', 'mcp.other.dev', 'npmjs.com/package/mcp-remote', 'github.com/modelcontextprotocol/servers',
    ])
  })
})

/**
 * Etap 17. The box promised "only the tools' public addresses leave the page", and a private package's
 * name is an address too. So nothing leaves on paste: the browser lists what it found, each with a
 * tick, and only what is still ticked is sent when the person presses "Look these up". The harness
 * checks the page's own requests (`map-pasted-config`); here, the two pure steps and the sources.
 */
describe('Etap 17: nothing leaves on paste, and only ticked addresses leave after', () => {
  const PRIVATE = 'npmjs.com/package/@example-corp-private/secret-tool'
  const CONFIG = JSON.stringify({ mcpServers: {
    a: { command: 'npx', args: ['-y', '@playwright/mcp@latest'] },
    b: { command: 'npx', args: ['-y', '@example-corp-private/secret-tool', '--token', ARG], env: { [ENVNAME]: KEY } },
    c: { command: 'uvx', args: ['example-corp-internal'] },
  } })
  const found = foundInPaste(CONFIG) as PasteFound

  it('step 1 is a pure read: the addresses found, a private-looking scope among them, and no secret', () => {
    expect(found.tools.map((t) => t.address)).toEqual(['github.com/microsoft/playwright-mcp', PRIVATE, 'pypi.org/project/example-corp-internal'])
    for (const s of SECRETS) expect(JSON.stringify(found).toLowerCase()).not.toContain(s.toLowerCase())
  })
  it('step 2 sends what is still ticked, and nothing of what was unticked', () => {
    const look = lookOf(found, new Set([PRIVATE, 'pypi.org/project/example-corp-internal']))
    expect(look.tools.map((t) => t.address)).toEqual(['github.com/microsoft/playwright-mcp'])
    expect(look.left).toBe(2)
    expect(JSON.stringify(look)).not.toContain('example-corp')
    // Everything unticked: there is nothing to send.
    expect(lookOf(found, new Set(found.tools.map((t) => t.address))).tools).toEqual([])
    // Nothing unticked: all of them, as found.
    expect(lookOf(found, new Set()).tools).toEqual(found.tools)
  })
  it('one repo\'s address is shown with a tick too, and unticked it goes nowhere', () => {
    const repo = foundInPaste('https://github.com/example-corp-private/monorepo?token=x') as PasteFound
    expect(repo).toMatchObject({ repo: 'example-corp-private/monorepo', tools: [{ address: 'github.com/example-corp-private/monorepo' }] })
    expect(lookOf(repo, new Set()).repo).toBe('example-corp-private/monorepo')
    expect(lookOf(repo, new Set(['github.com/example-corp-private/monorepo']))).toMatchObject({ repo: null, tools: [], left: 1 })
  })
  it('a text with no public address finds nothing', () => {
    expect(foundInPaste(`${ENVNAME}=${KEY}`)).toMatchObject({ nothing: true })
  })
  it('the box sends nothing itself: it has no request in it, and reading calls nobody', () => {
    const box = readFileSync('src/components/map/MapPaste.tsx', 'utf8')
    expect(box).not.toMatch(/fetch\(|map-client|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|console\./)
    // "Read it here" runs `read`, which only sets state; the one way out is `onLook`, on the second button.
    const read = box.slice(box.indexOf('const read = (given: string) => {'), box.indexOf('const seen = useRef(0)'))
    expect(read).not.toMatch(/onLook|await|then\(/)
    expect(box.match(/onLook\(/g)).toHaveLength(1)
    // Between the pick and the send there are only refusals (nothing ticked, too many ticked): nothing is added to what goes out.
    expect(box).toMatch(/const picked = lookOf\(found, unticked\)[\s\S]{0,400}await onLook\(picked\)/)
    const between = box.slice(box.indexOf('const picked = lookOf(found, unticked)'), box.indexOf('await onLook(picked)'))
    expect(between.slice('const picked = lookOf(found, unticked)'.length)).not.toMatch(/found\.tools|\.push\(|picked = /)
  })
  it('the page hands a pasted text to the box and sends only what the box hands back', () => {
    const page = readFileSync('src/components/map/MapPage.tsx', 'utf8')
    expect(page).toMatch(/const paste = \(text: string\) => setHanded\(/)
    expect(page).toMatch(/fetchToolsMap\(look\.tools\)/)
    // Sharing a map (2026-12-30): after a statement that one tool's own public address is looked at again, and nothing else.
    expect(page.match(/fetchToolsMap\(\[\{ address: tool\.address, in: 'list' \}\]\)/g)).toHaveLength(1)
    expect(page.match(/fetchToolsMap\(/g)!.length).toBe(3) // that one, the lookup, and the same addresses again after a statement
    expect(page).not.toMatch(/readPasted\(/)
  })
  it('the promise is reworded to what is true', async () => {
    const { MAP_PASTE } = await import('../people-copy')
    expect(MAP_PASTE.privacy).toContain('Only the addresses you see ticked here leave the page.')
    expect(MAP_PASTE.look).toBe('Look these up')
    expect(JSON.stringify(MAP_PASTE)).not.toContain('Only the tools’ public addresses leave the page')
  })
})

/**
 * Run 2: a pasted list can get a link. The link exists only after the person's click (the page:
 * components/map/MapListLink.tsx; the harness presses it), and what `listOfRead` offers is all it can
 * hold: public repos, packages and skills written as addresses, and never anything else of the text.
 */
describe('a link to a pasted list holds only what was shown', () => {
  const CAPTION = `5 tools I checked this week\n1. https://github.com/intuition-box/ARP?token=${QUERY} solid\n2. https://www.npmjs.com/package/viem (great)\n${ENVNAME}=${KEY}\n3. pypi.org/project/httpx\n4) github.com/anthropics/skills?skill=pdf\n5. https://github.com/modelcontextprotocol/servers#${KEY}\n${JWT}\nVerdict: all fine.`

  it('a caption with five links: exactly the five addresses, in the order given, and no other word of the text', () => {
    const p = readPasted(CAPTION)
    const offer = p.kind === 'tools' ? listOfRead(p.read) : null
    expect(offer).toEqual({ status: 'ok', addresses: ['github.com/intuition-box/ARP', 'npmjs.com/package/viem', 'pypi.org/project/httpx', 'github.com/anthropics/skills?skill=pdf', 'github.com/modelcontextprotocol/servers'] })
    const href = listHref(offer!.status === 'ok' ? offer!.addresses : [])
    for (const s of SECRETS) expect(decodeURIComponent(href).toLowerCase(), s).not.toContain(s.toLowerCase())
    for (const word of ['checked', 'solid', 'great', 'Verdict', 'fine']) expect(href).not.toContain(word)
    // What the link gives back is what was shown, and nothing else.
    expect(parseList(new URL(href, 'https://x.test').searchParams.get('list'))).toEqual({ status: 'list', addresses: offer!.status === 'ok' ? offer!.addresses : [], left: 0 })
  })

  it('a config never gets a link: not for its servers, its hosts, or what a command names', () => {
    for (const [name, text] of Object.entries(TEXTS)) {
      const p = readPasted(text)
      if (p.kind !== 'tools') continue
      const offer = listOfRead(p.read)
      if (name === 'a repository link with a token') continue // one repo's address: read as a repo, never as a list
      expect(offer?.status, name).toBe('no')
    }
    const config = readPasted(TEXTS['a Claude config'])
    expect(config.kind === 'tools' && listOfRead(config.read)).toEqual({ status: 'no', why: 'config', count: 6 })
    // A plain list that names a server's host or a website gets none either.
    const hosts = readPasted('github.com/vercel/ai\nhttps://mcp.example.dev/mcp')
    expect(hosts.kind === 'tools' && listOfRead(hosts.read)).toEqual({ status: 'no', why: 'other', count: 2 })
  })

  it('whatever a list offers is an address of a kind a list may hold', () => {
    for (const text of [...Object.values(TEXTS), CAPTION]) {
      const p = readPasted(text)
      const offer = p.kind === 'tools' ? listOfRead(p.read) : null
      if (offer?.status !== 'ok') continue
      for (const a of offer.addresses) { const parsed = parseItemAddress(a); expect(parsed.status === 'item' && LIST_KINDS.includes(parsed.item.kind) && parsed.item.address).toBe(a) }
    }
  })

  it('after the ticks (Etap 17): a link is offered only for what was left ticked, and an unticked address is in no link', () => {
    const found = foundInPaste('github.com/intuition-box/ARP\nnpmjs.com/package/@example-corp-private/secret-tool\npypi.org/project/httpx') as PasteFound
    const look = lookOf(found, new Set(['npmjs.com/package/@example-corp-private/secret-tool']))
    // What the page hands to `listOfRead`: the box's counts and the ticked tools, nothing of what was found before.
    const offer = listOfRead({ ...look.read, tools: look.tools })
    expect(offer).toEqual({ status: 'ok', addresses: ['github.com/intuition-box/ARP', 'pypi.org/project/httpx'] })
    expect(listHref(offer!.status === 'ok' ? offer!.addresses : [])).not.toContain('example-corp')
    const page = readFileSync('src/components/map/MapPage.tsx', 'utf8')
    expect(page).toContain('offer: listOfRead({ ...look.read, tools: look.tools })')
    expect(page.match(/listOfRead\(/g)).toHaveLength(1)
    // A config left with one ticked server still gets none.
    const config = foundInPaste(TEXTS['a Claude config']) as PasteFound
    const one = lookOf(config, new Set(config.tools.slice(1).map((x) => x.address)))
    expect(listOfRead({ ...one.read, tools: one.tools })).toMatchObject({ status: 'no', why: 'config' })
  })
})
