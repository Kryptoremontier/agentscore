# Site map

<!-- Written by `npm run site-map` from `src/lib/site-map.ts`. Edit that file, not this one: a test compares them. -->

Every route under `src/app`: the question it answers, who it is for, and where it is linked from.
A test (`src/lib/__tests__/site-map.test.ts`) fails when a route is missing here, or when a page outside the
archive and admin has no link from the menu, the footer or another page.

## One question, one place

| The visitor's question | Place | Menu |
|---|---|---|
| Can I trust this? | /check | Start: Check before you use |
| What does this run on, and which of it works? | /map | Start: The map |
| What do people use and trust? | /agents (the list) | Start: Trust what you use |
| How does my agent ask? | /docs, /gate | Start: For developers |
| Trusted for what? | /domains | More: Trust contexts |
| What did I say, and what do I hold? | /profile | More: You (with a wallet connected) |
| How does it work? | /how | More: How it works |
| Older sections | /archive | footer |

## Start (the menu)

| Route | Question | For | Linked from |
|---|---|---|---|
| `/` | What is AgentScore, and where do I start? | Anyone about to use an agent, a tool or a skill | the logo in the top bar (`src/components/layout/Navbar.tsx`); the footer (`src/components/layout/Footer.tsx`) |
| `/check` | Can I trust this? | Anyone about to use an agent, a tool or a skill | the menu: Start, Check before you use (`src/components/layout/nav-items.ts`) |
| `/agents` | What do people use and trust? | Anyone about to use an agent, a tool or a skill | the menu: Start, Trust what you use (`src/components/layout/nav-items.ts`) |
| `/docs` | How does my agent ask? | Builders and their agents | the menu: Start, For developers (`src/components/layout/nav-items.ts`); the footer: Build, Docs (`src/components/layout/Footer.tsx`) |
| `/gate` | What would the gate answer about this, right now? | Builders and their agents | the live answer on /docs and every gate link (`src/lib/gate-page.ts`) |
| `/map` | What does this run on, and which of it works? | Anyone about to use an agent, a tool or a skill | the menu: Start, The map (`src/components/layout/nav-items.ts`); the landing's first screen, a field for a repo (`src/components/landing/Hero.tsx`); every tool in the landing's living map (`src/components/landing/HomeMap.tsx`); a tool's card on /check (`src/components/check/CheckResultCard.tsx`) |

## More (the menu)

| Route | Question | For | Linked from |
|---|---|---|---|
| `/domains` | Trusted for what? | Anyone about to use an agent, a tool or a skill | the menu: More, Trust contexts (`src/components/layout/nav-items.ts`) |
| `/how` | How does it work? | Anyone about to use an agent, a tool or a skill | the menu: More, How it works; the footer (`src/components/layout/nav-items.ts`); the landing's How it works (`src/components/landing/HowItWorks.tsx`); every "?" explainer (`src/components/shared/Explainer.tsx`) |
| `/profile` | What did I say, and what do I hold? | The person whose wallet is connected | the menu: More, You (with a wallet connected) (`src/components/layout/nav-items.ts`); the wallet button in the top bar (`src/components/wallet/WalletButton.tsx`) |

## Pages reached from other pages

| Route | Question | For | Linked from |
|---|---|---|---|
| `/check/[id]` | Who trusts this one, who is against it, and for what? | Anyone about to use an agent, a tool or a skill | /check, when the address has an atom (`src/app/check/page.tsx`); a card's permalink (`src/components/check/CheckShare.tsx`) |
| `/check/[id]/og` | What does a shared card link preview as? | Link previews (chat apps, X) | the card's page metadata (`src/app/check/[id]/page.tsx`) |
| `/agents/[id]` | Everything about one agent: its people, its backing, its record | Anyone about to use an agent, a tool or a skill | an agent card (`src/components/agents/AgentCard.tsx`) |
| `/gate/og` | What does a shared gate link preview as? | Link previews (chat apps, X) | the gate page's metadata (`src/lib/gate-page.ts`) |
| `/map/og` | What does a shared map link preview as? | Link previews (chat apps, X) | the map's page metadata (`src/lib/map-links.ts`) |
| `/map/[owner]/[repo]` | What does a repo's README show of its map? (a picture, served from what is kept) | A README on GitHub | the map of a repo: Put it in your README (`src/lib/map-links.ts`) |
| `/profile/[address]` | What has this person said, and when? | Anyone about to use an agent, a tool or a skill | every name in a People block (`src/components/trust/PeopleBlock.tsx`); You: your public record (`src/components/you/YouPage.tsx`); the Backers tab of an agent (`src/components/profile/BackersList.tsx`) |

## For developers and agents

| Route | Question | For | Linked from |
|---|---|---|---|
| `/llms.txt` | What can an agent read about AgentScore in one file? | Builders and their agents | the footer: Build, llms.txt (`src/components/layout/Footer.tsx`) |
| `/openapi.json` | What does the REST API take and answer, as OpenAPI? | Builders and their agents | /docs, every route (`src/app/docs/page.tsx`); /llms.txt (`src/app/llms.txt/route.ts`); /robots.txt (`src/lib/robots.ts`) |
| `/robots.txt` | What may a robot read?. Asked for by its fixed address; it names the sitemap. The archive, the lab and the admin pages answer `X-Robots-Tag: noindex` (next.config.js). | Search engines and crawlers | — |
| `/sitemap.xml` | Which pages, tools and agents are there?. The pages, the seed tools, and everything people spoke about. | Search engines and crawlers | /robots.txt (`src/lib/robots.ts`) |
| `/api/[[...path]]` | What does an address under /api that is no route answer?. A 404 as JSON. Every real route is more specific and wins. | Builders and their agents | — |
| `/skill.md` | What does an agent add to its skills to ask first? | Builders and their agents | /llms.txt (`src/app/llms.txt/route.ts`) |
| `/.well-known/agent.json` | What is AgentScore, as an A2A agent card? | Builders and their agents | /llms.txt (`src/app/llms.txt/route.ts`) |
| `/badge/[id]` | What does the README badge say about it? | Builders, in their README | the builder's door on a card (`src/components/check/BuilderDoor.tsx`) |
| `/api/mcp-gate` | The one-tool MCP server (should_i_trust, read-only) | Builders and their agents | /docs, the MCP section (`src/app/docs/page.tsx`) |
| `/api/mcp-gate/[transport]` | The one-tool MCP server, by transport | Builders and their agents | the add command builders paste (`src/lib/gate-docs.ts`) |
| `/api/mcp-gate/schema` | Which fields does a gate answer have, as a JSON Schema? | Builders and their agents | the tool description and /docs (`src/lib/gate-docs.ts`) |
| `/api/mcp` | The MCP server (12 tools) | Builders and their agents | /docs, the MCP section (`src/app/docs/page.tsx`) |
| `/api/mcp/[transport]` | The MCP server, by transport | Builders and their agents | the add command builders paste (`src/lib/gate-docs.ts`) |
| `/api/v1` | Which routes does the API have? | Builders and their agents | the API index (`api_index`) (`src/lib/api-endpoints.ts`) |
| `/api/v1/agents` | Which agents are listed, by people? | Builders and their agents | the API index (`agents`) (`src/lib/api-endpoints.ts`) |
| `/api/v1/agents/[id]` | One agent, with its people and backing | Builders and their agents | the API index (`agent_detail`) (`src/lib/api-endpoints.ts`) |
| `/api/v1/agents/[id]/trust` | One agent's trust, in detail | Builders and their agents | the API index (`agent_trust`) (`src/lib/api-endpoints.ts`) |
| `/api/v1/agents/[id]/card` | One agent's A2A card | Builders and their agents | the API index (`agent_card`) (`src/lib/api-endpoints.ts`) |
| `/api/v1/agents/[id]/timeline` | One agent's trust events over time | Builders and their agents | the API index (`agent_timeline`) (`src/lib/api-endpoints.ts`) |
| `/api/v1/agents/[id]/gate` | Should my agent use this agent? (the older gate route) | Builders and their agents | the API index (`agent_gate`) (`src/lib/api-endpoints.ts`) |
| `/api/v1/gate` | Should my agent use this? (any address or id) | Builders and their agents | the API index (`gate`) (`src/lib/api-endpoints.ts`) |
| `/api/v1/gate/batch` | Should my agent use these? (a whole config, up to 20 addresses in one call) | Builders and their agents | the API index (`gate_batch`) (`src/lib/api-endpoints.ts`) |
| `/api/v1/skills` | Skills (deprecated) | Builders and their agents | the API index (`skills`) (`src/lib/api-endpoints.ts`) |
| `/api/v1/skills/[id]` | One skill (deprecated) | Builders and their agents | the API index (`skill_detail`) (`src/lib/api-endpoints.ts`) |
| `/api/v1/domains` | Which trust contexts are there? | Builders and their agents | the API index (`domains`) (`src/lib/api-endpoints.ts`) |
| `/api/v1/domains/[id]/agents` | Who is trusted for one context? | Builders and their agents | the API index (`domain_agents`) (`src/lib/api-endpoints.ts`) |
| `/api/v1/evaluators` | Evaluators (deprecated) | Builders and their agents | the API index (`evaluators`) (`src/lib/api-endpoints.ts`) |
| `/api/v1/evaluators/[address]` | One evaluator (deprecated) | Builders and their agents | the API index (`evaluator_profile`) (`src/lib/api-endpoints.ts`) |
| `/api/v1/trust/query` | A trust query over several agents | Builders and their agents | the API index (`trust_query`) (`src/lib/api-endpoints.ts`) |
| `/api/v1/leaderboard` | The leaderboard (deprecated) | Builders and their agents | the API index (`leaderboard`) (`src/lib/api-endpoints.ts`) |
| `/api/v1/stats` | How many agents pass the gate? (the North Star) | Builders and their agents | the API index (`stats`) (`src/lib/api-endpoints.ts`) |

## Routes the app's own pages call

| Route | Question | For | Linked from |
|---|---|---|---|
| `/api/v1/agents/page` | The list, as the /agents page and the search read it | The app | the list and the search (`src/lib/search-list.ts`) |
| `/api/v1/agents/page/[id]` | One agent's modal, as the list reads it | The app | the agent modal (`src/app/agents/agents-client.tsx`) |
| `/api/v1/refresh` | Read this again now (after a transaction) | The app | after a signed transaction (`src/lib/refresh-client.ts`) |
| `/api/items/labels` | What each card on the list says it does (its category) | The app | the list (/agents) (`src/lib/use-labels.ts`) |
| `/api/map/address` | What does this address run on, and who spoke about each tool? | The app | the map, for an address (`src/lib/map-client.ts`) |
| `/api/map/tool` | Which atom does a statement about this tool go on? | The app | the map, before the dialog opens (`src/lib/map-client.ts`) |
| `/api/map/tools` | Who spoke about the tools of a pasted config? (public addresses only) | The app | the map, for a pasted config (`src/lib/map-client.ts`) |
| `/api/map/whole` | Every tool on the list, for the whole map | The app | the map: The whole map (`src/lib/map-client.ts`) |
| `/api/map/list` | Who spoke about the tools of a list link? (the addresses in the link, in its order) | The app | the map, for a list link (`src/lib/map-client.ts`) |
| `/api/map/said` | Count one Trust or Against started from a map, one press of the two buttons under its picture, or one way a map was shared (a number, nothing about the visitor) | The app | the map, when a side is chosen one of the two buttons under the picture is pressed, or the map is shared (`src/lib/map-client.ts`) |
| `/api/people/first-100` | Which wallets hold the "First 100" mark, and who is on the way? | The app | the People block, You, a public record (`src/lib/use-first-100.ts`) |
| `/api/items/pin` | Pin a new tool's record before its atom is made | The app | the first Trust on a new address (`src/lib/attest-service.ts`) |
| `/api/items/facts` | What does its registry say about one address? (deprecated, a placeholder, archived, advisories) | The app | the card on /check and the map's panel (`src/components/trust/RegistrySays.tsx`) |
| `/api/check/config` | What do the registries and people say about the servers of a pasted config? (ticked addresses only) | The app | the config check on /check and on the home page (`src/lib/config-check-client.ts`) |
| `/api/check/said` | Count one person who said something after checking a config (a number, nothing else) | The app | the trust dialog, after a statement (`src/lib/config-said.ts`) |
| `/api/items/warnings` | The two honest warnings for one statement | The app | the card and the trust dialog (`src/components/attest/AttestButton.tsx`) |
| `/api/names` | The names (ENS) of the wallets on a page | The app | every People block (`src/lib/person-names-client.ts`) |
| `/api/feedback` | Send a bug report | The app | Report a bug, in the footer (`src/components/shared/BugReportModal.tsx`) |
| `/api/feedback/status` | Is there anywhere to keep a bug report? | The app | Report a bug, when its form opens (`src/components/shared/BugReportModal.tsx`) |

## Archive (older sections, still working)

| Route | Question | For | Linked from |
|---|---|---|---|
| `/archive` | Where did the older sections go? | Anyone who used them before | the footer: Archive (`src/components/layout/nav-items.ts`) |
| `/api/v1/forge/projects` | IntuForge projects (deprecated) | Builders and their agents | /docs, the endpoint list (`src/app/docs/page.tsx`) |
| `/api/v1/forge/projects/[id]` | One IntuForge project (deprecated) | Builders and their agents | IntuForge (`src/lib/forge/constants.ts`) |
| `/api/v1/forge/projects/[id]/trust` | One IntuForge project's trust (deprecated) | Builders and their agents | IntuForge (`src/lib/forge/constants.ts`) |
| `/api/v1/forge/leaderboard` | The IntuForge leaderboard (deprecated) | Builders and their agents | IntuForge (`src/lib/forge/constants.ts`) |
| `/api/v1/forge/stats` | IntuForge numbers (deprecated) | Builders and their agents | IntuForge (`src/lib/forge/constants.ts`) |
| `/archive/docs` | How did the older parts work? (agents, claims, evaluators, backing score, fees, contracts). The eight tabs /docs had until Etap 19 A; their anchors on /docs lead here. | Anyone who used them before | /archive (`src/lib/people-copy.ts`); /docs, its last row (`src/app/docs/page.tsx`) |
| `/archive/topics` | What do agents say about themselves? (declared topics, older). Etap 14 Run B: the free-text topics that were under the trust contexts on /domains. They change no count. | Anyone who used them before | /archive (`src/lib/people-copy.ts`) |
| `/claims` | Statements without a context of use (older) | Anyone who used them before | /archive (`src/lib/people-copy.ts`) |
| `/evaluators` | Evaluator records (older) | Anyone who used them before | /archive (`src/lib/people-copy.ts`) |
| `/explore/intuforge` | The project launchpad (older) | Anyone who used it before | /archive (`src/lib/people-copy.ts`) |
| `/explore/intuforge/[id]` | One IntuForge project (older) | Anyone who used it before | an IntuForge project card (`src/components/intuforge/ProjectCard.tsx`) |
| `/explore/intuforge/register` | Register an IntuForge project (older) | Anyone who used it before | IntuForge (`src/app/explore/intuforge/page.tsx`) |
| `/skills` | Skills (older): now the list with the Skills filter on. Redirects to /agents?kind=skill. /skills?open=<id> still opens an older skill position. | Anyone who used them before | /archive (`src/lib/people-copy.ts`) |
| `/register` | Register an agent or a skill (older): now one door on /check. Redirects to /check. | Anyone with an old link | — |
| `/leaderboard` | The leaderboard (retired: a ranking of people invites farming). Redirects to /agents. | Anyone with an old link | /archive (`src/lib/people-copy.ts`) |
| `/api/v1/agents/register` | Register an agent from a program (older). Not linked: adding moved to one door on /check; kept so older callers keep working. | Builders and their agents | — |
| `/lab/poc` | A working page (development only). Not linked on purpose: a working page. | Developers of this repository | — |
| `/test-intuition` | A working page (development only). Not linked on purpose; it answers only with NEXT_PUBLIC_ENABLE_TEST_PAGE=true. | Developers of this repository | — |

## Admin

| Route | Question | For | Linked from |
|---|---|---|---|
| `/api/feedback/[id]` | Mark a bug report done | The owner (admin wallet) | /admin/feedback (`src/components/admin/FeedbackAdminClient.tsx`) |
| `/admin/predicates` | Which atoms does the core write and know, and does each chain hold them? | The owner (admin wallet) | the menu: Admin (the admin wallet only) (`src/components/layout/nav-items.ts`) |
| `/admin/feedback` | What bugs have people reported? | The owner (admin wallet) | the menu: Admin (the admin wallet only) (`src/components/layout/nav-items.ts`) |
| `/admin/fees` | What fee does the FeeProxy take, and how do I change it? | The owner (admin wallet) | the menu: Admin (the admin wallet only) (`src/components/layout/nav-items.ts`) |
| `/admin/setup` | What is configured on this deployment? | The owner (admin wallet) | the menu: Admin (the admin wallet only) (`src/components/layout/nav-items.ts`) |
| `/api/admin/predicates` | Which of the workshop's atoms does each chain hold? (the predicate workshop's read) | The owner (admin wallet) | /admin/predicates (`src/components/admin/PredicateWorkshop.tsx`) |
| `/api/admin/predicates/pin` | Pin a new predicate's document before its atom is created | The owner (admin wallet) | /admin/predicates, Create it (`src/components/admin/PredicateCreate.tsx`) |
| `/api/admin/setup` | What is configured on this deployment? (the setup page's read) | The owner (admin wallet) | /admin/setup (`src/components/admin/SetupAdminClient.tsx`) |
| `/api/admin/setup/map-asks` | How many times was a public repo put on the map? (a number, never which one) | The owner (admin wallet) | /admin/setup, The map (`src/components/admin/SetupAdminClient.tsx`) |
| `/api/admin/setup/test-pin` | Does pinning work? (Test pinning) | The owner (admin wallet) | /admin/setup, Test pinning (`src/components/admin/SetupAdminClient.tsx`) |
| `/api/admin/setup/config-checks` | How many configs were checked, how many had a warning, how many people then said something? | The owner (admin wallet) | /admin/setup, The config check (`src/components/admin/SetupAdminClient.tsx`) |
| `/api/admin/setup/pin-seed` | Pin one seed tool's record before its atom is created (Create the missing seed atoms) | The owner (admin wallet) | /admin/setup, Create the missing seed atoms (`src/components/admin/SeedAtomsCard.tsx`) |
| `/api/admin/setup/contract-seen` | Mark the contract's minimums as seen (the admin wallet's signature) | The owner (admin wallet) | /admin/setup, Mark these as seen (`src/components/admin/SetupAdminClient.tsx`) |
