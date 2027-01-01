/**
 * Shared by screenshots.spec.ts (what to capture) and warmup.ts (what to
 * pre-compile). Keeping one list means a new route can't be captured cold.
 */

// Term ids of the three reference agents used across the Etap 3/4b work
// (same ids as src/lib/__tests__/agent-profile.test.ts; OPEN CLAW from
// /api/v1/agents). `/agents?open=<id>` is the page's own deep-link.
export const AGENTS = {
  dackie: '0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb',
  luda: '0x82d87d9517b68e653418c0e49805b36aca3e33a00536af25fc319f5c24802c5a',
  openclaw: '0x0d579846f21a66f35efafb2339d182e27560ec9f9d8ea64f7f1d9929d20a2d7d',
} as const

/**
 * Etap 10b — items named by their address. ARP's atom exists on testnet (ARP made it); the second
 * has no atom yet (see below); the third is a package name npm does not have.
 */
export const ITEMS = {
  withAtom: 'github.com/intuition-box/ARP',
  // Etap 14j: every seed has had its atom since the owner created the missing ones (read 2026-12-17, block
  // 10,056,234: 0 of 44 missing), so the tool with no atom is one that is on no list. It was this repository
  // until somebody trusted it and so created its atom (2026-12-30 10:55 UTC); now it is GitHub's own example
  // repository (read that day: no atom). The day somebody creates this one, it needs another real address with none.
  noAtom: 'github.com/octocat/Hello-World',
  unknownPackage: 'npmjs.com/package/this-package-does-not-exist-xyz-123',
  /** Etap 13, run B: a skill agents have reported on through ARP (two "worked" lines on 2026-12-09); no person has spoken. */
  arpReported: 'github.com/anthropics/skills?skill=pdf',
} as const

/** Etap 16 — people: the owner's test wallet, its ENS name, and a name nobody has (.eth is a person, never a tool). */
export const PEOPLE = {
  wallet: '0x139219107C1eBE569f543C581b3B807Cf6740006',
  name: 'kryptoremontier.eth',
  nobody: 'this-name-does-not-exist-xyz-123.eth',
} as const

/**
 * Etap 11 — STAND-IN items (tests/e2e/against-standin.cjs): two addresses that name nothing, with
 * people who do not exist on chain, added to the harness server's reads only. Testnet has no Against
 * position on any statement we read (2026-12-09), so a card with both sides and a Disputed card
 * cannot be shot from live data. Every shot of them is named `standin-*`.
 */
export const STAND_IN_ITEMS = {
  bothSides: 'github.com/agentscore-harness/stand-in-both-sides',
  disputed: 'github.com/agentscore-harness/stand-in-disputed',
} as const

/** The slashes of an address stay readable in a link, as the app writes them (lib/gate-page.ts). */
const inQuery = (value: string) => encodeURIComponent(value).replace(/%2F/gi, '/')

export const ROUTES = {
  landing: '/',
  agents: '/agents',
  agentProfile: (id: string) => `/agents/${id}`,
  domains: '/domains',
  evaluators: '/evaluators',
  leaderboard: '/leaderboard',
  claims: '/claims',
  skills: '/skills',
  intuforge: '/explore/intuforge',
  check: '/check',
  /** Etap 12: every frozen section, one line and one link each. */
  archive: '/archive',
  register: '/register',
  checkCard: (id: string) => `/check/${id}`,
  checkBuilder: '/check?builder=1',
  /** The card by address: redirects to the permalink when the atom exists, else draws it here. */
  checkAddress: (address: string, slug?: string) => `/check?q=${address}${slug ? `&for=${slug}` : ''}`,
  badge: (id: string) => `/badge/${id}.svg`,
  /** Etap 14: You (the connected wallet) and a person's public record. */
  profile: '/profile',
  record: (address: string) => `/profile/${address}`,
  /** Etap 14 Run B: the questions people ask, and the declared topics (archive). */
  how: '/how',
  topics: '/archive/topics',
  adminFees: '/admin/fees',
  /** Etap 12c: what is configured on this deployment, for the owner. */
  adminSetup: '/admin/setup',
  /** Etap 14k: the predicate workshop, read from both chains. */
  adminPredicates: '/admin/predicates',
  /** Etap 13, run B: the gate's decision live — the thing asked about, and the caller's policy as query parameters. */
  gate: (q?: string, policy = '') => (q ? `/gate?q=${inQuery(q)}${policy ? `&${policy}` : ''}` : '/gate'),
  gateOg: (q: string, policy = '') => `/gate/og?q=${inQuery(q)}${policy ? `&${policy}` : ''}`,
} as const

/** The /gate pages the harness opens: each state of the decision, from real answers. */
export const GATE_SHOTS = {
  allow: ROUTES.gate(AGENTS.luda, 'minPeople=1'),
  deny: ROUTES.gate(ITEMS.withAtom),
  nobody: ROUTES.gate(ITEMS.noAtom),
  ageRule: ROUTES.gate(ITEMS.withAtom, 'minPeople=1&minAgeDays=0'),
  /** Etap 19 A: the policy that asks for no people. */
  warnings: ROUTES.gate('npmjs.com/package/@playwright/mcp', 'policy=warnings'),
  /** No registry stands behind it: nothing was checked, so it is no yes. */
  nothingChecked: ROUTES.gate('https://mcp.example.com/sse', 'policy=warnings'),
  refused: ROUTES.gate(AGENTS.luda, 'minTier=trusted&minPeople=1'),
  empty: ROUTES.gate(),
  /** Etap 14e: one area under its two names: the name answers use, and its atom's label on Intuition. */
  areaShown: ROUTES.gate(AGENTS.luda, 'minPeople=1&area=Payments%20%2F%20Commerce'),
  areaOnChain: ROUTES.gate(AGENTS.luda, 'minPeople=1&area=payment'),
  /** Etap 11, stand-in items: the default policy on a Disputed item, and the caller's own limit on people against. */
  standInDisputed: ROUTES.gate(STAND_IN_ITEMS.disputed),
  standInMaxAgainst: ROUTES.gate(STAND_IN_ITEMS.bothSides, 'minPeople=1&maxPeopleAgainst=0'),
} as const

/** The card of the item agents reported on, by its address (its `?skill=` kept inside `q`). */
export const ARP_ITEM_CARD = ROUTES.checkAddress(inQuery(ITEMS.arpReported))

/**
 * Every distinct route the harness visits, loaded once in a browser before the
 * shots. `?open=` is included because the modal lazy-loads its own chunks.
 */
export const WARMUP_PATHS: string[] = [
  ROUTES.landing,
  ROUTES.how,
  `${ROUTES.domains}?context=ai-coding`,
  ROUTES.agents,
  `${ROUTES.agents}?open=${AGENTS.dackie}`,
  ROUTES.agentProfile(AGENTS.dackie),
  ROUTES.domains,
  ROUTES.evaluators,
  ROUTES.leaderboard,
  ROUTES.claims,
  ROUTES.skills,
  ROUTES.intuforge,
  ROUTES.check,
  ROUTES.checkCard(AGENTS.dackie),
  ROUTES.checkCard(AGENTS.luda),
  ROUTES.agentProfile(AGENTS.luda),
  ROUTES.adminFees,
  ROUTES.adminSetup,
  ROUTES.adminPredicates,
  ROUTES.checkAddress(ITEMS.noAtom),
  // Etap 16: the map; the whole one, and one repo.
  '/map',
  '/map?q=github.com/intuition-box/Ontology',
  // Etap 12: the Archive page and where the redirects land.
  ROUTES.archive,
  '/agents?kind=skill',
  // Etap 14: You, a public record (the owner's test wallet), and the pages the purpose check visits.
  ROUTES.profile,
  ROUTES.record('0x139219107C1eBE569f543C581b3B807Cf6740006'),
  '/docs',
  '/explore/intuforge/register',
  // Every agent and item a shot opens: its own server reads (the profile's header parts, the card's
  // attestations) are then in the cache before the first shot, so a cap measures a warm read.
  ROUTES.agentProfile(AGENTS.openclaw),
  `${ROUTES.agents}?open=${AGENTS.luda}`,
  `${ROUTES.agents}?open=${AGENTS.openclaw}`,
  ROUTES.checkAddress(ITEMS.withAtom),
  ROUTES.checkAddress(ITEMS.unknownPackage),
  ROUTES.checkBuilder,
  // Etap 13, run B: the gate's page in each state, and the item agents reported on.
  GATE_SHOTS.empty,
  GATE_SHOTS.allow,
  GATE_SHOTS.deny,
  GATE_SHOTS.nobody,
  GATE_SHOTS.ageRule,
  GATE_SHOTS.warnings,
  '/archive/docs',
  // Etap 14e: a context nobody has spoken in yet, and the gate asked for it (one page: the other name is the same read).
  `${ROUTES.domains}?context=payments-commerce`,
  GATE_SHOTS.areaShown,
  ARP_ITEM_CARD,
  // Etap 11: the Against dialog's pages and the stand-in items, read once before the first shot.
  `${ROUTES.checkCard(AGENTS.luda)}?for=ai-coding`,
  ROUTES.checkAddress(STAND_IN_ITEMS.bothSides),
  ROUTES.checkAddress(STAND_IN_ITEMS.disputed),
  GATE_SHOTS.standInDisputed,
  GATE_SHOTS.standInMaxAgainst,
]
