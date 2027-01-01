/**
 * The site map (Etap 14): every route under `src/app`, the question it answers, who it is for, and
 * where it is linked from. One question, one place (the owner's map, `docs/SITE_MAP.md`).
 *
 * `docs/SITE_MAP.md` is written from this file (`npm run site-map`), and a test fails when the two
 * differ, when a route under `src/app` is missing here, or when a page outside the archive and admin
 * has no link: every `linkedFrom` names a file and the exact text in it that links the route.
 * Pure data: no I/O.
 */

export type MapGroup =
  /** The menu's Start: the three jobs. */
  | 'start'
  /** The menu's More. */
  | 'more'
  /** A page reached from another page (a card, a record). */
  | 'page'
  /** For builders and agents: docs, machine-readable files, the API. */
  | 'developer'
  /** Routes the app's own pages call; not a page. */
  | 'app'
  /** Older sections: off the menu, still working (`/archive`). */
  | 'archive'
  /** The admin wallet's pages and their routes. */
  | 'admin'

export interface MapLink {
  /** Where, in words. */
  where: string
  /** The file that holds the link (from the repository root). */
  file: string
  /** The exact text in that file that makes the link. */
  needle: string
}

export interface MapEntry {
  route: string
  /** The question the route answers, in the visitor's words. */
  question: string
  /** Who it is for. */
  who: string
  group: MapGroup
  /** A page (drawn for a person) or a route (an answer for a program, an image, a redirect). */
  kind: 'page' | 'route' | 'redirect'
  linkedFrom: MapLink[]
  /** Nothing links it on purpose: a program asks for its fixed address, or for one that is not there (Etap 19 A). */
  byAddress?: true
  /** One more fact a reader needs (a redirect's target, a flag). */
  note?: string
}

const NAV = 'src/components/layout/nav-items.ts'
const FOOTER = 'src/components/layout/Footer.tsx'
const ARCHIVE_COPY = 'src/lib/people-copy.ts'
const ENDPOINTS = 'src/lib/api-endpoints.ts'
const DOCS = 'src/app/docs/page.tsx'

const VISITOR = 'Anyone about to use an agent, a tool or a skill'
const PERSON = 'A person who used it'
const BUILDER = 'Builders and their agents'
const OWNER = 'The owner (admin wallet)'

/** The owner's map: one question, one place (the brief of Etap 14, owner approved). */
export const THE_MAP: ReadonlyArray<{ question: string; place: string; menu: string }> = [
  { question: 'Can I trust this?', place: '/check', menu: 'Start: Check before you use' },
  { question: 'What does this run on, and which of it works?', place: '/map', menu: 'Start: The map' },
  { question: 'What do people use and trust?', place: '/agents (the list)', menu: 'Start: Trust what you use' },
  { question: 'How does my agent ask?', place: '/docs, /gate', menu: 'Start: For developers' },
  { question: 'Trusted for what?', place: '/domains', menu: 'More: Trust contexts' },
  { question: 'What did I say, and what do I hold?', place: '/profile', menu: 'More: You (with a wallet connected)' },
  { question: 'How does it work?', place: '/how', menu: 'More: How it works' },
  { question: 'Older sections', place: '/archive', menu: 'footer' },
]

export const SITE_MAP: readonly MapEntry[] = [
  // ── Start ────────────────────────────────────────────────────────────────────────────────────
  {
    route: '/', question: 'What is AgentScore, and where do I start?', who: VISITOR, group: 'start', kind: 'page',
    linkedFrom: [{ where: 'the logo in the top bar', file: 'src/components/layout/Navbar.tsx', needle: 'href="/"' }, { where: 'the footer', file: FOOTER, needle: 'href="/"' }],
  },
  {
    route: '/check', question: 'Can I trust this?', who: VISITOR, group: 'start', kind: 'page',
    linkedFrom: [{ where: 'the menu: Start, Check before you use', file: NAV, needle: "href: '/check'" }],
  },
  {
    route: '/check/[id]', question: 'Who trusts this one, who is against it, and for what?', who: VISITOR, group: 'page', kind: 'page',
    linkedFrom: [
      { where: '/check, when the address has an atom', file: 'src/app/check/page.tsx', needle: 'checkPermalink' },
      { where: 'a card\'s permalink', file: 'src/components/check/CheckShare.tsx', needle: '`/check/${id}`' },
    ],
  },
  {
    route: '/check/[id]/og', question: 'What does a shared card link preview as?', who: 'Link previews (chat apps, X)', group: 'page', kind: 'route',
    linkedFrom: [{ where: 'the card\'s page metadata', file: 'src/app/check/[id]/page.tsx', needle: '/og' }],
  },
  {
    route: '/agents', question: 'What do people use and trust?', who: VISITOR, group: 'start', kind: 'page',
    linkedFrom: [{ where: 'the menu: Start, Trust what you use', file: NAV, needle: "href: '/agents'" }],
  },
  {
    route: '/agents/[id]', question: 'Everything about one agent: its people, its backing, its record', who: VISITOR, group: 'page', kind: 'page',
    linkedFrom: [{ where: 'an agent card', file: 'src/components/agents/AgentCard.tsx', needle: '`/agents/${' }],
  },
  {
    route: '/docs', question: 'How does my agent ask?', who: BUILDER, group: 'start', kind: 'page',
    linkedFrom: [{ where: 'the menu: Start, For developers', file: NAV, needle: "href: '/docs'" }, { where: 'the footer: Build, Docs', file: FOOTER, needle: "href: '/docs'" }],
  },
  {
    route: '/gate', question: 'What would the gate answer about this, right now?', who: BUILDER, group: 'start', kind: 'page',
    linkedFrom: [{ where: 'the live answer on /docs and every gate link', file: 'src/lib/gate-page.ts', needle: "'/gate" }],
  },
  {
    route: '/gate/og', question: 'What does a shared gate link preview as?', who: 'Link previews (chat apps, X)', group: 'page', kind: 'route',
    linkedFrom: [{ where: 'the gate page\'s metadata', file: 'src/lib/gate-page.ts', needle: 'gate/og' }],
  },
  {
    route: '/map', question: 'What does this run on, and which of it works?', who: VISITOR, group: 'start', kind: 'page',
    linkedFrom: [
      { where: 'the menu: Start, The map', file: NAV, needle: "href: '/map'" },
      { where: 'the landing\'s first screen, a field for a repo', file: 'src/components/landing/Hero.tsx', needle: '<MapDoor' },
      { where: 'every tool in the landing\'s living map', file: 'src/components/landing/HomeMap.tsx', needle: 'mapHref(' },
      { where: 'a tool\'s card on /check', file: 'src/components/check/CheckResultCard.tsx', needle: 'mapHref(' },
    ],
  },
  {
    route: '/map/og', question: 'What does a shared map link preview as?', who: 'Link previews (chat apps, X)', group: 'page', kind: 'route',
    linkedFrom: [{ where: 'the map\'s page metadata', file: 'src/lib/map-links.ts', needle: '/map/og' }],
  },
  {
    route: '/map/[owner]/[repo]', question: 'What does a repo\'s README show of its map? (a picture, served from what is kept)', who: 'A README on GitHub', group: 'page', kind: 'route',
    linkedFrom: [{ where: 'the map of a repo: Put it in your README', file: 'src/lib/map-links.ts', needle: '/map/${repo}.svg' }],
  },

  // ── More ─────────────────────────────────────────────────────────────────────────────────────
  {
    route: '/domains', question: 'Trusted for what?', who: VISITOR, group: 'more', kind: 'page',
    linkedFrom: [{ where: 'the menu: More, Trust contexts', file: NAV, needle: "href: '/domains'" }],
  },
  {
    route: '/how', question: 'How does it work?', who: VISITOR, group: 'more', kind: 'page',
    linkedFrom: [
      { where: 'the menu: More, How it works; the footer', file: NAV, needle: "HOW_IT_WORKS_HREF = '/how'" },
      { where: 'the landing\'s How it works', file: 'src/components/landing/HowItWorks.tsx', needle: 'href={HOW_IT_WORKS_HREF}' },
      { where: 'every "?" explainer', file: 'src/components/shared/Explainer.tsx', needle: 'href={`/how#${EXPLAINER_HOW[term]}`}' },
    ],
  },
  {
    route: '/profile', question: 'What did I say, and what do I hold?', who: 'The person whose wallet is connected', group: 'more', kind: 'page',
    linkedFrom: [{ where: 'the menu: More, You (with a wallet connected)', file: NAV, needle: "href: '/profile'" }, { where: 'the wallet button in the top bar', file: 'src/components/wallet/WalletButton.tsx', needle: 'href="/profile"' }],
  },
  {
    route: '/profile/[address]', question: 'What has this person said, and when?', who: VISITOR, group: 'page', kind: 'page',
    linkedFrom: [{ where: 'every name in a People block', file: 'src/components/trust/PeopleBlock.tsx', needle: 'href={`/profile/${p.wallet}`}' }, { where: 'You: your public record', file: 'src/components/you/YouPage.tsx', needle: 'href={`/profile/${p.address}`}' }, { where: 'the Backers tab of an agent', file: 'src/components/profile/BackersList.tsx', needle: '`/profile/${' }],
  },
  {
    route: '/archive', question: 'Where did the older sections go?', who: 'Anyone who used them before', group: 'archive', kind: 'page',
    linkedFrom: [{ where: 'the footer: Archive', file: NAV, needle: "ARCHIVE_HREF = '/archive'" }],
  },
  // ── For developers ───────────────────────────────────────────────────────────────────────────
  {
    route: '/llms.txt', question: 'What can an agent read about AgentScore in one file?', who: BUILDER, group: 'developer', kind: 'route',
    linkedFrom: [{ where: 'the footer: Build, llms.txt', file: FOOTER, needle: "href: '/llms.txt'" }],
  },
  {
    route: '/openapi.json', question: 'What does the REST API take and answer, as OpenAPI?', who: BUILDER, group: 'developer', kind: 'route',
    linkedFrom: [{ where: '/docs, every route', file: DOCS, needle: '/openapi.json' }, { where: '/llms.txt', file: 'src/app/llms.txt/route.ts', needle: '/openapi.json' }, { where: '/robots.txt', file: 'src/lib/robots.ts', needle: '/openapi.json' }],
  },
  {
    route: '/robots.txt', question: 'What may a robot read?', who: 'Search engines and crawlers', group: 'developer', kind: 'route',
    byAddress: true, linkedFrom: [], note: 'Asked for by its fixed address; it names the sitemap. The archive, the lab and the admin pages answer `X-Robots-Tag: noindex` (next.config.js).',
  },
  {
    route: '/sitemap.xml', question: 'Which pages, tools and agents are there?', who: 'Search engines and crawlers', group: 'developer', kind: 'route',
    linkedFrom: [{ where: '/robots.txt', file: 'src/lib/robots.ts', needle: '/sitemap.xml' }],
    note: 'The pages, the seed tools, and everything people spoke about.',
  },
  {
    route: '/api/[[...path]]', question: 'What does an address under /api that is no route answer?', who: BUILDER, group: 'developer', kind: 'route',
    byAddress: true, linkedFrom: [], note: 'A 404 as JSON. Every real route is more specific and wins.',
  },
  {
    route: '/skill.md', question: 'What does an agent add to its skills to ask first?', who: BUILDER, group: 'developer', kind: 'route',
    linkedFrom: [{ where: '/llms.txt', file: 'src/app/llms.txt/route.ts', needle: '/skill.md' }],
  },
  {
    route: '/.well-known/agent.json', question: 'What is AgentScore, as an A2A agent card?', who: BUILDER, group: 'developer', kind: 'route',
    linkedFrom: [{ where: '/llms.txt', file: 'src/app/llms.txt/route.ts', needle: '.well-known/agent.json' }],
  },
  {
    route: '/badge/[id]', question: 'What does the README badge say about it?', who: 'Builders, in their README', group: 'developer', kind: 'route',
    linkedFrom: [{ where: 'the builder\'s door on a card', file: 'src/components/check/BuilderDoor.tsx', needle: '/badge/' }],
  },
  {
    route: '/api/mcp-gate', question: 'The one-tool MCP server (should_i_trust, read-only)', who: BUILDER, group: 'developer', kind: 'route',
    linkedFrom: [{ where: '/docs, the MCP section', file: DOCS, needle: '/api/mcp-gate' }],
  },
  {
    route: '/api/mcp-gate/[transport]', question: 'The one-tool MCP server, by transport', who: BUILDER, group: 'developer', kind: 'route',
    linkedFrom: [{ where: 'the add command builders paste', file: 'src/lib/gate-docs.ts', needle: '/api/mcp-gate' }],
  },
  {
    route: '/api/mcp-gate/schema', question: 'Which fields does a gate answer have, as a JSON Schema?', who: BUILDER, group: 'developer', kind: 'route',
    linkedFrom: [{ where: 'the tool description and /docs', file: 'src/lib/gate-docs.ts', needle: '/api/mcp-gate/schema' }],
  },
  {
    route: '/api/mcp', question: 'The MCP server (12 tools)', who: BUILDER, group: 'developer', kind: 'route',
    linkedFrom: [{ where: '/docs, the MCP section', file: DOCS, needle: '/api/mcp' }],
  },
  {
    route: '/api/mcp/[transport]', question: 'The MCP server, by transport', who: BUILDER, group: 'developer', kind: 'route',
    linkedFrom: [{ where: 'the add command builders paste', file: 'src/lib/gate-docs.ts', needle: '/api/mcp' }],
  },
  ...apiV1([
    ['/api/v1', 'Which routes does the API have?', 'api_index'],
    ['/api/v1/agents', 'Which agents are listed, by people?', 'agents'],
    ['/api/v1/agents/[id]', 'One agent, with its people and backing', 'agent_detail'],
    ['/api/v1/agents/[id]/trust', 'One agent\'s trust, in detail', 'agent_trust'],
    ['/api/v1/agents/[id]/card', 'One agent\'s A2A card', 'agent_card'],
    ['/api/v1/agents/[id]/timeline', 'One agent\'s trust events over time', 'agent_timeline'],
    ['/api/v1/agents/[id]/gate', 'Should my agent use this agent? (the older gate route)', 'agent_gate'],
    ['/api/v1/gate', 'Should my agent use this? (any address or id)', 'gate'],
    ['/api/v1/gate/batch', 'Should my agent use these? (a whole config, up to 20 addresses in one call)', 'gate_batch'],
    ['/api/v1/skills', 'Skills (deprecated)', 'skills'],
    ['/api/v1/skills/[id]', 'One skill (deprecated)', 'skill_detail'],
    ['/api/v1/domains', 'Which trust contexts are there?', 'domains'],
    ['/api/v1/domains/[id]/agents', 'Who is trusted for one context?', 'domain_agents'],
    ['/api/v1/evaluators', 'Evaluators (deprecated)', 'evaluators'],
    ['/api/v1/evaluators/[address]', 'One evaluator (deprecated)', 'evaluator_profile'],
    ['/api/v1/trust/query', 'A trust query over several agents', 'trust_query'],
    ['/api/v1/leaderboard', 'The leaderboard (deprecated)', 'leaderboard'],
    ['/api/v1/stats', 'How many agents pass the gate? (the North Star)', 'stats'],
  ]),
  {
    route: '/api/v1/forge/projects', question: 'IntuForge projects (deprecated)', who: BUILDER, group: 'archive', kind: 'route',
    linkedFrom: [{ where: '/docs, the endpoint list', file: DOCS, needle: "path: '/api/v1/forge/projects'" }],
  },
  {
    route: '/api/v1/forge/projects/[id]', question: 'One IntuForge project (deprecated)', who: BUILDER, group: 'archive', kind: 'route',
    linkedFrom: [{ where: 'IntuForge', file: 'src/lib/forge/constants.ts', needle: "FORGE_API_BASE = '/api/v1/forge'" }],
  },
  {
    route: '/api/v1/forge/projects/[id]/trust', question: 'One IntuForge project\'s trust (deprecated)', who: BUILDER, group: 'archive', kind: 'route',
    linkedFrom: [{ where: 'IntuForge', file: 'src/lib/forge/constants.ts', needle: "FORGE_API_BASE = '/api/v1/forge'" }],
  },
  {
    route: '/api/v1/forge/leaderboard', question: 'The IntuForge leaderboard (deprecated)', who: BUILDER, group: 'archive', kind: 'route',
    linkedFrom: [{ where: 'IntuForge', file: 'src/lib/forge/constants.ts', needle: "FORGE_API_BASE = '/api/v1/forge'" }],
  },
  {
    route: '/api/v1/forge/stats', question: 'IntuForge numbers (deprecated)', who: BUILDER, group: 'archive', kind: 'route',
    linkedFrom: [{ where: 'IntuForge', file: 'src/lib/forge/constants.ts', needle: "FORGE_API_BASE = '/api/v1/forge'" }],
  },
  // ── Routes the app's pages call ──────────────────────────────────────────────────────────────
  {
    route: '/api/v1/agents/page', question: 'The list, as the /agents page and the search read it', who: 'The app', group: 'app', kind: 'route',
    linkedFrom: [{ where: 'the list and the search', file: 'src/lib/search-list.ts', needle: '/api/v1/agents/page' }],
  },
  {
    route: '/api/v1/agents/page/[id]', question: 'One agent\'s modal, as the list reads it', who: 'The app', group: 'app', kind: 'route',
    linkedFrom: [{ where: 'the agent modal', file: 'src/app/agents/agents-client.tsx', needle: '/api/v1/agents/page/' }],
  },
  {
    route: '/api/v1/refresh', question: 'Read this again now (after a transaction)', who: 'The app', group: 'app', kind: 'route',
    linkedFrom: [{ where: 'after a signed transaction', file: 'src/lib/refresh-client.ts', needle: '/api/v1/refresh' }],
  },
  {
    route: '/api/items/labels', question: 'What each card on the list says it does (its category)', who: 'The app', group: 'app', kind: 'route',
    linkedFrom: [{ where: 'the list (/agents)', file: 'src/lib/use-labels.ts', needle: '/api/items/labels' }],
  },
  {
    route: '/api/map/address', question: 'What does this address run on, and who spoke about each tool?', who: 'The app', group: 'app', kind: 'route',
    linkedFrom: [{ where: 'the map, for an address', file: 'src/lib/map-client.ts', needle: '/api/map/address' }],
  },
  {
    route: '/api/map/tool', question: 'Which atom does a statement about this tool go on?', who: 'The app', group: 'app', kind: 'route',
    linkedFrom: [{ where: 'the map, before the dialog opens', file: 'src/lib/map-client.ts', needle: "'/api/map/tool'," }],
  },
  {
    route: '/api/map/tools', question: 'Who spoke about the tools of a pasted config? (public addresses only)', who: 'The app', group: 'app', kind: 'route',
    linkedFrom: [{ where: 'the map, for a pasted config', file: 'src/lib/map-client.ts', needle: "'/api/map/tools'" }],
  },
  {
    route: '/api/map/whole', question: 'Every tool on the list, for the whole map', who: 'The app', group: 'app', kind: 'route',
    linkedFrom: [{ where: 'the map: The whole map', file: 'src/lib/map-client.ts', needle: "'/api/map/whole'" }],
  },  {
    route: '/api/map/list', question: 'Who spoke about the tools of a list link? (the addresses in the link, in its order)', who: 'The app', group: 'app', kind: 'route',
    linkedFrom: [{ where: 'the map, for a list link', file: 'src/lib/map-client.ts', needle: "'/api/map/list'" }],
  },
  {
    route: '/api/map/said', question: 'Count one Trust or Against started from a map, one press of the two buttons under its picture, or one way a map was shared (a number, nothing about the visitor)', who: 'The app', group: 'app', kind: 'route',
    linkedFrom: [{ where: 'the map, when a side is chosen one of the two buttons under the picture is pressed, or the map is shared', file: 'src/lib/map-client.ts', needle: "'/api/map/said'" }],
  },

  {
    route: '/api/people/first-100', question: 'Which wallets hold the "First 100" mark, and who is on the way?', who: 'The app', group: 'app', kind: 'route',
    linkedFrom: [{ where: 'the People block, You, a public record', file: 'src/lib/use-first-100.ts', needle: "'/api/people/first-100'" }],
  },
  {
    route: '/api/items/pin', question: 'Pin a new tool\'s record before its atom is made', who: 'The app', group: 'app', kind: 'route',
    linkedFrom: [{ where: 'the first Trust on a new address', file: 'src/lib/attest-service.ts', needle: '/api/items/pin' }],
  },
  {
    route: '/api/items/facts', question: 'What does its registry say about one address? (deprecated, a placeholder, archived, advisories)', who: 'The app', group: 'app', kind: 'route',
    linkedFrom: [{ where: 'the card on /check and the map\'s panel', file: 'src/components/trust/RegistrySays.tsx', needle: "fetch('/api/items/facts'" }],
  },
  {
    route: '/api/check/config', question: 'What do the registries and people say about the servers of a pasted config? (ticked addresses only)', who: 'The app', group: 'app', kind: 'route',
    linkedFrom: [{ where: 'the config check on /check and on the home page', file: 'src/lib/config-check-client.ts', needle: "CONFIG_CHECK_ROUTE = '/api/check/config'" }],
  },
  {
    route: '/api/check/said', question: 'Count one person who said something after checking a config (a number, nothing else)', who: 'The app', group: 'app', kind: 'route',
    linkedFrom: [{ where: 'the trust dialog, after a statement', file: 'src/lib/config-said.ts', needle: "fetch('/api/check/said'" }],
  },
  {
    route: '/api/items/warnings', question: 'The two honest warnings for one statement', who: 'The app', group: 'app', kind: 'route',
    linkedFrom: [{ where: 'the card and the trust dialog', file: 'src/components/attest/AttestButton.tsx', needle: '/api/items/warnings' }],
  },
  {
    route: '/api/names', question: 'The names (ENS) of the wallets on a page', who: 'The app', group: 'app', kind: 'route',
    linkedFrom: [{ where: 'every People block', file: 'src/lib/person-names-client.ts', needle: '/api/names' }],
  },
  {
    route: '/api/feedback', question: 'Send a bug report', who: 'The app', group: 'app', kind: 'route',
    linkedFrom: [{ where: 'Report a bug, in the footer', file: 'src/components/shared/BugReportModal.tsx', needle: '/api/feedback' }],
  },
  {
    route: '/api/feedback/status', question: 'Is there anywhere to keep a bug report?', who: 'The app', group: 'app', kind: 'route',
    linkedFrom: [{ where: 'Report a bug, when its form opens', file: 'src/components/shared/BugReportModal.tsx', needle: "'/api/feedback/status'" }],
  },
  {
    route: '/api/feedback/[id]', question: 'Mark a bug report done', who: OWNER, group: 'admin', kind: 'route',
    linkedFrom: [{ where: '/admin/feedback', file: 'src/components/admin/FeedbackAdminClient.tsx', needle: '/api/feedback/' }],
  },
  // ── Admin ────────────────────────────────────────────────────────────────────────────────────
  ...admin([
    ['/admin/predicates', 'Which atoms does the core write and know, and does each chain hold them?', "href: '/admin/predicates'"],
    ['/admin/feedback', 'What bugs have people reported?', "href: '/admin/feedback'"],
    ['/admin/fees', 'What fee does the FeeProxy take, and how do I change it?', "href: '/admin/fees'"],
    ['/admin/setup', 'What is configured on this deployment?', "href: '/admin/setup'"],
  ]),
  {
    route: '/api/admin/predicates', question: 'Which of the workshop\'s atoms does each chain hold? (the predicate workshop\'s read)', who: OWNER, group: 'admin', kind: 'route',
    linkedFrom: [{ where: '/admin/predicates', file: 'src/components/admin/PredicateWorkshop.tsx', needle: '/api/admin/predicates' }],
  },
  {
    route: '/api/admin/predicates/pin', question: 'Pin a new predicate\'s document before its atom is created', who: OWNER, group: 'admin', kind: 'route',
    linkedFrom: [{ where: '/admin/predicates, Create it', file: 'src/components/admin/PredicateCreate.tsx', needle: "fetch('/api/admin/predicates/pin'" }],
  },
  {
    route: '/api/admin/setup', question: 'What is configured on this deployment? (the setup page\'s read)', who: OWNER, group: 'admin', kind: 'route',
    linkedFrom: [{ where: '/admin/setup', file: 'src/components/admin/SetupAdminClient.tsx', needle: "fetch('/api/admin/setup'" }],
  },
  {
    route: '/api/admin/setup/map-asks', question: 'How many times was a public repo put on the map? (a number, never which one)', who: OWNER, group: 'admin', kind: 'route',
    linkedFrom: [{ where: '/admin/setup, The map', file: 'src/components/admin/SetupAdminClient.tsx', needle: '/api/admin/setup/map-asks' }],
  },
  {
    route: '/api/admin/setup/test-pin', question: 'Does pinning work? (Test pinning)', who: OWNER, group: 'admin', kind: 'route',
    linkedFrom: [{ where: '/admin/setup, Test pinning', file: 'src/components/admin/SetupAdminClient.tsx', needle: "fetch('/api/admin/setup/test-pin'" }],
  },
  {
    route: '/api/admin/setup/config-checks', question: 'How many configs were checked, how many had a warning, how many people then said something?', who: OWNER, group: 'admin', kind: 'route',
    linkedFrom: [{ where: '/admin/setup, The config check', file: 'src/components/admin/SetupAdminClient.tsx', needle: "fetch('/api/admin/setup/config-checks'" }],
  },
  {
    route: '/api/admin/setup/pin-seed', question: 'Pin one seed tool\'s record before its atom is created (Create the missing seed atoms)', who: OWNER, group: 'admin', kind: 'route',
    linkedFrom: [{ where: '/admin/setup, Create the missing seed atoms', file: 'src/components/admin/SeedAtomsCard.tsx', needle: "fetch('/api/admin/setup/pin-seed'" }],
  },
  {
    route: '/api/admin/setup/contract-seen', question: 'Mark the contract\'s minimums as seen (the admin wallet\'s signature)', who: OWNER, group: 'admin', kind: 'route',
    linkedFrom: [{ where: '/admin/setup, Mark these as seen', file: 'src/components/admin/SetupAdminClient.tsx', needle: "fetch('/api/admin/setup/contract-seen'" }],
  },
  // ── Archive ──────────────────────────────────────────────────────────────────────────────────
  {
    route: '/archive/docs', question: 'How did the older parts work? (agents, claims, evaluators, backing score, fees, contracts)', who: 'Anyone who used them before', group: 'archive', kind: 'page',
    linkedFrom: [{ where: '/archive', file: ARCHIVE_COPY, needle: "href: '/archive/docs'" }, { where: '/docs, its last row', file: DOCS, needle: 'href="/archive/docs"' }],
    note: 'The eight tabs /docs had until Etap 19 A; their anchors on /docs lead here.',
  },
  {
    route: '/archive/topics', question: 'What do agents say about themselves? (declared topics, older)', who: 'Anyone who used them before', group: 'archive', kind: 'page',
    note: 'Etap 14 Run B: the free-text topics that were under the trust contexts on /domains. They change no count.',
    linkedFrom: [{ where: '/archive', file: ARCHIVE_COPY, needle: "href: '/archive/topics'" }],
  },
  {
    route: '/claims', question: 'Statements without a context of use (older)', who: 'Anyone who used them before', group: 'archive', kind: 'page',
    linkedFrom: [{ where: '/archive', file: ARCHIVE_COPY, needle: "href: '/claims'" }],
  },
  {
    route: '/evaluators', question: 'Evaluator records (older)', who: 'Anyone who used them before', group: 'archive', kind: 'page',
    linkedFrom: [{ where: '/archive', file: ARCHIVE_COPY, needle: "href: '/evaluators'" }],
  },
  {
    route: '/explore/intuforge', question: 'The project launchpad (older)', who: 'Anyone who used it before', group: 'archive', kind: 'page',
    linkedFrom: [{ where: '/archive', file: ARCHIVE_COPY, needle: "href: '/explore/intuforge'" }],
  },
  {
    route: '/explore/intuforge/[id]', question: 'One IntuForge project (older)', who: 'Anyone who used it before', group: 'archive', kind: 'page',
    linkedFrom: [{ where: 'an IntuForge project card', file: 'src/components/intuforge/ProjectCard.tsx', needle: '`/explore/intuforge/${' }],
  },
  {
    route: '/explore/intuforge/register', question: 'Register an IntuForge project (older)', who: 'Anyone who used it before', group: 'archive', kind: 'page',
    linkedFrom: [{ where: 'IntuForge', file: 'src/app/explore/intuforge/page.tsx', needle: '/explore/intuforge/register' }],
  },
  {
    route: '/skills', question: 'Skills (older): now the list with the Skills filter on', who: 'Anyone who used them before', group: 'archive', kind: 'redirect',
    note: 'Redirects to /agents?kind=skill. /skills?open=<id> still opens an older skill position.',
    linkedFrom: [{ where: '/archive', file: ARCHIVE_COPY, needle: "name: 'Skills'" }],
  },
  {
    route: '/register', question: 'Register an agent or a skill (older): now one door on /check', who: 'Anyone with an old link', group: 'archive', kind: 'redirect',
    note: 'Redirects to /check.', linkedFrom: [],
  },
  {
    route: '/leaderboard', question: 'The leaderboard (retired: a ranking of people invites farming)', who: 'Anyone with an old link', group: 'archive', kind: 'redirect',
    note: 'Redirects to /agents.', linkedFrom: [{ where: '/archive', file: ARCHIVE_COPY, needle: "name: 'Leaderboard'" }],
  },
  {
    route: '/api/v1/agents/register', question: 'Register an agent from a program (older)', who: BUILDER, group: 'archive', kind: 'route',
    note: 'Not linked: adding moved to one door on /check; kept so older callers keep working.', linkedFrom: [],
  },
  {
    route: '/lab/poc', question: 'A working page (development only)', who: 'Developers of this repository', group: 'archive', kind: 'page',
    note: 'Not linked on purpose: a working page.', linkedFrom: [],
  },
  {
    route: '/test-intuition', question: 'A working page (development only)', who: 'Developers of this repository', group: 'archive', kind: 'page',
    note: 'Not linked on purpose; it answers only with NEXT_PUBLIC_ENABLE_TEST_PAGE=true.', linkedFrom: [],
  },
]

function apiV1(rows: ReadonlyArray<readonly [string, string, string]>): MapEntry[] {
  return rows.map(([route, question, key]) => ({
    route, question, who: BUILDER, group: 'developer' as const, kind: 'route' as const,
    linkedFrom: [{ where: `the API index (\`${key}\`)`, file: ENDPOINTS, needle: `${key}: '` }],
  }))
}

function admin(rows: ReadonlyArray<readonly [string, string, string]>): MapEntry[] {
  return rows.map(([route, question, needle]) => ({
    route, question, who: OWNER, group: 'admin' as const, kind: 'page' as const,
    linkedFrom: [{ where: 'the menu: Admin (the admin wallet only)', file: NAV, needle }],
  }))
}

/** Groups that need no link: the archive is reached from /archive, admin from the admin menu. */
export const UNLINKED_ALLOWED: ReadonlySet<MapGroup> = new Set(['archive', 'admin'])

const GROUP_TITLE: Record<MapGroup, string> = {
  start: 'Start (the menu)',
  more: 'More (the menu)',
  page: 'Pages reached from other pages',
  developer: 'For developers and agents',
  app: 'Routes the app\'s own pages call',
  archive: 'Archive (older sections, still working)',
  admin: 'Admin',
}
const GROUP_ORDER: readonly MapGroup[] = ['start', 'more', 'page', 'developer', 'app', 'archive', 'admin']

const cell = (s: string) => s.replace(/\|/g, '\\|')

/** `docs/SITE_MAP.md`, from the map. */
export function renderSiteMap(): string {
  const lines: string[] = [
    '# Site map',
    '',
    '<!-- Written by `npm run site-map` from `src/lib/site-map.ts`. Edit that file, not this one: a test compares them. -->',
    '',
    'Every route under `src/app`: the question it answers, who it is for, and where it is linked from.',
    'A test (`src/lib/__tests__/site-map.test.ts`) fails when a route is missing here, or when a page outside the',
    'archive and admin has no link from the menu, the footer or another page.',
    '',
    '## One question, one place',
    '',
    '| The visitor\'s question | Place | Menu |',
    '|---|---|---|',
    ...THE_MAP.map((m) => `| ${cell(m.question)} | ${cell(m.place)} | ${cell(m.menu)} |`),
  ]
  for (const group of GROUP_ORDER) {
    const rows = SITE_MAP.filter((e) => e.group === group)
    if (rows.length === 0) continue
    lines.push('', `## ${GROUP_TITLE[group]}`, '', '| Route | Question | For | Linked from |', '|---|---|---|---|')
    for (const e of rows) {
      const from = e.linkedFrom.length > 0
        ? e.linkedFrom.map((l) => `${l.where} (\`${l.file}\`)`).join('; ')
        : '—'
      const question = e.note ? `${e.question}. ${e.note}` : e.question
      lines.push(`| \`${e.route}\` | ${cell(question)} | ${cell(e.who)} | ${cell(from)} |`)
    }
  }
  return `${lines.join('\n')}\n`
}
