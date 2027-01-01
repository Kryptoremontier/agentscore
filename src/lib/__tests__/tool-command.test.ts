/** Etap 19 A: what an agent has in its hand, as an address. A command in, one public address out, and nothing else of the line. */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { COMMAND_SAYS, askedAddress, nameReadingsOf, toolNamedBy } from '../tool-command'
import { parseItemAddress } from '../item-address'

const npm = (n: string) => `npmjs.com/package/${n}`
const pypi = (n: string) => `pypi.org/project/${n}`

describe('a command is its tool\'s address', () => {
  it.each([
    ['npx -y @playwright/mcp@latest', npm('@playwright/mcp')],
    ['$ npx @playwright/mcp', npm('@playwright/mcp')],
    ['bunx @playwright/mcp', npm('@playwright/mcp')],
    ['pnpm dlx @playwright/mcp@latest', npm('@playwright/mcp')],
    ['uvx mcp-server-fetch', pypi('mcp-server-fetch')],
    ['pipx run mcp-server-fetch', pypi('mcp-server-fetch')],
    ['cmd /c npx -y @playwright/mcp', npm('@playwright/mcp')],
    ['claude mcp add playwright -- npx -y @playwright/mcp@latest', npm('@playwright/mcp')],
    ['claude mcp add playwright npx @playwright/mcp@latest', npm('@playwright/mcp')],
    ['codex mcp add playwright -- npx -y @playwright/mcp', npm('@playwright/mcp')],
    ['claude mcp add-json playwright \'{"command":"npx","args":["-y","@playwright/mcp"]}\'', npm('@playwright/mcp')],
    ['claude mcp add --transport http linear https://mcp.linear.app/mcp', 'mcp.linear.app'],
  ])('%s', (line, address) => {
    const n = toolNamedBy(line)
    expect(n).toMatchObject({ status: 'tool' })
    const got = (n as { address: string }).address
    expect(got.startsWith(address)).toBe(true)
    if (address.includes('/')) expect(got).toBe(address)
    expect(parseItemAddress(got).status).toBe('item')
    expect(askedAddress(line)).toBe(got)
  })
  it('docker run: the image', () => {
    expect(toolNamedBy('docker run -i --rm -e TOKEN mcp/github')).toMatchObject({ status: 'tool', address: expect.stringContaining('mcp/github') })
  })
  it('a scoped name is npm\'s, its version beside it; a package with the name of another scheme is not one', () => {
    for (const n of ['@playwright/mcp', '@playwright/mcp@latest']) expect(toolNamedBy(n)).toEqual({ status: 'tool', address: npm('@playwright/mcp') })
    expect(toolNamedBy(' @playwright/mcp@1.2.3 ')).toEqual({ status: 'tool', address: npm('@playwright/mcp'), version: '1.2.3' })
  })
  it('a program of the person\'s own machine has no public address', () => {
    for (const t of ['node /home/me/server.js', 'python -m my_server', 'python3 server.py', './run.sh --x', '~/bin/mcp --stdio']) expect(toolNamedBy(t), t).toEqual({ status: 'own' })
  })
  it('what is no command is read as it always was: an address, a name, an id, words, a name with a space', () => {
    for (const t of ['github.com/owner/repo', 'viem', 'vercel/ai', '8453:1380', '0x139219107C1eBE569f543C581b3B807Cf6740006', 'Captain Dackie', 'Node Runner', 'node', 'npx', '', '  ']) expect(toolNamedBy(t), t).toEqual({ status: 'as-is' })
    expect(askedAddress('Captain Dackie')).toBe('Captain Dackie')
  })
})

describe('nothing else of the line comes back', () => {
  const SECRET = 'sk-planted-secret-0123456789abcdef'
  const LINES = [
    `API_KEY=${SECRET} npx -y @playwright/mcp`,
    `npx -y @playwright/mcp --token ${SECRET}`,
    `npx --token ${SECRET} @playwright/mcp`,
    `claude mcp add --header "Authorization: Bearer ${SECRET}" --transport http linear https://mcp.linear.app/${SECRET}?key=${SECRET}`,
    `claude mcp add -e KEY=${SECRET} x -- npx -y @playwright/mcp`,
    `claude mcp add-json x '{"type":"http","url":"https://mcp.linear.app/mcp","headers":{"Authorization":"${SECRET}"}}'`,
    `claude mcp add-json x '{"broken ${SECRET}`,
    `docker run -e KEY=${SECRET} mcp/github`,
    `node /home/me/${SECRET}/server.js`,
    `python -m ${SECRET}`,
  ]
  it('no value, header, path or query of a command is in the result or in what is said about it', () => {
    for (const line of LINES) expect(JSON.stringify(toolNamedBy(line)), line.replace(SECRET, '…')).not.toContain(SECRET)
    for (const says of [COMMAND_SAYS.own, COMMAND_SAYS.unnamed]) expect(says).toMatch(/Give the address of the tool/)
  })
  it('the browser reads a command before the form is sent; the server\'s page moves to the address and repeats nothing', () => {
    const field = readFileSync('src/components/shared/AskInput.tsx', 'utf8')
    expect(field).toMatch(/if \(named\.status === 'tool'\) input\.value = pageToAsk\(named\)/)
    // A one-line field drops a new line: two pasted commands are refused before they can read as one name.
    expect(field).toMatch(/onPaste=[\s\S]*COMMAND_SAYS\.several/)
    expect(field).toMatch(/e\.preventDefault\(\)/)
    expect(field).not.toMatch(/fetch\(|sendBeacon|localStorage|console\./)
    for (const page of ['src/components/check/CheckBox.tsx', 'src/app/gate/page.tsx']) expect(readFileSync(page, 'utf8'), page).toMatch(/<AskInput /)
    expect(readFileSync('src/app/check/page.tsx', 'utf8')).toMatch(/redirect\(/)
  })
})

describe('a bare name: the addresses it can mean', () => {
  it('viem, viem@2: both registries, never a guess; `==` is PyPI\'s own way to write a version', () => {
    expect(nameReadingsOf('viem').map((r) => r.address)).toEqual([npm('viem'), pypi('viem')])
    expect(nameReadingsOf('viem@2').map((r) => r.address)).toEqual([npm('viem'), pypi('viem')])
    expect(toolNamedBy('requests==2.31.0')).toEqual({ status: 'tool', address: pypi('requests'), version: '2.31.0' })
    expect(nameReadingsOf('two words')).toEqual([])
  })
})

describe('a name in the MCP registry is no website', () => {
  it('io.github.…/…, com.…/… are recognised and no atom is derived; real sites still are', () => {
    for (const n of ['io.github.github/github-mcp-server', 'com.example/server', 'io.github.someone/x']) expect(parseItemAddress(n), n).toMatchObject({ status: 'unusable', reason: 'mcp-registry-name' })
    for (const ok of ['mcp.linear.app', 'https://app.addedlater/page', 'example.com', 'someone.github.io/page', 'github.com/owner/repo']) expect(parseItemAddress(ok).status, ok).toBe('item')
  })
})
