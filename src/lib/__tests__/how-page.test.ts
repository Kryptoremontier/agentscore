/**
 * Etap 14 Run B, commit 2 — /how: the questions people will ask.
 *
 * Six groups (Basics, Trust and Against, Who counts, Money, Adding, For agents). Every number in an
 * answer comes from the rule it describes, or from the contract (the FeeProxy's fee, read live):
 * rendered with stand-in values for every number, no answer has a digit left. Every "?" explainer
 * links to its answer. The menu's More, the footer and the landing's How it works link here.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { formatEther, type PublicClient } from 'viem'
import {
  HOW_GROUPS, HOW_QUESTIONS, HOW_FEE_UNREAD, HOW_CONTRACT_UNREAD, EXPLAINERS, EXPLAINER_HOW, WORDS_NOT_ON_AGENT_SCREENS, type HowNumbers, type ExplainerTerm,
} from '../people-copy'
import { howNumbers, howView, pctOfBps, readHowFee, readHowMinimums, feeWords, contractWords } from '../how-questions'
import { AGENT_TIER_LADDER, DISPUTED_RULE, DUST_FLOOR_DEPOSIT_WEI, DEFAULT_TRUST_AMOUNT, VAULT_DEPOSIT_FEES_MAX_BPS } from '../agent-tier'
import { COUNTS_AFTER_DAYS } from '../trust-age'
import { resetContractMinimumsCacheForTests, type ContractMinimums } from '../intuition'
import { GATE_PEOPLE_MAX } from '../trust-gate'
import { GATE_PAGE_POLL_SECONDS } from '../gate-page'
import { TRUST_CONTEXTS } from '../trust-contexts'
import { MORE_NAV, HOW_IT_WORKS_HREF } from '../../components/layout/nav-items'
import { FOOTER_COLUMNS } from '../../components/layout/Footer'
import { HowPageView } from '../../components/how/HowPage'

const SRC = path.join(__dirname, '..', '..')
const read = (f: string) => readFileSync(path.join(SRC, f), 'utf8')
const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const FEE = { fixedFee: 10n ** 16n, bps: 150n } // 0.01 tTRUST + 1.5%
// The contract's settings as testnet answered them on 2026-12-16 (Etap 14g): a read, here a stand-in for one.
const MINIMUMS: ContractMinimums = { minDepositWei: 10n ** 16n, atomCostWei: 100_000_000_001_000_000n, tripleCostWei: 100_000_000_002_000_000n, readAt: 0 }
const answer = (id: string, fee: Parameters<typeof howNumbers>[0] = null, minimums: ContractMinimums | null = null) =>
  howView(fee, minimums).groups.flatMap((g) => g.questions).find((q) => q.id === id)!.a

describe('the groups and the questions', () => {
  it('six groups in the brief\'s order, each with its questions; every anchor unique and URL-safe', () => {
    expect(HOW_GROUPS.map((g) => g.title)).toEqual(['Basics', 'Trust and Against', 'Who counts', 'Money', 'Adding', 'For agents'])
    for (const g of HOW_GROUPS) expect(HOW_QUESTIONS.filter((q) => q.group === g.id).length, g.title).toBeGreaterThan(1)
    const ids = [...HOW_QUESTIONS.map((q) => q.id), ...HOW_GROUPS.map((g) => g.id)]
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z-]*$/)
  })
  it('no word kept off agent screens, and no answer without a question mark in its question', () => {
    const view = howView(FEE)
    for (const q of view.groups.flatMap((g) => g.questions)) {
      expect(q.q.endsWith('?'), q.id).toBe(true)
      for (const w of WORDS_NOT_ON_AGENT_SCREENS) expect(`${q.q} ${q.a}`.toLowerCase(), `${q.id}: ${w}`).not.toMatch(new RegExp(`\\b${w.toLowerCase()}\\b`))
    }
  })
})

describe('no number is typed: each comes from its rule or from the contract', () => {
  // Every number replaced by a word: a digit left in any answer was typed in the copy.
  const words = (fee: HowNumbers['fee']): HowNumbers => ({
    contexts: ['CTX'], contextCount: 'COUNT' as unknown as number, dustFloor: 'DUST', countsAfterDays: 'DAYS' as unknown as number,
    established: { people: 'EP' as unknown as number, amount: 'EA' }, verified: { people: 'VP' as unknown as number, amount: 'VA' },
    disputed: { people: 'DP' as unknown as number, amount: 'DA', oneIn: 'ONEIN' as unknown as number },
    defaultTrust: 'DEFAULT', vaultFeesMaxPct: 'VAULTPCT', gatePeopleMax: 'GATEMAX' as unknown as number,
    pollSeconds: 'POLL' as unknown as number, fee, categoryCount: 'CATS' as unknown as number,
    contract: fee ? { minDeposit: 'MIN', atomCost: 'ATOM', tripleCost: 'TRIPLE' } : null, firstHundred: 'FIRST' as unknown as number,
    map: { drawn: 'DRAWN' as unknown as number, hubFrom: 'HUB' as unknown as number, files: 'FILES' as unknown as number, hours: 'HOURS' as unknown as number, folders: 'FOLDERS' as unknown as number, fileNames: ['FILE'], declaredIn: ['npm'], pastedAsks: true, folderNames: ['FOLDER'], libNames: ['LIB'] },
    registry: { newDays: 'NEWDAYS' as unknown as number, advisoryIds: 'ADVISORIES' as unknown as number, configMax: 'CONFIGMAX' as unknown as number },
  })
  it.each([['fee read', { fixed: 'FIXED', pct: 'PCT' }], ['fee not read', null]] as const)('%s', (_, fee) => {
    // Names that hold digits are names, not numbers: the ERC-8004 registry and the API's path.
    for (const q of HOW_QUESTIONS) expect(q.a(words(fee)).replace(/ERC-8004/g, 'ERC').replace(/\/api\/v1\//g, '/api/'), q.id).not.toMatch(/\d/)
    for (const q of HOW_QUESTIONS) expect(q.q, q.id).not.toMatch(/\d/)
  })
  it('the tiers, the floor, the days, Disputed: the ladder\'s own values', () => {
    const t = answer('tiers')
    expect(t).toContain(`at least ${AGENT_TIER_LADDER.trusted.minAttesters} people who count, with at least ${formatEther(AGENT_TIER_LADDER.trusted.minAttestedWei)} tTRUST`)
    expect(t).toContain(`at least ${AGENT_TIER_LADDER.verified.minAttesters} people and ${formatEther(AGENT_TIER_LADDER.verified.minAttestedWei)} tTRUST`)
    expect(t).toContain(`at least ${DISPUTED_RULE.minAgainst} people against who count, with at least ${formatEther(DISPUTED_RULE.minAgainstWei)} tTRUST behind them, and at least one in ${DISPUTED_RULE.oneIn}`)
    expect(answer('who-is-a-person')).toContain(`at least ${formatEther(DUST_FLOOR_DEPOSIT_WEI)} tTRUST there, and ${COUNTS_AFTER_DAYS} days after`)
    expect(answer('does-the-amount-count')).toContain(`Past ${formatEther(DUST_FLOOR_DEPOSIT_WEI)} tTRUST`)
    expect(answer('open-seat')).toContain(`${AGENT_TIER_LADDER.trusted.minAttesters} people who count make it Established, ${AGENT_TIER_LADDER.verified.minAttesters} make it Verified`)
    // Etap 14l: every context is named by its atom's label, so the list is the names, nothing more.
    expect(answer('trust-contexts')).toContain(`There are ${TRUST_CONTEXTS.length}: ${TRUST_CONTEXTS.map((c) => c.label).join(', ')}.`)
    expect(answer('trust-contexts')).not.toMatch(/on Intuition: /)
  })
  it('Etap 17, run B: "What do the warnings mean?", with the rule\'s own numbers and the one sentence about no warning', async () => {
    const { NEW_RELEASE_DAYS, ADVISORY_IDS_MAX, NO_WARNING_LINE } = await import('../registry-facts')
    const { CONFIG_CHECK_MAX } = await import('../config-check')
    const q = HOW_QUESTIONS.find((x) => x.id === 'warnings')!
    expect(q).toMatchObject({ group: 'basics', q: 'What do the warnings mean?', link: { href: '/check#config' } })
    const a = answer('warnings')
    expect(a).toContain(`first published under ${NEW_RELEASE_DAYS} days ago`)
    expect(a).toContain(`up to ${ADVISORY_IDS_MAX} are named`)
    expect(a).toContain(`up to ${CONFIG_CHECK_MAX} at a time`)
    expect(a).toContain(NO_WARNING_LINE.replace(/\.$/, ''))
    expect(a).toContain('never a person')
    expect(a).not.toMatch(/\bsafe\b/i)
  })
  it('"What do you read from my repo?" says what the reader and the paste box do, in their own words', async () => {
    const { MAP_PASTE, MAP_PASTE_SAYS, MAP_DECLARED, MAP_NOT_COUNTED, mapPasteWhere } = await import('../people-copy')
    const { PASTED_ASKS_REGISTRIES } = await import('../paste-rule')
    const { FILES, FILES_MAX } = await import('../repo-read')
    const { FOLDERS_MAX, WORKSPACE_FOLDERS, LIB_FOLDERS } = await import('../map-tools')
    const { WORKSPACE_SOURCES, PNPM_WORKSPACE, declaredIn } = await import('../map-workspaces')
    const a = answer('map-reads')

    // The paste box. Every sentence the box prints is in the answer, letter for letter, and in the box's order.
    const box = [MAP_PASTE_SAYS.read, MAP_PASTE_SAYS.ticked, mapPasteWhere(PASTED_ASKS_REGISTRIES), MAP_PASTE_SAYS.never]
    expect(a.endsWith(`A config you paste has two steps. In the box’s own words: ${box.join(' ')}`)).toBe(true)
    // ... and the box prints exactly these: its promise, the line beside the ticks, and where a ticked address goes.
    expect(MAP_PASTE.privacy).toBe(`${MAP_PASTE_SAYS.read} ${MAP_PASTE_SAYS.ticked} ${MAP_PASTE_SAYS.never}`)
    expect(MAP_PASTE.ticked).toBe(MAP_PASTE_SAYS.ticked)
    expect([MAP_PASTE.where, MAP_PASTE.whereOurs]).toEqual([MAP_PASTE_SAYS.where, MAP_PASTE_SAYS.whereOurs])
    const paste = code('components/map/MapPaste.tsx')
    for (const drawn of ['{MAP_PASTE.privacy}', '{MAP_PASTE.ticked}', '{mapPasteWhere(PASTED_ASKS_REGISTRIES)}']) expect(paste, drawn).toContain(drawn)
    // No sentence of its own about what leaves: the box's words come from the copy, never from a string typed in the component.
    expect(paste).not.toMatch(/['"`][^'"`\n]*(leave the page|go to AgentScore|never sent)[^'"`\n]*['"`]/)
    // Where a ticked address goes follows the one switch, on both: our server, then the registries (run B), or our list only (run A).
    expect(howNumbers(null).map.pastedAsks).toBe(PASTED_ASKS_REGISTRIES)
    const ours = HOW_QUESTIONS.find((q) => q.id === 'map-reads')!.a({ ...howNumbers(null), map: { ...howNumbers(null).map, pastedAsks: false } })
    expect(ours).toContain(MAP_PASTE_SAYS.whereOurs)
    expect(ours).not.toContain(MAP_PASTE_SAYS.where)
    expect(mapPasteWhere(true)).toMatch(/^They go to AgentScore, which .* asks npm, PyPI, GitHub and OSV /)
    expect(mapPasteWhere(false)).toMatch(/^They go to AgentScore, .* not passed on to npm, PyPI or GitHub\.$/)
    // What it said before Etap 17 is gone.
    expect(read('../README.md')).not.toMatch(/only the tools[’'] public addresses leave it/)
    expect(a).not.toMatch(/only the tools’ public addresses leave it|never a key, a header or the text itself/)

    // The repo. Every file, every source of declared workspaces and every folder the reader asks for by name, and its limits.
    for (const f of FILES) expect(a, f).toContain(f)
    expect(Object.keys(MAP_DECLARED).sort()).toEqual([...WORKSPACE_SOURCES].sort())
    for (const s of WORKSPACE_SOURCES) expect(a, s).toContain(MAP_DECLARED[s])
    expect(MAP_DECLARED.pnpm).toBe(PNPM_WORKSPACE)
    for (const f of [...WORKSPACE_FOLDERS, ...LIB_FOLDERS]) expect(a, f).toMatch(new RegExp(`\\b${f}\\b`))
    expect(a).toContain(`at most ${FOLDERS_MAX} folders and ${FILES_MAX} files`)
    expect(a).toContain(MAP_NOT_COUNTED)
    // Each source named is one the reader follows: a file of that kind declares a folder.
    const samples: Record<(typeof WORKSPACE_SOURCES)[number], [string, string]> = {
      npm: ['package.json', '{ "workspaces": ["src/*"] }'],
      pnpm: [PNPM_WORKSPACE, 'packages:\n  - "src/*"\n'],
      uv: ['pyproject.toml', '[tool.uv.workspace]\nmembers = ["src/*"]\n'],
      poetry: ['pyproject.toml', '[tool.poetry.dependencies]\ncore = { path = "src/core" }\n'],
    }
    for (const s of WORKSPACE_SOURCES) expect(declaredIn(...samples[s]).length, s).toBe(1)
  })
  it('Etap 14c: the labels, with the category count from the fixed list', async () => {
    const { CATEGORY_IDS } = await import('../item-category')
    expect(answer('labels')).toContain(`one of ${CATEGORY_IDS.length} categories by one written rule`)
    expect(answer('labels')).toContain('Only that one counts')
  })
  it('money: the default amount, the vault\'s fees, the opening deposit, and the FeeProxy\'s fee as read', () => {
    expect(answer('what-does-it-cost')).toContain(`starts at ${DEFAULT_TRUST_AMOUNT} tTRUST`)
    expect(answer('what-does-it-cost')).toContain(`up to ${pctOfBps(VAULT_DEPOSIT_FEES_MAX_BPS)}%`)
    expect(answer('what-does-it-cost', FEE)).toContain('fee on a deposit is 0.01 tTRUST plus 1.5%, read from the contract')
    expect(answer('what-does-it-cost', null)).toContain(HOW_FEE_UNREAD)
    expect(answer('what-does-it-cost', null)).not.toMatch(/plus [\d.]+%/)
    // Etap 14g: the opening deposit is the contract's minimum, read; not read, the answer names no amount.
    expect(answer('against-signatures', null, MINIMUMS)).toContain('puts the smallest deposit the contract takes (0.01 tTRUST, read from the contract) on the Trust side')
    expect(answer('against-signatures')).toContain('puts the smallest deposit the contract takes on the Trust side')
    expect(answer('against-signatures')).not.toMatch(/\d/)
    expect(pctOfBps(200n)).toBe('2')
    expect(pctOfBps(150n)).toBe('1.5')
    expect(pctOfBps(5n)).toBe('0.05')
    expect(feeWords(null)).toBeNull()
  })
  it('Etap 14g: "Why did my first Trust cost more?" is answered with the contract\'s numbers, or says it could not read them', async () => {
    const q = HOW_QUESTIONS.find((x) => x.id === 'first-trust-cost')!
    expect(q).toMatchObject({ group: 'money', q: 'Why did my first Trust cost more?' })
    const read = answer('first-trust-cost', null, MINIMUMS)
    // A cost rounds up to six decimals, as the dialog prints it: never less than the wallet is asked for.
    expect(read).toContain('Creating the statement costs 0.100001 tTRUST, and putting an agent, tool or skill on the list costs 0.100001 tTRUST more when it is not there yet')
    expect(read).toContain('The contract also takes no deposit under 0.01 tTRUST.')
    expect(read).toContain('It is paid once, by the first person: the next person who trusts it for the same trust context pays their own amount and the fee, nothing for creation.')
    const unread = answer('first-trust-cost')
    expect(unread).toContain(HOW_CONTRACT_UNREAD)
    expect(unread).not.toMatch(/\d/)
    expect(contractWords(null)).toBeNull()
    expect(howView(null, MINIMUMS).contractRead).toBe(true)
    expect(howView(null).contractRead).toBe(false)
    // The read: MultiVault's generalConfig and the two costs; failed or slow → null, never a number.
    resetContractMinimumsCacheForTests()
    const ok = { chain: { id: 13579 }, readContract: vi.fn(async ({ functionName }: { functionName: string }) => (functionName === 'generalConfig' ? ['0x0', '0x0', 10_000n, '0x0', MINIMUMS.minDepositWei, 1n, 1n, 0n] : functionName === 'getAtomCost' ? MINIMUMS.atomCostWei : MINIMUMS.tripleCostWei)) } as unknown as PublicClient
    expect(await readHowMinimums(ok)).toMatchObject({ minDepositWei: MINIMUMS.minDepositWei, atomCostWei: MINIMUMS.atomCostWei, tripleCostWei: MINIMUMS.tripleCostWei })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    resetContractMinimumsCacheForTests()
    const down = { chain: { id: 13579 }, readContract: vi.fn(async () => { throw new Error('rpc down') }) } as unknown as PublicClient
    expect(await readHowMinimums(down)).toBeNull()
    const slow = { chain: { id: 13579 }, readContract: vi.fn(() => new Promise(() => {})) } as unknown as PublicClient
    expect(await readHowMinimums(slow, 20)).toBeNull()
    vi.restoreAllMocks()
  })
  it('for agents: the gate\'s people cap and the live page\'s interval', () => {
    expect(answer('agent-asks')).toContain(`up to ${GATE_PEOPLE_MAX} of the people`)
    expect(answer('gate-live')).toContain(`every ${GATE_PAGE_POLL_SECONDS} seconds`)
  })
  it('the fee is read from the FeeProxy; a failed or slow read is null, never a number', async () => {
    const ok = { readContract: vi.fn(async ({ functionName }: { functionName: string }) => (functionName === 'depositFixedFee' ? FEE.fixedFee : FEE.bps)) } as unknown as PublicClient
    expect(await readHowFee(ok)).toEqual(FEE)
    const down = { readContract: vi.fn(async () => { throw new Error('rpc down') }) } as unknown as PublicClient
    expect(await readHowFee(down)).toBeNull()
    const slow = { readContract: vi.fn(() => new Promise(() => {})) } as unknown as PublicClient
    expect(await readHowFee(slow, 20)).toBeNull()
    expect(howNumbers(null).fee).toBeNull()
  })
})

describe('the page', () => {
  it('one h1 and one line, the groups closed under a list of them, every question with its anchor', () => {
    const html = renderToStaticMarkup(createElement(HowPageView, { view: howView(null) }))
    expect(html.match(/<h1/g)).toHaveLength(1)
    expect(html).toContain('data-page-purpose')
    expect(html.match(/data-testid="how-group"/g)).toHaveLength(HOW_GROUPS.length)
    expect(html).not.toMatch(/<details[^>]* open/)
    for (const q of HOW_QUESTIONS) expect(html, q.id).toContain(`id="${q.id}"`)
    for (const g of HOW_GROUPS) expect(html, g.id).toContain(`href="#${g.id}"`)
    expect(html).toContain('data-fee="unread"')
  })
  it('server-rendered, regenerated, the fee read live through readHowFee', () => {
    const page = code('app/how/page.tsx')
    expect(page).toMatch(/export const revalidate = \d+/)
    expect(page).toMatch(/const \[fee, minimums, data\] = await Promise\.all\(\[readHowFee\(pub\), readHowMinimums\(pub\), getLandingData\(\)\]\)/)
    expect(page).toMatch(/<HowPageView view=\{howView\(fee, minimums\)\} \/>/)
  })
})

describe('everything links here', () => {
  it('every "?" explainer links to its own answer', () => {
    const ids = new Set(HOW_QUESTIONS.map((q) => q.id))
    for (const term of Object.keys(EXPLAINERS) as ExplainerTerm[]) expect(ids.has(EXPLAINER_HOW[term]), term).toBe(true)
    expect(code('components/shared/Explainer.tsx')).toMatch(/href=\{`\/how#\$\{EXPLAINER_HOW\[term\]\}`\}/)
  })
  it('the menu\'s More, the footer and the landing\'s How it works', () => {
    expect(HOW_IT_WORKS_HREF).toBe('/how')
    expect(MORE_NAV.some((i) => i.href === '/how')).toBe(true)
    expect(FOOTER_COLUMNS[0].items.some((i) => i.href === '/how')).toBe(true)
    expect(code('components/landing/HowItWorks.tsx')).toMatch(/href=\{HOW_IT_WORKS_HREF\}/)
  })
})
