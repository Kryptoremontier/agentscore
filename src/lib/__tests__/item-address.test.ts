import { describe, expect, it } from 'vitest'
import { stringToHex } from 'viem'
import { calculateAtomId as sdkCalculateAtomId } from '@0xintuition/sdk'
import {
  ilikeExact, itemOfAtom,
  atomIdOfUri, itemOfAddress, normaliseToolUrl, parseItemAddress, thingDocument, toolAtomUri, toolThing, toolThingDocument,
  InvalidToolUrlError, TOOL_THING_DESCRIPTION, type ItemAddress,
} from '../item-address'

/**
 * Real atoms on Intuition testnet 13579, created by ARP's own wallets and read from the indexer on
 * 2026-12-06 (`atoms { term_id label data }`). If one of these fails, the recipe here no longer
 * gives ARP's atom: a person's first statement would mint a duplicate that can never be removed.
 */
const VECTORS: ReadonlyArray<{ address: string; uri: string; id: string }> = [
  {
    address: 'github.com/intuition-box/ARP',
    uri: 'ipfs://bafkreiewwuermy3pvwz3jdpmrfemr2qh4j6np3dqbbifu2xv4bngt56pze',
    id: '0x6c55098b3dd4758ace3fd2ca1be35ec9e06d7c77feb56304e800880dd9d32e31',
  },
  {
    address: 'github.com/SonarSource/sonarqube-mcp-server',
    uri: 'ipfs://bafkreiauvy35boolvn6gkkr7osxnp72no47uj45bmnvj25mwmzkeauqsya',
    id: '0x2617a53fe37eb6dc12f1b3e58233ba2afc029102019b438ccfb6335d9fdd94a5',
  },
  {
    address: 'npmjs.com/package/@azure/mcp',
    uri: 'ipfs://bafkreib7vdpdvb2ub5dy3zia3hzerisidwl5plcjkziczelhyxhivpvahu',
    id: '0xec72a7cc10315683a03acb4b07564a056bd81a3aa3e995a935da2874bfa58672',
  },
  {
    address: 'pypi.org/project/mcp-grafana',
    uri: 'ipfs://bafkreid4qw6jumhanh6pjnnaky6ylese27urjps6typ4opgwpz73vra7jm',
    id: '0x1227c20e602adb58e8fb60a13d405b05548d532e3cd9c956dcbbed6a5876b673',
  },
  {
    address: 'hub.docker.com/r/sonarsource/sonarqube-mcp',
    uri: 'ipfs://bafkreidgj6qmgcrtkggazh55jjgeadycscgrsfykpg722aoac44x4upsia',
    id: '0xcc8c35877cc99b268412959f30241fa1e050c292d74f35502f4913ba6552f03a',
  },
  {
    address: 'mcp.stripe.com',
    uri: 'ipfs://bafkreiazg2dshq4k2qqgqgks5c74i7kjlmjzjddcxicg3iuow22k6soqbm',
    id: '0x902e3f548529392d8e243bbe7dc75c9e5e0ed953a6c3a8f930eda8ecbfd21474',
  },
  {
    address: 'mcp.neon.tech/mcp',
    uri: 'ipfs://bafkreif37ber4a7cwpkh33b6jvpkhi232ujvm74rnet5weh76otttzrgku',
    id: '0x59145049ef31ce84aa5c904c3d70756c2b2bbfbd114771152f5b175b253e5a3e',
  },
]

const item = (raw: string): ItemAddress => {
  const p = parseItemAddress(raw)
  if (p.status !== 'item') throw new Error(`${raw} → ${p.status}`)
  return p.item
}

describe("ARP's recipe, on real testnet atoms", () => {
  it.each(VECTORS)('$address → its atom data and its atom id', ({ address, uri, id }) => {
    expect(toolAtomUri(address)).toBe(uri)
    expect(atomIdOfUri(uri)).toBe(id)
    // The whole path a person takes: paste the address, get the atom.
    expect(item(address)).toMatchObject({ address, url: `https://${address}`, atomUri: uri, atomId: id })
  })

  it('a dirty spelling of one repository lands on the same atom', () => {
    const sonar = VECTORS[1]
    for (const dirty of [
      'http://www.github.com/SonarSource/sonarqube-mcp-server.git',
      'https://github.com/SonarSource/sonarqube-mcp-server/',
      'github.com/SonarSource/sonarqube-mcp-server#readme',
      'https://github.com:443/SonarSource/sonarqube-mcp-server',
      'GitHub.com/SonarSource/sonarqube-mcp-server',
      '  https://github.com/SonarSource/sonarqube-mcp-server  ',
    ]) {
      expect(item(dirty).atomId, dirty).toBe(sonar.id)
    }
  })

  it('the document is exactly these bytes: keys in this order, no spaces, an empty image', () => {
    expect(toolThingDocument('github.com/intuition-box/ARP')).toBe(
      '{"@context":"https://schema.org","@type":"Thing",'
      + '"description":"A tool identified by its URL, so every declaration of its use lands on one atom.",'
      + '"image":"","name":"github.com/intuition-box/ARP","url":"https://github.com/intuition-box/ARP"}',
    )
    expect(toolThing('github.com/intuition-box/ARP')).toEqual({
      name: 'github.com/intuition-box/ARP', description: TOOL_THING_DESCRIPTION, image: '', url: 'https://github.com/intuition-box/ARP',
    })
    // Non-ASCII stays unescaped (JSON.stringify), as the pinning API writes it.
    expect(thingDocument({ name: 'é', description: '', image: '', url: '' })).toContain('"name":"é"')
  })
})

describe('normaliseToolUrl (the rules, one by one)', () => {
  it.each([
    ['github.com/x/y', 'https://github.com/x/y'],
    ['http://github.com/x/y', 'https://github.com/x/y'],
    ['https://www.github.com/x/y', 'https://github.com/x/y'],
    ['https://github.com:443/x/y', 'https://github.com/x/y'],
    ['http://github.com:80/x/y', 'https://github.com/x/y'],
    ['http://github.com:443/x/y', 'https://github.com/x/y'],
    ['https://github.com./x/y', 'https://github.com/x/y'],
    ['https://github.com/x/y.git', 'https://github.com/x/y'],
    ['https://github.com/x/y/.git', 'https://github.com/x/y'],
    ['https://github.com/x/y#readme', 'https://github.com/x/y'],
    ['https://github.com/x/y/', 'https://github.com/x/y'],
    ['https://example.com/a?b=2&a=1', 'https://example.com/a?a=1&b=2'],
    ['https://example.com:8443/a', 'https://example.com:8443/a'],
  ])('%s → %s', (input, out) => {
    expect(normaliseToolUrl(input)).toBe(out)
    expect(normaliseToolUrl(out)).toBe(out) // twice is once
  })

  it("keeps the path's case", () => {
    expect(normaliseToolUrl('github.com/Crytic/Slither')).toBe('https://github.com/Crytic/Slither')
    expect(toolAtomUri('github.com/Crytic/Slither')).not.toBe(toolAtomUri('github.com/crytic/slither'))
  })

  it('refuses what is not a web address', () => {
    for (const bad of ['', '   ', 'ftp://example.com/x', 'mailto:a@b.c']) expect(() => normaliseToolUrl(bad), bad).toThrow(InvalidToolUrlError)
  })
})

describe('what a person pastes → one address, and its kind from the host', () => {
  it('a GitHub link to a file, a branch or an issue names the repository', () => {
    const repo = item('github.com/makenotion/notion-mcp-server')
    expect(repo).toMatchObject({ kind: 'github-repo', address: 'github.com/makenotion/notion-mcp-server', existence: { host: 'github', owner: 'makenotion', repo: 'notion-mcp-server' } })
    for (const deep of [
      'https://github.com/makenotion/notion-mcp-server/tree/main/src',
      'https://github.com/makenotion/notion-mcp-server/blob/main/README.md?plain=1',
      'https://github.com/makenotion/notion-mcp-server/issues/12',
      'https://github.com/makenotion/notion-mcp-server?tab=readme-ov-file',
    ]) expect(item(deep).atomId, deep).toBe(repo.atomId)
  })

  it("a skill inside a repository is ARP's form, `?skill=<name>`", () => {
    const skill = item('github.com/mattpocock/skills?skill=code-review')
    expect(skill).toMatchObject({ kind: 'github-skill', address: 'github.com/mattpocock/skills?skill=code-review' })
    expect(skill.atomId).not.toBe(item('github.com/mattpocock/skills').atomId)
  })

  it('a GitHub address that is not a repository is not an item', () => {
    for (const bad of ['github.com/acme', 'github.com', 'github.com/orgs/acme/repositories', 'github.com/settings/profile']) {
      expect(parseItemAddress(bad), bad).toEqual({ status: 'unusable', input: bad, reason: 'github-not-a-repo' })
    }
  })

  it('npm: the package, scoped or not, without a version', () => {
    expect(item('https://www.npmjs.com/package/@azure/mcp')).toMatchObject({ kind: 'npm', address: 'npmjs.com/package/@azure/mcp', existence: { host: 'npm', name: '@azure/mcp' } })
    expect(item('npmjs.com/package/@azure/mcp/v/1.0.0').atomId).toBe(item('npmjs.com/package/@azure/mcp').atomId)
    expect(item('npmjs.com/package/webflow-mcp-server')).toMatchObject({ kind: 'npm', existence: { host: 'npm', name: 'webflow-mcp-server' } })
    expect(parseItemAddress('npmjs.com/~someone')).toMatchObject({ status: 'unusable', reason: 'npm-not-a-package' })
  })

  it("PyPI: the project under PyPI's own form of its name", () => {
    expect(item('https://pypi.org/project/mcp-grafana/')).toMatchObject({ kind: 'pypi', address: 'pypi.org/project/mcp-grafana', existence: { host: 'pypi', name: 'mcp-grafana' } })
    expect(item('pypi.org/project/MCP_Grafana/0.2.0').atomId).toBe(item('pypi.org/project/mcp-grafana').atomId)
    expect(parseItemAddress('pypi.org/user/someone')).toMatchObject({ status: 'unusable', reason: 'pypi-not-a-project' })
  })

  it('Docker Hub, X, MCP servers and websites are never fetched', () => {
    expect(item('hub.docker.com/r/SonarSource/sonarqube-mcp/tags')).toMatchObject({ kind: 'docker', address: 'hub.docker.com/r/sonarsource/sonarqube-mcp', existence: null })
    expect(item('https://twitter.com/intuition_box')).toMatchObject({ kind: 'x-account', address: 'x.com/intuition_box', existence: null })
    expect(parseItemAddress('x.com/home')).toMatchObject({ status: 'unusable', reason: 'x-not-an-account' })
    expect(item('mcp.stripe.com')).toMatchObject({ kind: 'mcp-server', existence: null })
    expect(item('https://mcp.neon.tech/mcp')).toMatchObject({ kind: 'mcp-server', address: 'mcp.neon.tech/mcp' })
    expect(item('docs.mcp.cloudflare.com/mcp')).toMatchObject({ kind: 'mcp-server' })
    expect(item('cursor.com')).toMatchObject({ kind: 'website', address: 'cursor.com', existence: null })
  })

  it("a website's query is dropped: an address names a thing, not a request", () => {
    expect(item('https://example.com/tool?api_key=secret&q=mine').address).toBe('example.com/tool')
  })

  it('a host we must never name a thing by', () => {
    expect(parseItemAddress('https://user:pass@example.com/x')).toMatchObject({ status: 'unusable', reason: 'has-credentials' })
    expect(parseItemAddress('https://example.com:8080/x')).toMatchObject({ status: 'unusable', reason: 'has-port' })
    // Without a scheme the recipe reads `example.com:` as one and refuses it: not an address.
    expect(parseItemAddress('example.com:8080/x')).toEqual({ status: 'not-an-address' })
    expect(parseItemAddress('printer.local/admin')).toMatchObject({ status: 'unusable', reason: 'private-host' })
  })

  it('names, ids and loose words are not addresses: the other lookups keep them', () => {
    for (const q of ['Luda', 'Captain Dackie', 'notion mcp', '8453:1380', '0x139219107C1eBE569f543C581b3B807Cf6740006', '127.0.0.1:4021/x', 'localhost/x', '', null, undefined]) {
      expect(parseItemAddress(q), String(q)).toEqual({ status: 'not-an-address' })
    }
  })

  it('itemOfAddress: a canonical address back to its item; anything else throws', () => {
    expect(itemOfAddress('github.com/intuition-box/ARP').atomId).toBe(VECTORS[0].id)
    expect(() => itemOfAddress('Luda')).toThrow(InvalidToolUrlError)
  })
})

describe('the atom id and reading an atom back', () => {
  it("atomIdOfUri is the SDK's calculateAtomId, on every vector", () => {
    for (const v of VECTORS) expect(atomIdOfUri(v.uri)).toBe(sdkCalculateAtomId(stringToHex(v.uri)))
  })

  it("an atom with the recipe's shape is an item, in the atom's own spelling", () => {
    for (const v of VECTORS) {
      const item = itemOfAtom({ term_id: v.id, label: v.address, type: 'Thing', data: v.uri })
      expect(item?.address).toBe(v.address)
      expect(item?.atomId).toBe(v.id)
    }
    // ARP keeps a Docker image's capitals; our parser would lowercase them. The atom stands as it is.
    const upper = itemOfAddress('github.com/SonarSource/sonarqube-mcp-server')
    expect(itemOfAtom({ term_id: upper.atomId, label: upper.address, type: 'Thing', data: upper.atomUri })?.kind).toBe('github-repo')
  })

  it('anything else is not a tool atom: another type, other data, a label that is not canonical', () => {
    const v = VECTORS[0]
    expect(itemOfAtom({ term_id: v.id, label: v.address, type: 'TextObject', data: v.uri })).toBeNull()
    expect(itemOfAtom({ term_id: v.id, label: v.address, type: 'Thing', data: 'ipfs://bafkreiauvy35boolvn6gkkr7osxnp72no47uj45bmnvj25mwmzkeauqsya' })).toBeNull()
    expect(itemOfAtom({ term_id: v.id, label: `https://${v.address}`, type: 'Thing', data: v.uri })).toBeNull()
    expect(itemOfAtom({ term_id: VECTORS[1].id, label: v.address, type: 'Thing', data: v.uri })).toBeNull()
    expect(itemOfAtom({ term_id: v.id, label: null, type: 'Thing', data: v.uri })).toBeNull()
  })

  it('ilikeExact: only the letter case may vary', () => {
    expect(ilikeExact('github.com/a_b/c%d')).toBe('github.com/a\\_b/c\\%d')
    expect(ilikeExact('github.com/intuition-box/ARP')).toBe('github.com/intuition-box/ARP')
  })
})
