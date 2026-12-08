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
 * is on the seed list with no atom yet; the third is a package name npm does not have.
 */
export const ITEMS = {
  withAtom: 'github.com/intuition-box/ARP',
  noAtom: 'github.com/modelcontextprotocol/servers',
  unknownPackage: 'npmjs.com/package/this-package-does-not-exist-xyz-123',
} as const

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
  checkCard: (id: string) => `/check/${id}`,
  checkBuilder: '/check?builder=1',
  /** The card by address: redirects to the permalink when the atom exists, else draws it here. */
  checkAddress: (address: string, slug?: string) => `/check?q=${address}${slug ? `&for=${slug}` : ''}`,
  badge: (id: string) => `/badge/${id}.svg`,
  adminFees: '/admin/fees',
} as const

/**
 * Every distinct route the harness visits, loaded once in a browser before the
 * shots. `?open=` is included because the modal lazy-loads its own chunks.
 */
export const WARMUP_PATHS: string[] = [
  ROUTES.landing,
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
  ROUTES.checkAddress(ITEMS.noAtom),
  // Every agent and item a shot opens: its own server reads (the profile's header parts, the card's
  // attestations) are then in the cache before the first shot, so a cap measures a warm read.
  ROUTES.agentProfile(AGENTS.openclaw),
  `${ROUTES.agents}?open=${AGENTS.luda}`,
  `${ROUTES.agents}?open=${AGENTS.openclaw}`,
  ROUTES.checkAddress(ITEMS.withAtom),
  ROUTES.checkAddress(ITEMS.unknownPackage),
  ROUTES.checkBuilder,
]
