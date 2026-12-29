/** Etap 16: what may be in the map's link. An address and nothing else a person typed around it. */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { askedOf, folderLinkOf, mapHref, mapImageHref } from '../map-links'
import { MAP_NOT_COUNTED, mapAddsMore, mapAllInFolders, mapFromFolders, mapFromRegistry, mapReadLine, mapWholeRepo } from '../people-copy'
import { countedOf, folderOf } from '../map-tools'

describe('the typed text, reduced in the browser before it is in any link or request', () => {
  it.each([
    ['acme/app', 'github.com/acme/app'],
    ['https://github.com/acme/app?token=SECRET#SECRET', 'github.com/acme/app'],
    ['github.com/acme/app/blob/main/SECRET.md', 'github.com/acme/app'],
    ['https://www.npmjs.com/package/@playwright/mcp?activeTab=SECRET', 'npmjs.com/package/@playwright/mcp'],
    [' LudaRep.eth ', 'LudaRep.eth'],
    ['Luda', 'Luda'],
  ])('%s → %s', (typed, q) => expect(askedOf(typed)).toEqual({ status: 'ask', q }))
  it('an address with a user name or a password is refused here, and never asked', () =>
    expect(askedOf('https://me:SECRET@mcp.acme.dev/mcp')).toEqual({ status: 'refused', reason: 'has-credentials' }))
  it.each(['{ "mcpServers": { "a": { "env": { "K": "SECRET" } } } }', '[mcp_servers.a]', 'github.com/a/b\nK=SECRET'])('a config in the one-line field is a config, not an address: %s', (t) => expect(askedOf(t)).toEqual({ status: 'config' }))
  it('nothing is nothing', () => expect(askedOf('  ')).toEqual({ status: 'empty' }))
  it('the link reads as an address', () => {
    expect(mapHref('github.com/acme/app')).toBe('/map?q=github.com/acme/app')
    expect(mapImageHref('npmjs.com/package/@playwright/mcp')).toBe('/map/og?q=npmjs.com/package/%40playwright/mcp')
  })
  it('a link can open one tool of the map (the home page, run 1d)', () => {
    expect(mapHref('github.com/acme/app', 'npmjs.com/package/@a/b')).toBe('/map?q=github.com/acme/app&tool=npmjs.com/package/%40a/b')
    expect(new URL(mapHref('github.com/acme/app', 'https://mcp.x.dev/mcp?a=1&b=2'), 'https://a.b').searchParams.get('tool')).toBe('https://mcp.x.dev/mcp?a=1&b=2')
  })
})

describe('Etap 17: a link to a folder inside a repo', () => {
  it('the repo, and the folder that was meant; a file\'s link means its folder', () => {
    expect(folderLinkOf('https://github.com/modelcontextprotocol/servers/tree/main/src/filesystem')).toEqual({ repo: 'modelcontextprotocol/servers', folder: 'src/filesystem' })
    expect(folderLinkOf('github.com/acme/app/tree/v1.2/packages/core/')).toEqual({ repo: 'acme/app', folder: 'packages/core' })
    expect(folderLinkOf('github.com/acme/app/blob/main/src/x/index.ts?plain=1#L3')).toEqual({ repo: 'acme/app', folder: 'src/x' })
  })
  it('a repo\'s own link, a branch with no folder, a file in the main folder and any other address are none', () => {
    for (const t of ['github.com/acme/app', 'github.com/acme/app/tree/main', 'github.com/acme/app/blob/main/README.md', 'gitlab.com/acme/app/tree/main/src', 'npmjs.com/package/react', 'github.com/acme/app/tree/main/../x', '']) expect(folderLinkOf(t), t).toBeNull()
  })
  it('the folder is never in the link: the link holds the repo, as before', () => {
    expect(askedOf('https://github.com/acme/app/tree/main/src/secret-folder')).toEqual({ status: 'ask', q: 'github.com/acme/app' })
  })
  it('the page says that the whole repo was read', () => {
    expect(mapWholeRepo('src/filesystem', 'modelcontextprotocol/servers')).toBe('You asked about src/filesystem/ in modelcontextprotocol/servers. This is the map of the whole repo, not of that folder.')
  })
})

describe('Etap 17: the line under the headline says what was read and what was not', () => {
  it('modelcontextprotocol/servers: its main folder and 7 packages under src/', () => {
    expect(mapReadLine({ looked: [{ under: 'src', folders: 7, names: ['everything', 'fetch', 'filesystem'] }], skipped: { count: 2, names: ['docs', 'scripts'] }, languages: [] }))
      .toBe('Read: its main folder and 7 packages under src/. Not read: its 2 other folders (docs and scripts). Dev dependencies and optional extras are not counted.')
  })
  it('other languages are named, and many folders are counted with the first few', () => {
    expect(mapReadLine({ looked: [{ under: 'src', folders: 7, names: [] }], skipped: { count: 9, names: ['docs', 'crates', 'cmd'] }, languages: ['Rust', 'Go'] }))
      .toBe('Read: its main folder and 7 packages under src/. Not read: its 9 other folders (docs, crates, cmd and 6 more), Rust and Go files. Dev dependencies and optional extras are not counted.')
  })
  it('run-llama/llama_index: nothing is declared, so only its main folder was read, and the line says how much was not', () => {
    expect(mapReadLine({ looked: [], skipped: { count: 7, names: ['docs', 'llama-dev', 'llama-index-core'] }, languages: [] }))
      .toBe('Read: its main folder. Not read: its 7 other folders (docs, llama-dev, llama-index-core and 4 more). Dev dependencies and optional extras are not counted.')
  })
  it('several places, a folder of the main folder by its name, one package, one folder left', () => {
    expect(mapReadLine({ looked: [{ under: 'apps', folders: 4, names: [] }, { under: 'ui-tui/packages', folders: 1, names: ['ink'] }, { under: '', folders: 2, names: ['web', 'tests-js'] }], skipped: { count: 1, names: ['agent'] }, languages: [] }))
      .toBe('Read: its main folder, 4 packages under apps/, 1 package under ui-tui/packages/ and its folders web and tests-js. Not read: its 1 other folder (agent). Dev dependencies and optional extras are not counted.')
  })
  it('GitHub would not list its folders: they cannot be counted, and are still said', () => {
    expect(mapReadLine({ looked: [], skipped: null, languages: [] })).toBe('Read: its main folder. Not read: its other folders. Dev dependencies and optional extras are not counted.')
  })
  it('a repo that is only its main folder: nothing was left out, and nothing is invented', () => {
    expect(mapReadLine({ looked: [], skipped: { count: 0, names: [] }, languages: [] })).toBe('Read: its main folder. Dev dependencies and optional extras are not counted.')
  })
  it('a package\'s line says what is not counted too', () => {
    expect(mapFromRegistry(3, 'npm')).toBe('3 tools from npm. Dev dependencies and optional extras are not counted.')
    expect(MAP_NOT_COUNTED).toBe('Dev dependencies and optional extras are not counted.')
  })
  it('what the declared packages add is said apart, by the place they are in; the usual folders keep their words', () => {
    expect(mapAddsMore(['src'], 18)).toBe('Its packages in src/ add 18 more.')
    expect(mapAddsMore(['apps', 'packages'], 11)).toBe('Its apps and packages add 11 more.')
    expect(mapAddsMore(['apps', 'ui-tui', 'web'], 5)).toBe('Its packages in apps/, ui-tui/ and web/ add 5 more.')
    expect(mapFromFolders(1, 18, ['src'])).toBe('1 tool from its main folder, 18 more from its packages in src/.')
    expect(mapAllInFolders(['lib'])).toBe('Its main folder names no tools, so the number counts what is named in its lib folder.')
    expect(mapAllInFolders(['src'])).toBe('Its main folder names no tools, so the number counts what is named in its packages in src/.')
  })
  it('the page draws the line for every repo, before the number\'s source', () => {
    const page = readFileSync('src/components/map/MapPage.tsx', 'utf8')
    expect(page).toMatch(/<p data-testid="map-read-line">\{mapReadLine\(f\)\}<\/p>/)
    expect(page.indexOf('data-testid="map-read-line"')).toBeLessThan(page.indexOf('data-testid="map-source"'))
  })
  it('a file is the main folder\'s when it is in it; anything else belongs to the folder it is under', () => {
    for (const f of ['package.json', '.mcp.json', '.cursor/mcp.json', '.vscode/mcp.json', 'pyproject.toml']) expect(folderOf(f), f).toBeNull()
    expect(folderOf('src/everything/package.json')).toBe('src')
    expect(folderOf('ui-tui/packages/ink/package.json')).toBe('ui-tui')
    expect(folderOf('web/package.json')).toBe('web')
    expect(folderOf('apps/web/.mcp.json')).toBe('apps')
    expect(countedOf([{ from: ['.mcp.json'] }, { from: ['src/a/package.json'] }, { from: ['package.json', 'src/a/package.json'] }, { from: ['web/package.json', 'apps/x/package.json'] }]))
      .toEqual({ main: 2, more: 2, folders: ['apps', 'src', 'web'], allInFolders: false })
  })
})
