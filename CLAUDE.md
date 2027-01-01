# AgentScore — Working Notes for AI Coding Agents

> If you are an AI coding agent (Claude Code, Cursor, etc.) working on this repo,
> read this file first. It contains the conventions, gotchas, and architecture
> decisions you need to be productive without breaking things.

## North Star (docs/STRATEGY_REVIEW_2026-11.md §10)

- **The North Star is the number of agents that pass the default gate** (Established or above):
  `agentsEstablished + agentsVerified` in `GET /api/v1/stats`.
- **A new surface must raise it.** An etap that does not shorten "a builder sends a link → 3 people
  trust the agent" does not start.

## What this project is

AgentScore is an on-chain reputation marketplace for AI agents on Intuition Protocol.
Three apps live in this repo:

1. **AgentScore** (`/agents`, `/skills`, `/claims`, `/profile`) — trust scoring for AI agents
2. **IntuForge** (`/explore/intuforge`) — project launchpad reusing the same scoring engine
3. **API + MCP** (`/api/v1`, `/api/mcp`) — programmatic access for agents and frameworks

## Stack

- Next.js 14.2.35 (App Router, RSC + Client Components; the version is `next` in `package.json`)
- TypeScript (strict)
- Tailwind CSS
- viem + wagmi v2 for blockchain
- Hasura GraphQL for indexed Intuition data
- mcp-handler for MCP server

## The headline: people per side, per context (Etap 12, thesis §6 P4)

**The score is people: how many trust it, how many are against it, and for what.** Wherever AgentScore
shows or returns one number about an item, it is people. Capital on an item's own vault is *backing*
(next section): API only, never the headline, never the default ranking, never an input to the tier or the gate.

- **On every agent and item object (REST, MCP)**: `people: { for, against }` (distinct people who count)
  and `peoplePending: { for, against }` (there, not counting yet), from the tier rule's own result
  (`peopleFieldsOf` in `src/lib/people-headline.ts`); null when the attestation read failed, never 0.
  Per trust context: the gate's `areas` / `areasAgainst`, the card's "who said what".
- **Order**: `/api/v1/agents`, MCP `search_agents` and `compare_agents` rank by people for (most first), then
  people against (fewest first), then the people still waiting (`compareByPeople`). `?sort=backing` (or the
  old `?sort=score`) gives the order from before Etap 12. Money is never a key in the people order (a test reads it).
- **`/api/v1/stats` → `mostTrusted`** `{ id, name, peopleFor, peopleAgainst, tier }`: the first of the people
  order with at least one person for who counts; null when nobody counts for any agent. It is the first entry of
  `/api/v1/agents` whenever that entry has anybody for it. `topAgent` stays, with `basis: "backing"`, deprecated;
  no screen shows it. `mostTrusted` is placed after every older stats key.
- **Additions only**: no field was removed or renamed and every old field keeps its value
  (`src/lib/__tests__/api-contract.test.ts` walks every leaf of the answers recorded before Etap 12).
- **Two honest warnings** (`src/lib/honest-warnings.ts`, read in `honest-warnings-data.ts`): "The share price is
  X% below its peak: early holders have redeemed." (indexer `share_price_changes`, curve 2, from 1%) and "One
  wallet holds X% of this side." (`getDiversityDiagnostic` on tTRUST put in, above half, two people or more).
  Only when true; a failed read is no line. On the `/check` card and in the dialog before signing
  (`GET /api/items/warnings`, an app route). The tier, the gate, the reader and the stats never import them (a test checks).
- **Backing is two plain lines (Etap 12, plan §8)**: no Buy, Sell, PnL, bonding curve or curve chart on agent
  surfaces. "Backing: X tTRUST by N wallets" (X = put in minus taken out on the atom vault, `backingTotalsOf`) and,
  for a wallet with a backing position, its amount and `Redeem backing` (`components/agents/BackingLines.tsx`,
  `src/lib/backing-lines.ts`): shares read with `getShares` on every curve and side, the amount = the contract's
  `previewRedeem`; a preview not read disables the button. Nobody is left with a locked deposit.
- **The home page says one thing per screen (2026-12-30, the first person from outside)**: the headline, one field and the
  map; under the map one button, "Check your agent's config" (to the config box, whole in sight on a phone); the config
  box; How it works in three short steps; the closing call. Nothing else goes on it. Trust over time (`#trust-over-time`)
  and the trust contexts (`#trusted-for`) are on `/how` under the questions; the live gate answer (`#agents-ask-first`)
  is on `/docs` (Etap 19 A: read in the page itself, in the row under its five steps). The older anchors
  on `/` lead there (`moved-sections.ts`). The four ways in that stood under the map are the footer's Start column.
- **One product (Etap 12)**: menu Start: Check before you use · The map (Etap 16, run 1d) · Trust what you use ·
  For developers; More: Trust contexts, How it works; Admin. Frozen sections are on `/archive` (one footer link). `/skills` → `/agents?kind=skill` (Etap 14; not with
  `?open=`: You opens older skill positions there), `/register` → `/check`, `/leaderboard` → `/agents`
  (`next.config.js`, temporary). `/claims`, `/evaluators`, `/explore/intuforge` still work.
- **Agent tier = attestations only, both sides** (thesis §6 "Agent tiers"): `agentTierOf(entries)` in
  `src/lib/agent-profile.ts` = `calculateAgentTier(summarizeAttesters(entries), summarizeAgainst(entries))`
  (`src/lib/agent-tier.ts`; the second side is a required argument, so no surface can read one side) — Verified
  ≥ 3 distinct people who count and ≥ 0.1 tTRUST put in, Trusted ≥ 2 and ≥ 0.05, otherwise Unverified. Backing on
  the atom vault never changes it. Every agent surface (card, modal, profile, REST, MCP) uses only this;
  `calculateTier` (vault ladder) stays for skills, claims, IntuForge, My Agents.
- **Disputed (Etap 11, thesis §6 P3)**: at least 2 people against who count, at least 0.05 tTRUST behind them,
  and at least one in three of everyone who counts (`isDisputed`, `DISPUTED_RULE`). A Disputed item is never
  Established or Verified: `tier` is `unverified` with `disputed: true` (REST: `disputed` next to `trustTier`,
  `tier.disputed` / `tier.attestersAgainst` / `tier.attestersAgainstPending` / `tier.disputedFrom` on the trust
  breakdown), and screens read "Disputed" (`AGENT_TIER_DISPUTED_DISPLAY`). It is NOT a fourth tier enum value.
  One wallet can never make an item Disputed.
- **A statement has two sides (Etap 11, thesis §4)**: Trust = a deposit on the triple ("it worked for me"),
  Against = a deposit on its counter-triple ("it didn't work for me"). The reader reads both the same way
  (`attesterStakes` / `againstStakes` on every entry; an entry can have people only against, `withPeopleFor`
  keeps "the contexts somebody trusts it for"). **One wallet, one side**: a wallet with live shares on both sides
  of one triple, on any curves, is on neither list (`bothSides`); the contract only stops this on one curve.
  A position row the indexer left after a full exit (deposits and redemptions add up and end in a redemption)
  holds nothing, whatever its `shares` says.
- **Who counts (Etap 10a, thesis §6 P3 + P7)**: a person = a wallet with live shares on an attestation triple on
  ANY curve (old positions: curve 1; new Trust: curve 2, `TRUST_CURVE_ID` in `src/lib/curves.ts`). Their amount =
  tTRUST put in minus taken out, summed across curves (`putInWei`), never shares, never current value. They count
  for a trust context once past the dust floor (a 0.01 tTRUST deposit; `DUST_FLOOR_WEI` in `agent-tier.ts`) and
  after 7 days (`src/lib/trust-age.ts`; start = first deposit after the last full exit, replayed from the
  indexer's `deposits` / `redemptions`, never the position row's `created_at`). Younger people are shown with
  "counts from <date>" and stay out of the tier, the gate and `agentsEstablished`. Display counts and stats
  `attesters` are everyone live. Past the dust floor the amount decides nothing. `MIN_STAKE = 0.1` is backing only.
- **Words on screen = Intuition's** (Etap 8a): people *trust* an agent for a *trust context* (an `area`).
  UI tier labels Unverified · Established · Verified = API `unverified` · `trusted` · `verified`.
  All UI copy lives in `src/lib/people-copy.ts`; API field names / enum values never change with it.
  Etap 10a vocabulary (`WORDS` there): `Trust` · `Against` (Etap 11) · `Redeem` · "Your early Trust" ·
  "Rewards of being early" (the person's own dialog only). `WORDS_NOT_ON_AGENT_SCREENS` (stake, sell, buy,
  bonding curve, market, …) are in no string of the copy, the trust dialog or "Your early Trust" (a test reads them).
- **Being early (Etap 10a, thesis P7)**: new Trust is on curve 2. Before signing, the dialog shows two amounts
  read from the contract — `src/lib/early-trust.ts`, an `eth_simulateV1` of the deposit, nothing sent. A failed
  read shows no number and disables the button. A position's value is always `previewRedeem`, never shares × price.

## Backing score vocabulary (legacy, API only)

Three orthogonal dimensions combine into one envelope returned by all API endpoints. Since Etap 12 the envelope
says what it is: `score.kind: "backing"` (capital on the object's own vault). It is not the headline (people are,
above).

| Term | Type | Meaning |
|---|---|---|
| `trustScore` | `number` (0–100) | Economic confidence from on-chain support/oppose stake ratio. Always present. |
| `qualityScore` | `number \| null` | 4-pillar composite (signal ratio 40%, staker diversity 25%, stability 25%, price retention 10%). **Null on list endpoints** — signal history not fetched in bulk. |
| `objectScore` | `number \| null` | Published AGENTSCORE = `trustScore × 0.60 + qualityScore × 0.40`. Null when `qualityScore` is null. |

The `score: ScoreEnvelope` field is defined in `src/lib/scoring/types.ts`.
`score.objectScore ?? score.trustScore` is the backing value: the `?sort=backing` order, the "Backing" line under
Details. Never the default ranking, never a headline.

`agentScore: number` (deprecated alias) equals `objectScore ?? trustScore` and is kept for one release.

Cache: `src/lib/scoring/quality-cache.ts` — LRU 500/5min, keyed `${termId}:${lastSignalAt}`.
Detail calls warm it; list calls read it. Automatic invalidation on new stake.

## Key files (read these before editing)

- `src/lib/hybrid-trust.ts` — main scoring formula (60/40 split, no soft gate)
- `src/lib/composite-trust.ts` — 4-pillar composite score
- `src/lib/evaluator-score.ts` — accuracy-weighted evaluator weights (0.5x–1.5x)
- `src/lib/attestation-gate.ts` — the attestation gate (evaluator weight > 1.0x needs inbound attestations)
- `src/lib/pnl-engine.ts` — position PNL (unrealized/realized); a position's value is the contract's
  `previewRedeem` on its own curve, never shares × share price; a value not read = no PNL
- `src/lib/api-data.ts` — central data fetching layer (REST + MCP share this)
- `src/lib/intuition.ts` — all on-chain writes (createAtom, deposit, FeeProxy pattern)
- `src/lib/on-chain-pricing.ts` — cached MultiVault reads (15s TTL)
- `src/lib/early-trust.ts` — the trust dialog's two amounts (simulated deposit, then the contract's answers)
- `src/lib/trust-age.ts` / `src/lib/vault-history.ts` — since when a position counts (replay of deposits / redemptions)
- `src/lib/agent-card.ts` — A2A-compatible agent card schema
- `src/lib/item-address.ts` — an address becomes one atom (ARP's recipe, copied word for word; pure). With it:
  `item-data.ts` (server lookup: the atom, who trusts it), `item-existence.ts` (GitHub / npm / PyPI only),
  `item-pin.ts` (pins a new item's record), `seed-items.ts` (the 44 addresses), `items-list.ts` + `item-tiles.ts`
  (what the list and `/stats` make of them)

## Conventions

- All `writeContract` calls MUST include explicit `gas: <number>n` —
  Intuition Testnet `eth_estimateGas` is unreliable. See `src/lib/intuition.ts`
  for the standard gas budgets per operation.
- **The phone's bottom nav** (`components/layout/MobileNav.tsx`, Etap 12b): a tab prints its `shortLabel`
  (Check · Map · Trust · More, one line each; For developers is first in the phone's More, `phoneMoreFor`); the full
  name is its `aria-label`, and the side menu keeps the full names. The nav's height is `--bottom-nav-height` (`globals.css`: its row, its border and the safe-area
  inset), and the footer keeps that much free under its last line, so the nav never hides the end of a page.
  No button floats over a page (the old "back to top" button is gone): the harness's `phoneEndOfPage` fails on a
  fixed element that is not one of the two bars, and on a button, link or tab standing under one.
- All `useEffect` hooks doing async work MUST use a `cancelled` flag pattern
  to prevent React #310 errors on unmount. See `ForgeStakeButtons.tsx`.
- Server components fetch data directly via `getAgent*` functions in `api-data.ts`.
  Client components use the same functions through API routes.
- BigInt values are converted via `weiToFloat()` (or `Number(x) / 1e18`) before
  serializing to JSON — `JSON.stringify(bigint)` throws.
- Atom labels for JSON data are stored in `atom.data` field, NOT `atom.label`
  (Hasura limitation — see `src/lib/forge/data.ts` parsing logic).
- ALL write operations (createAtom, createTriple, deposit) route through FeeProxy,
  NOT directly to MultiVault. (One exception, Etap 14k: an undeposited atom created on mainnet from
  `/admin/predicates`, where no FeeProxy exists.) The FeeProxy address is `FEE_PROXY_ADDRESS` in `src/lib/intuition.ts`;
  its fee (fixed + percentage) is read from the contract, never from config, and a failed read is an
  error (no fallback fee). The value a write carries is the FeeProxy's own answer, read when it is used
  (Etap 14i, below): never a sum made in the app. Changing the fee: `docs/FEE_CHANGE_RUNBOOK.md` (the owner signs it).
  Redeem (sell) goes direct to MultiVault — no fee.

## Backing score (legacy, API only)

```
AGENTSCORE = trustScore × 0.60 + compositeScore × 0.40
```

- No soft gate — the Trust Score already encodes oppose > support when score < 50.
  Adding a separate gate was triple-penalizing the same signal (removed Apr 2026).
- Composite = 40% signal ratio + 25% staker diversity + 25% stability + 10% price retention
- Evaluator weight (0.5x newcomer → 1.5x sage) enters only the whale-dampened ratio, which for agents reaches
  `calculateHybridScore`'s ignored argument: it changes no agent's backing score (corrected in `docs/TRUST_SCORING.md`, Etap 12)
- Attestation gate: evaluator weight > 1.0x requires ≥1 inbound attestation (testnet)
- The backing document is `docs/TRUST_SCORING.md` (corrected to the code in Etap 12); `docs/TRUST_SCORE_MODEL.md` is in `docs/archive/`.

## Items: a tool or agent named by its address (Etap 10b)

- **One tool = one atom, shared with ARP.** The atom is a pure function of the address
  (`itemOfAddress` in `src/lib/item-address.ts`): the `Thing` document, its CID, `atomIdOfUri`. The recipe is
  copied from `github.com/intuition-box/ARP` and pinned by tests against real atoms ARP created. NEVER derive a
  tool's atom any other way and never mint a second shape: one changed character is a second atom, forever.
  An existing atom of the same address in another letter case is used as it is (lookup folds case, `item-data.ts`).
- **Never fetch an address a person typed (SSRF).** Whether the thing exists is asked only of
  `EXISTENCE_HOSTS` (`item-existence.ts`: api.github.com, github.com, registry.npmjs.org, pypi.org), with a path
  built from name parts that already passed the parser. Three answers: exists · missing (a typo never becomes
  an atom) · unchecked. A website, an MCP URL, a Docker image is never requested. Seeds are known: no host is asked.
- **A name ending in `.eth` is a person, never a tool (Etap 16)**: `parseItemAddress` answers `person` before anything
  else (`ensNameOf`), so no atom is ever derived from it: no Trust or Against, no trust link, no badge, and the pin
  route refuses it. `/check?q=name.eth` and `/profile/name.eth` lead to `/profile/<wallet>`; the wallet is the
  indexer's account with exactly that label, letter case folded (`walletOfName`, `person-by-name.ts`): nobody, two
  wallets and a failed read are three plain answers, never a guess. The gate keeps its decision and every field; its
  reason says it is a person, and `kind` is null.
- **`/check` takes an address** (`/check?q=github.com/owner/repo`): atom exists → the card at `/check/<atomId>`;
  no atom → the "Nobody has said anything about this yet." card, drawn on `/check` itself (no permalink before the atom).
  Every item page carries `ITEM_NOT_AFFILIATED`; the list's sections carry `ITEMS_NOT_AFFILIATED`. Name and address
  only: no logo, no brand asset, no image fetched for an item (a test reads the components).
- **The first person creates the item** (`attest-service.ts` `newItem`, `intuition.ts` `createItemAtom`,
  `ITEM_ATOM_GAS`): pin the record (`POST /api/items/pin`, an app route, not `/api/v1`; the browser compares the
  answered URI with the one it derived and signs nothing unless equal) → `createAtoms` → `createTriples` on curve 2,
  all through FeeProxy. The dialog names the extra signature and its cost, and its button stays disabled until
  "I've used this myself." (`USED_IT_MYSELF`) is ticked by the person. No pin backend configured → 503
  `pin_not_configured`, the dialog stops before any wallet window; an existing atom needs no pin.
  Simulation, nothing sent: `scripts/simulate-first-statement.ts`.
- **The list** (`/agents`, `agents-client.tsx`): "People have spoken" (agents and items with anybody live) ·
  "Tools people use" (seeds nobody has spoken about) · "Registry agents: nobody has spoken yet" (collapsed).
  The items part is `getAgentsListData()` (`agents-page-data.ts`), used ONLY by the `/agents` page,
  `/api/v1/agents/page` and `/domains` (Etap 14, `getTrustContexts`; a failed items part is its own line there). The resolver, the gate, the landing and the stats tiers keep `getAgentsPageData()`:
  a failed items read must never make their answers incomplete.
- **Stats** (additions only): `items` = listed agents + item tiles that are not already agents; `itemsWithPeople` =
  those with a person counted or pending past the dust floor; `itemsEstablished` / `itemsVerified` (Etap 13) =
  of `items`, by the agents' tier rule; `itemsDisputed` (Etap 11) = of `items`, Disputed by that rule (in neither of
  the two); `peopleAgainst` = distinct people with a live position against anything in `items`, counted or not;
  `parts.items`. `agentsEstablished` / `agentsVerified` still count listed
  agents only, and the North Star is still their sum.
- **The badge** takes an address too (`/badge/github.com%2Fowner%2Frepo.svg`). Nobody behind it, atom or not, agent
  or item, is the invitation "Used it? Say so", never "0 people".
- The trust dialog never grows taller than the screen (it scrolls inside itself), and its cost line prints
  6 decimals rounded up (`costAmount` in `AttestCost.tsx`), the exact amounts in the line's `title`.

## Against: "it didn't work for me" (Etap 11)

- **Against = a deposit on the statement's counter-triple, on curve 2, through FeeProxy** (`src/lib/against-service.ts`).
  It adds no `writeContract` call: it plans and sequences the rails of `intuition.ts` (explicit gas on each;
  the redeem in the middle goes straight to MultiVault, no gas override).
- **Which signatures there are is the contract's answer**, read before any wallet window (`resolveAgainstPlan`,
  measured with `scripts/simulate-first-against.ts`, an `eth_simulateV1`, nothing sent). The plan is a `shape` and
  `opening` (Etap 14g): `direct` (the statement exists and the contract takes the deposit) 1 signature;
  `create_statement` (nobody made the statement) 2: create it with nothing on it, then Against, plus 1 for a new
  tool's atom; `opening: true` when the contract refuses the counter-triple with
  `MultiVault_CannotDirectlyInitializeCounterTriple`: put the contract's own minimum deposit on the statement,
  redeem all of it, then Against (`open_side` 3 signatures, `create_statement` 3 or 4). Testnet's MultiVault has
  not asked for an opening since 2026-12-15 21:17 UTC; the path stays for a contract that does. The dialog names
  every signature with what it carries and the amount in the end (`AGAINST_SIGNATURE`, `againstNetLine`,
  `againstTotalLine`); the steps signed are the steps shown (`PLAN_CHANGED`, on the shape or the opening).
- **One wallet, one side, before signing**: `src/lib/statement-sides.ts` reads the wallet's shares on the
  statement and on its counter-triple over every curve (`TRUST_CURVES`). A wallet on the other side is told to
  redeem first (`other-side` block) and is offered nothing to sign: on the Trust path too. A failed read
  (`side-unread`) signs nothing.
- **Both answers are on every card and weigh the same (2026-12-30)**: `AttestButton both` draws `attest-cta` and
  `against-cta` from one list, with the map's words (`MAP_SAY`: "Trust: it worked", "Against: it didn’t") and one style,
  `SAY_BUTTON` (`components/trust/say-button.ts`): the card, the phone's bar, the gate page, the map and its panel. We
  never push a side: never a filled button beside an outline, no icon, no colour before a side is chosen (the harness's
  `sidesWeighTheSame` compares what the browser paints). Who said what is the People block (Etap 12f, below).

## One way to show people (Etap 12f)

- **The People block** (`components/trust/PeopleBlock.tsx`) is the one way people are drawn: `/check`, the agent page, the
  `/agents` modal, the item card and the map's panel (`AgentPeople` wraps it for agents). Since Etap 18 it answers first:
  one main line (22 px), one small line, then each wallet once with its side and for what (`lib/people-standing.ts`, pure:
  words over the counts and the tier's own answer, no rule decided there; `whoSpoke` puts the connected wallet first,
  marked "You"). "0 of 3" is on no screen when somebody has spoken (`tierProgress`).
- **The full record** (`PeopleRecord`, same file; groups from `lib/people-block.ts`) is one tap deeper: per trust context
  `name · Trust|Against · 1st · since …` (+ `· counts from …`), up to `PEOPLE_SHOWN` (5) names, then "Show all N", the
  muted amount line with the `amount` explainer, the "First 100" marks, both sides, the tier chip, the seats and the two
  honest warnings. Trust green, Against red (`SIDE_COLOR`). No third people list anywhere: the older tab is Backers only
  (`components/profile/BackersList.tsx`).
- **Trust and Against at the bottom**: on a phone `AttestStickyBar` on every card ("Used react? Did it work?" + both buttons,
  opaque, standing on `--bottom-nav-height`; it publishes `--say-bar-height`, which the footer keeps free); on desktop the
  same pair is under the people (`SayPair`). One `attest-cta` in the DOM (`useMediaQuery`).
- **Seals** print the whole name (two lines at most) and each context on its own line, never "…"; an empty seal
  is "Open seat" with the `seat` explainer. **Trust over time** with fewer than 3 events is "Every trust event so
  far", with no curve sentence.
- **Screen words**: "Shares", "Wallets", "Backers", "position", "deposits and redemptions" on backing lines;
  never "Stakes", "Stakers", "staker", "signal" outside the developer docs and the Archive (a test reads
  `agents-client.tsx`, `archive/topics/topics-client.tsx`, `trust-timeline.ts`). The bottom nav and the sidebar are opaque.

## Readability (Etap 18): the first phone screen answers one question

- **Rules for every screen**: one main line of 22 px or more; four type sizes on a page, 30 · 22 · 16 · 14, nothing a person
  needs under 14; text at least 4.5 : 1; space 8, 16, 24, 40; left edges line up; one idea per box, no box in a box. Secondary
  things are rows with an arrow. A sentence that explains the system stands in its row or behind its "?". Nothing is
  deleted: it goes one tap deeper. `.four-sizes` (`globals.css`) on a page's `<main>` or card maps every text class inside
  to the four, so a shared block needs no second set of classes. `tests/e2e/readable.ts` measures all of it and prints
  the five numbers (height, words, links and controls, type sizes, how far down the first person stands).
- **The card** (`/check`, an agent's page, the modal) answers "Can I use this?": a warning if there is one (`RegistryWarns`:
  who warns, `warnsHeading`, then its own words, then "1 more warning"; never our verdict) → people → rows. `/check`: what its
  registry says (with what we read, and the caveat) · what it runs on · reports from agents · every event so far · built it? ·
  something is wrong here. An agent: about it · every event · problems · backing · details · built it? · wrong; the modal
  also has "The older tabs". `components/trust/CardRow.tsx`: a row is a closed `<details>`; a link that names its id opens it
  (`#builder`). `bare` on a shared block = no frame and no heading of its own, the row has them.
- **A row says its answer, not only its name (2026-12-30)**: the registry's (`registryAnswer` in `registry-facts.ts`, over
  every page read: "No warnings from npm, GitHub, OSV", "2 warnings", "Couldn’t read OSV"; a source not read is always named and
  never among the clean ones; the caveat stands in the opened row), `reportsRow` ("Reports from agents: none yet") and
  `runsOnRow` ("Runs on 1 tool"). That number is `runsOn` on `POST /api/items/facts` (an app route; `lib/map-runs-on.ts`): a
  package's own registry page, the read its map makes; for a repo only what its map left while that is fresh, never a read
  of a repo for a card. In the map's panel a map opened in this visit goes first. Not known: the row keeps its name.
- **Once something is looked up** the page's title and the big field are one line: the address and "Change" (`CheckChange`).
  The heading is the thing's own name (`shortName`), its kind under it.
- **The signing dialog** is titled with the short name, so the whole address stands under it (`trust-dialog-address`): a short
  name can fit two things.
- **The map** (`/map`) answers "What does it stand on, and does it work?": the finding is the h1 (`mapRuns`, 22 px on a phone), who has
  said it works is the line under it, then the field, the picture, the question, one line of legend (only what is in this
  picture, `Legend`), then rows: examples · what was read (`map-read`, the read line, what was not read and the legend's
  words) · all tools · the share message · README · paste. **Under 640 px 9 tools are drawn** (`DRAWN_NARROW`, `SHARED_NARROW`
  in `map-tools.ts`, the same order; a tool a link names is always drawn, `drawnWith`): the number in the heading, the list
  and every count stay all of them. The panel has the card's order: name, a warning, people, the question, rows.
- **The question and both answers are on the first phone screen**: `placeAround`'s `low` (`map-layout.ts`, /map on a phone only) keeps the
  picture as low as it goes. The middle may stand higher or lower (`MIDDLES`) and a family lies in a wider row. The home page keeps
  its own placing (its middle has to stand over the bottom nav).
- **No name crosses a line or another name**: `roundLines` (`map-lines.ts`) bends a line of "Yours" round nodes and names, and
  the scene clears what is left under a name (`rub`, `map-scene.ts`). A family's short line that would run across another tool or a name is not
  drawn (`keepsClear`; the panel still says "Goes with"). Names on the map are 14 px. `mapLook().names` is
  what the harness's `linesKeepClear` measures.
- **The list** (`/agents`) answers "What do people trust?", at every width: the title, one line, "People have spoken", then the
  search and one Filters button (`BrowseControls`: everything else is in its sheet, from the bottom on a phone, at the right on a
  wider screen), "Add what you use" as a row, "Tools people use" (`TOOLS_FIRST`, then "Show all N"), the registry's agents
  (closed) and the registry's totals last (`agents-status`). With a search or a filter on (`filterOn`) the search and its
  results come first and are brought under the header; every tool is drawn. The order is CSS (`order-*`). An agent, a tool and a skill are one kind of row (`components/agents/ListRow.tsx`): the name, what it
  is, "1 person says it works" (`rowSays`, the card's own words; Disputed is said in them) and for what. No backing
  number, shares, wallets, seals or tier chip on a row: they are on its card. A failed read is a row with no sentence.
- **AgentScore's own row (2026-12-30)**: when the only person who has spoken about AgentScore itself is its builder, the row
  reads "Its builder says it works" (`lib/own-builder.ts`, read by `ItemTiles` only, from the tile's `onlyPerson`). Words only:
  the count, the order and the tier are as for anyone.
- **After a signature** the card is read again until the person's own line is on it, and brings it into sight
  (`lib/said-here.ts`: nothing kept past the tab, nothing sent).

## Green and red are the two sides (Etap 12g)

- **Green and red mean only Trust and Against** on agent and item surfaces (`SIDE_COLOR`, drawn by the side words,
  each marked `data-side-word`). Backing (support / oppose on the agent's own vault) is neutral: two greys
  (`BACKING_SHADE`, `src/lib/backing-colors.ts`), neutral glass chips with the amber hairline (`BACKING_CHIP`) and
  plain labels: the modal's Community Sentiment, Backers, Activity and Timeline tabs, the redeem dialog, `BackersList`.
  Tier chips keep their colours (`data-tier-chip`; the owner kept Established green, 2026-12-13). The harness's
  `tests/e2e/side-colours.ts` reads what the browser paints and fails on any other green or red.
- **The top header is opaque** (`#08080E`, `Navbar.tsx`), like the bottom nav and the sidebar: no text shows through.
- **`/domains`**: a backing score is one plain muted number (`BACKING_NUMBER`), no green-to-red, no bar.
- **The search (⌘K)** shows people next to a name, never a backing score: `searchPeopleLine` ("1 person trusts it",
  "3 people trust it · 1 against", "Nobody has said anything yet"), from `src/lib/search-people.ts` (the People
  block's reader: `fetchAttestationsForSubjects`, then `summarizeAttesters` / `summarizeAgainst`). A failed read
  draws no line, never a zero.
- The evaluator tier colours on `/archive/docs` stay as they are (Archive; the owner's decision, `docs/BACKLOG.md`).

## The search lists what /agents lists (Etap 12h)

- **The search (⌘K) reads the list's own answer** (`fetchAgentsPage` → `agentsPageView` → `searchEntriesOf` in
  `src/lib/search-list.ts`): the junk filter, the fold and the "hidden" rule are the list's, so the Etap 4a fixtures
  (SchemaTest-001/2/3, XYZ) never appear. Skills and claims on a typed query go through `visibleSkills` /
  `visibleClaims` (the same filters). The search sends no agent query of its own to the indexer.
- **Empty query**: "People have spoken" (items and agents with at least one person, counted or pending, either side),
  in the people order (`compareByPeople`), at most `SEARCH_ROWS_MAX` (8); with fewer than `SEARCH_SPOKEN_MIN` (3),
  "Tools people use" (seeds nobody spoke about) below. No backing anywhere. A failed read is "Couldn't read the list
  right now.", never an empty list or a zero.
- **The registrant is never `creator_id`** (it is the FeeProxy for every atom we write): `registrantOf` = the
  position on the atom vault created with the atom, not the FeeProxy; unread → no "by" at all. Same rule on the
  `/agents` and `/skills?open=` CREATOR badge, IntuForge's registrant, and a report's "by" (`AgentReport.reporter`
  is null rather than the FeeProxy). The claim picker's "Created by" is gone.
- **Rows wrap, never "…"** at 390 px (no `truncate` in `SearchModal`); placeholder `SEARCH_PLACEHOLDER` fits on a phone.

## Everything has its place (Etap 14)

- **One question, one place**: `docs/SITE_MAP.md` (written by `npm run site-map` from `src/lib/site-map.ts`). Every
  route under `src/app` is in the map with its question, who asks it and what links to it; a page outside the
  archive and admin with no link fails `site-map.test.ts`. Each mapped page has one h1 and one line under it,
  marked `data-page-purpose` (`PagePurpose`).
- **`/profile` is "You"** (`components/you/YouPage.tsx`, reads in `src/lib/your-holdings.ts`): every live position
  of the connected wallet, on any vault and curve, in exactly one block, each with Redeem: What you said (an
  "is skilled in" statement of the trust contexts, Trust or Against), Backing you hold (an agent's or tool's own
  atom, the older "is trustworthy" triple and its counter), From the archive (older skills, claims, IntuForge,
  the rest of Intuition). Shares are the chain's (`getShares`, multicall), every amount is `previewRedeem`; a row
  the chain says is empty is gone, a failed read shows no number and its Redeem is off. Redeem is direct on
  MultiVault. The menu shows "You" under More only with a wallet connected (`moreNavFor`).
- **`/profile/[address]` is a person's public record** (`src/lib/public-record.ts`, `components/people/PublicRecord.tsx`):
  the wallet's deposits and redemptions on "is skilled in" statements, replayed per side (every curve together):
  the agent or tool, the context, Trust or Against, since, "counts from" while pending, "redeemed on". "This is
  a record, not a rank.": no amount, no gain, no score, no place, and no tier, gate or weight reads it (a test).
  Every name in a People block links here. "How it held up" and `Known:` are in `docs/BACKLOG.md`.
- **"Add what you use"** (`components/check/AddWhatYouUse.tsx`): one door on `/check` and on the list
  (a row under its search), the `/check` GET box with one sentence and three lines (agent, tool, skill). The skill form printed is ARP's
  `github.com/<owner>/<repo>?skill=<name>`, read on a real atom (`github.com/anthropics/skills?skill=pdf`). A card
  nobody has spoken about that is not a seed says "It appears in the list once someone says something about it."
- **Agents, tools and skills in one list**: the three sections stay; `?kind=agent|tool|skill` (All · Agents · Tools ·
  Skills, `src/lib/shown-kind.ts`) narrows them. Kind = the existing detection: registry agents and the
  `coding-agents` seeds are agents, the `skills` seeds and ARP's skill form are skills, anything else is a tool.
  Every row says its kind (`kind-label`); the status line's counts stay the full totals. `/skills` →
  `/agents?kind=skill`. On screen: agent, tool or skill; "item" stays an internal word.
- **The trust contexts, explained (Etap 14 Run B)**: `/domains` is every trust context of the registry (`ContextsOverview`): icon, name,
  one line on when to choose it (`CONTEXT_WHEN`, the same line in the trust dialog's picker and on the context's
  list), people, and how many agents, tools and skills. A context's list (`/domains?context=`) ranks agents, tools
  and skills together by people (`contextSummaries(view, items)`; the landing passes no items and stays agents only).
- **Declared topics**: the free-text objects of older "is skilled in" triples (and an ERC-8004 agent's `has category`)
  are what an agent says about itself, never counted (`src/lib/declared-topics.ts`; no rule imports it). Small,
  under Details on both agent surfaces (`DeclaredTopics`), and on `/archive/topics` (the old `/domains` client). The API's
  `domains` (`/api/v1/domains`, MCP `list_domains`, stats `domains` / `topDomain`) count these, names and values unchanged.
- **`/how` (Etap 14 Run B)**: the questions people ask, six groups (`HOW_GROUPS`, `HOW_QUESTIONS` in `people-copy.ts`).
  Each answer is a template that takes its numbers as parameters: `src/lib/how-questions.ts` passes the rule constants
  (the ladder, `DISPUTED_RULE`, the dust floor, `COUNTS_AFTER_DAYS`, `DEFAULT_TRUST_AMOUNT`,
  `GATE_PEOPLE_MAX`, …), the FeeProxy's fee read live (`readHowFee`) and the contract's minimum deposit and creation
  costs read live (`readHowMinimums`, Etap 14g); a failed read is said, never a number. No number is
  typed in the copy (a test renders every answer with words in place of the numbers). Every "?" explainer links to its
  answer (`EXPLAINER_HOW`); More, the footer and the landing's How it works link to `/how` (`HOW_IT_WORKS_HREF`).
- **Every empty page says what to do next (Etap 14 Run B)**: one sentence and one way forward (`EmptyNextCopy` in
  `people-copy.ts`, drawn by `components/shared/EmptyNext.tsx`): a link, or one button that clears the page's own
  filter. A search that finds nothing leads to `/check?q=<it>`. Never "No data"; a failed read is never drawn as empty.

## Three labels, one way to browse (Etap 14c)

- **Every card carries three labels**: What it is (`kind`: agent · tool · skill, from the address, `shown-kind.ts`),
  What it does (a **declared** category), Trusted for (people's statements, the only one that counts).
- **The category is declared, never counted** (`src/lib/item-category.ts`, pure): read from GitHub topics + primary
  language, npm keywords, PyPI `Topic ::` classifiers + keywords, or ERC-8004 OASF tags (the trust models and the
  x402 flag left out, `ERC8004_NOT_WHAT_IT_DOES`). Twelve fixed categories (ids in `category-ids.ts`); the rule
  (whole-token runs, most matching declared words, a tie to the first in the table) is written at the top of the file
  and tested. No model, no keyword from a name. A failed read is `unread` ("Couldn't read its category"), never
  "Other" (a seed keeps our label, which is not a read); nothing that maps is `none` ("No category declared"). `category-never-counts.test.ts`
  walks the imports of the tier, the gate's decision, the people order, the item tiles, the North Star and the stats
  route: none reaches a category module, and none reads `ourCategory`.
- **Words that name where a tool runs** (`WHERE_IT_RUNS`: claude-code, claude-code-plugin, gemini-cli-extension, vscode,
  cli, plugin, extension, vibe-coding; the owner's list, Etap 14d) are dropped as whole declared words before the rule.
- **Our label, for a seed only (Etap 14d, the owner's decision)**: every seed in `seed-items.ts` (44: prisma/mcp left,
  archived) has `ourCategory` (one of the twelve, chosen from `described`, its own description line, quoted). On a seed
  our label wins over what its makers declare: source `list` ("from AgentScore’s list"); the "?" says it is our label,
  and names what the makers declare when that maps (`theirs`, on the labels wire as `ours:list:theirs:source`, never on
  the API). `categoryOfAddress` looks it up by address (`ourCategoryOf`): no caller can hand one in. Outside the seed
  file, what a thing declares is the only source.
- **Reads** (`item-category-read.ts`): only `api.github.com`, `registry.npmjs.org`, `pypi.org` (checked per request, a
  redirect included; GitHub redirects followed once on api.github.com only), cached per source by `completeReadCache`
  (`itemDeclared`: 6 h, 24 h ceiling, snapshot), `GITHUB_TOKEN` when set, GitHub paused at its rate limit.
- **The list never waits on them**: `GET /api/items/labels` (app route, `item-labels-data.ts`; `?words=1` adds what each
  item says) and `useLabels()`. The list's own answer is unchanged.
- **Browse** (`src/lib/browse.ts`, `components/agents/BrowseControls.tsx`): three rows, in the one Filters sheet with every other choice of the list (Etap 18: at every width),
  `?kind=&category=&context=&list=` in the address, AND, each chip counted under the other choices. Sorts added:
  `statement` (newest statement), `name`; people stays the default. Ready-made lists, each with its rule:
  `spoken`, Most trusted for <context>, `new` (`NEW_HERE_DAYS` 14), `disputed` (only when something is), `first`
  (grouped by category). The header's counts stay the full totals.
- **/check card**: "What we read about it" (`check-read.ts`, `CheckRead.tsx`): kind, category with its source and
  "?", whether the atom exists, and "Something is wrong here" (the existing report form, `ReportBugLink`).
- **/domains**: contexts with people first, most people first, the rest muted ("Nobody has spoken here yet. Be the
  first."; `contextsInOrder`); a context's list has a small "What they say they do" line (`ContextCategories`).
- **API (additions only)**: `kind`, `category: { id, name, source, words } | null`, `categoryStatus`
  (`declared` · `none` · `unread`) after every older key on the gate's answer (REST and MCP, `withGateLabels`, read after
  the decision) and on the agent objects (`/api/v1/agents`, `/api/v1/agents/:id`, `search_agents`, `get_agent_trust`;
  `gate-labels.ts`). The sentence for llms.txt, SKILL.md, /docs and MCP is `GATE_LABELS_MEANING` (`gate-docs.ts`).

## Twelve trust contexts (Etap 14e)

- **The registry is the one list** (`src/lib/canonical-domains.ts`): the first eight, then four added in Etap 14e
  (proposal A of `docs/TRUST_CONTEXTS_V2.md`): Design / Creative, Payments / Commerce, Infrastructure / Data,
  Automation / Browser. Each of the four is an atom that already existed on testnet and mainnet under the same id
  (the plain words `design`, `payment`, `infrastructure`, `automation`): nothing was minted. New entries go at the
  END (the order of the older ones never changes), and an id is written only after it was read on both networks.
- **How many there are is the registry's length**: no screen, no document for agents and no test of a screen types
  the number (`contexts-no-typed-number.test.ts` reads the copy, llms.txt, /docs, SKILL.md and this file's thesis).
- **Shown name and on-chain label**: `label` is what is shown and answered, `onChainLabel` is the atom's own label.
  Since Etap 14l (below) they are equal for every context: the "?" with two names (`ContextOnChain`) is gone.
- **The gate's `area` takes the name in any letter case, and a former name** (`formerNames`: the plain words the four
  were until Etap 14l; `contextByName` in `trust-contexts.ts`, used by `parseGatePolicy`); every answer uses the name. `areaLabels: [{ area, onChainLabel, termId }]` is an
  addition after every older key (`withGateLabels` → `gateAreaLabels`, read from the answer after the decision):
  every context the answer names. `areas[]` items keep their three keys. MCP `area` is a string for the same reason
  (an unknown name is still an error that lists the areas). `/domains?context=` takes the slug of a former name too (`contextBySlug`).
- **Nothing that counts changed**: the tier counts distinct people across every context, so a new context never
  moves a tier, the North Star or a stat. `contexts-contract-14e.test.ts` walks every leaf of the answers recorded on
  the code before the change (gate decisions under eight policies, tiers, people fields, the people order) and
  proves a new context counts people exactly as an old one.
- **The dialog's picker** (`AttestButton.tsx`): every context, names only, two columns; the chosen one's
  `CONTEXT_WHEN` line under the grid. Order = `pickerOrder(spokenContexts(entries))`: the contexts people already
  chose for this agent or tool first (most people first), then the registry's order; decided once per opening (the
  dialog's own read, or the registry's order after `PICKER_ORDER_WAIT_MS`), so a name never moves under a finger.
  **No context is ever chosen for the person** (not from a declared category either: the owner's decision).
- **The dialog is three parts**: header, a middle that scrolls, and a foot ("I've used this myself." and the button)
  that never scrolls. It is portalled to `<body>` (opened from the phone's bar it was inside the bar's stacking
  context and the bottom nav covered its end). The cost's rows are folded under the cost line ("What's in the
  total"). The harness's `dialogFirstScreen` fails when, with a context chosen, the amount, the cost line, the two
  amounts read from the contract, the box or the button are not on the first screen (390 x 844 on the phone).
- **`skill-domain-map.ts`**: the "Design / Creative" bucket is the `design` atom, `canonical` (it was
  `pending_canonical` with no atom). `/api/v1/domains` therefore answers `bucketStatus: "canonical"` for those topics.
- First statement in a new context, simulated (eth_call, nothing sent): `scripts/simulate-context-statement.ts`.

## GraphQL quirks (Intuition Hasura)

- Use `creator { id }` not `account { address }`
- Order by `created_at: desc` not `vault: desc` (latter doesn't exist)
- `as_subject_triples` JOIN can time out on large datasets — use prefix label filter
- Positions are NOT nested in atoms — fetch separately
- `atom.label` shows "json object" for JSON atoms — read `atom.data` instead
- `_ilike` for case-insensitive match (creator.id is checksummed)
- **`deposits` / `redemptions`: `receiver_id` is the wallet whose shares change, on both tables.** A FeeProxy
  deposit has `sender_id` = FeeProxy; an operator's redemption has `sender_id` = the operator. Both tables cap
  a request at 250 rows.
- **`positions.shares` can be stale on curve 2**: after a full redeem the indexer sometimes keeps the row's
  shares (2 of 80 recent curve-2 redemptions, 2026-12-06; the contract reads 0). The attestation reader replays
  deposits and redemptions and does not count a wallet whose two reads disagree.
- **Deep position JOINs always time out.** `positions(where:{vault:{term:{atom:{...}}}})` is a
  4-level JOIN that Hasura cannot execute within its timeout. Pattern: fetch atom `term_id`s first
  (label-prefix filter on atoms), then filter positions by `vault:{term_id:{_in:[...termIds]}}`.
  This collapses the join to one level and returns in <1s.
- **Hasura stores Ethereum addresses checksummed (EIP-55).** All `_eq`, `_neq`, `_in` filters
  MUST use the checksummed form (e.g. `0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41`). A lowercase
  constant like `FEE_PROXY_LC` will silently never match. Keep a separate `FEE_PROXY_CS`
  (checksummed) constant for GraphQL filters; use the lowercase one only for JS `.toLowerCase()`
  comparisons on data returned from the API.
- **FeeProxy is `creator_id` of atoms, not the first position holder.** When FeeProxy calls
  `createAtoms(receiver, ...)`, shares go directly to `receiver` (the user wallet) in the same
  transaction. So `positions[0]` ordered `asc` by `created_at` is the registrant (user), not
  FeeProxy. Do NOT use `creator_id` to identify who registered an agent/skill — use the first
  position holder instead.

## Testing

- Unit tests: `npm test` (vitest)
- Type check only (no full build): `npm run type-check` — use this when dev server is running
- NEVER run `npm run build` while dev server is running — destroys .next cache
- Screenshot harness: `npm run shots` (Playwright, `tests/e2e/`; not part of `npm test` or CI). What a clean run
  needs (Etap 13, each found by measuring):
  - **The indexer allows 75 requests a minute per IP**, and in the harness the dev server and both browsers are one
    IP. Every indexer request of the run takes a ticket from one queue (`tests/e2e/indexer-pacer.cjs`), at most 54
    a minute (Etap 12b); identical reads share one answer for the run, the pages' and the server's
    (`indexer-pace-server.cjs`; real answers only, never a failure; the app's own caches and TTLs are untouched).
    The run ends with what it asked of the indexer, minute by minute. While a run is going, send nothing else to
    the indexer from the same machine. A new check goes on an existing shot when one can carry it: a new live-read
    shot is the last resort.
  - **`next dev` skips its data cache for a request that carries `Cache-Control: no-cache`**, and Playwright makes
    Chromium send it as soon as a page has a route. The harness server takes the header off
    (`tests/e2e/indexer-pace-server.cjs`, a `--require` preload). A server you start yourself: `npm run shots:server`.
  - **`next dev` drops compiled routes after 60 s** (`SHOTS_KEEP_ROUTES=1` in `next.config.js` keeps them) and
    **evaluates a module again per compiled route**: module-level state is per instance there. Reads in flight are
    therefore one list per process (`processInflight` in `server-cache.ts`, on `globalThis`).
  - A shot acts only after `<html data-hydrated>` (`HydrationMarker`); every wait has a cap and a cap that runs out
    leaves a PNG and names the requests still open. No retries.
  - **Stand-in shots are named `standin-*`** and carry a visible "Stand-in" line. Etap 10a's are added in the
    browser (`early-trust-standin.ts`). Etap 11's (`against-standin.cjs`) are two items that do not exist on chain
    (`github.com/agentscore-harness/stand-in-*`), added to the harness server's indexer reads when
    `SHOTS_STAND_IN=1` (the config and `shots:server` set it): only reads that name one of them, so they are on
    no list and in no count. No real tool is ever given people it does not have. A unit test
    (`against-standin.test.ts`) runs the rows through the app's reader, tier rule and gate.

## Don'ts

- DO NOT use `npm run build` while dev server is running — use `npm run type-check` instead
- DO NOT add gas to `redeemFromVault` — direct MultiVault call, no FeeProxy
- DO NOT modify `src/lib/predicates.ts` without checking `ontology.intuition.box`
  first — canonical atoms exist on mainnet via PR #7 to Intuition Ontology
- DO NOT change scoring weights without updating tests AND CLAUDE.md scoring section
- DO NOT use regex with `/gs` flags for multi-line JSX replacements — causes
  catastrophic deletion (known footgun)
- DO NOT use `BigInt("decimal.float")` — always wrap in try/catch or pre-round

## Dev server

```bash
npm run dev          # normal start
npm run dev:clean    # clear .next cache + start (use when build errors appear)
npm run dev:fresh    # kill ports 3000-3002 + clear .next + start (nuclear option)
```

## Environment variables

- `NEXT_PUBLIC_NETWORK` — `testnet` or `mainnet`
- `NEXT_PUBLIC_INTUITION_GRAPHQL_URL` — Hasura endpoint
- `NEXT_PUBLIC_WC_PROJECT_ID` — WalletConnect project ID (set: WalletConnect is offered in the wallet dialog and loaded only when picked)
- Server only, optional: `ITEM_PIN_SPONSOR_URL` / `INTUITION_PIN_API_KEY` / `PINATA_JWT` — where a new item's
  record is pinned (`src/lib/item-pin.ts`, tried in that order; none → new items cannot be created, existing
  atoms still work). Pinata (Etap 12d) is sent the plain file with
  `cid_version=v1` (`POST uploads.pinata.cloud/v3/files`); the CAR upload tried first in 12d needs a paid plan and
  pinned nothing, so Etap 12f removed it; `pinFileToIPFS` wraps the bytes and is not used. The
  answered CID must still be the derived one, and "Test pinning" names the method that pinned it; `GITHUB_TOKEN` — a higher rate limit for the GitHub existence check. See `.env.example`.

## MCP Server (12 tools at `/api/mcp`; `should_i_trust` alone at `/api/mcp-gate`)

Tools: `search_agents`, `get_agent_trust`, `get_domain_ranking`, `list_domains`,
`trust_query`, `get_evaluator`, `top_evaluators`, `compare_agents`,
`register_agent`, `platform_stats`, `get_agent_timeline`, `should_i_trust`

`should_i_trust` = the trust gate (`src/lib/trust-gate.ts`): allow / deny / unknown under the caller's
policy. No new scoring; fails closed (`unknown` = do not pay, do not proceed).

## The contract's minimums are read, never typed (Etap 14g)

- **`getContractMinimums(publicClient)`** (`src/lib/intuition.ts`): the MultiVault's minimum deposit
  (`generalConfig`) and what creating an atom and a triple costs (`getAtomCost`, `getTripleCost`), cached per chain
  as the fee is (`MINIMUMS_TTL_MS`); a failed read is `MinimumsReadError`, never a fallback number. Its admin changed
  all three on testnet on 2026-12-15 with no notice (0.001 → 0.01, 0.001 → 0.1 each); mainnet answers the same values.
- **No constant holds one**: `OPENING_DEPOSIT_WEI`, `DEFAULT_ATOM_DEPOSIT` and `DEFAULT_STAKE_AMOUNT` are gone;
  every write that needs "the smallest deposit" asks `smallestDeposit()`. No sentence on a screen types one either:
  the dialog, /how and the older forms print what was read, or no number.
- **The dialog** refuses an amount under the minimum before any wallet window (`trustBelowMinimum`,
  `trust-below-minimum`; the service refuses it too, `INVALID_STAKE`), and when creating what does not exist yet is
  more than half of what leaves the wallet it says so once: `creationPaidOnce` (in place of the older first-in-a-context note; "It is paid once: the next person
  does not pay it.", `creationIsMost` in `AttestCost.tsx`), on Trust and on Against.
- **What it costs today, simulated** (`npm run simulate:costs`, `scripts/sim/costs.sim.ts`, eth_simulateV1, nothing
  sent): run it again after a change of the contract's settings rather than trusting a table.
- **The dust floor (a 0.01 tTRUST deposit) now equals the contract's minimum deposit**: every new deposit passes
  it. The floor, the tier thresholds and the default amount were not changed (the owner's rule for this etap).
- **`/admin/setup`, "The contract's minimums"**: the three values with the time read (`admin-setup-contract.ts`, the
  only setup module that reaches the chain), and a warning naming each value that differs from the last values seen
  (in Upstash when connected, else this browser's `CONTRACT_SEEN_KEY`, Etap 14h; only "Mark these as seen" dismisses it). Not read: "couldn't check".
- **Who pays for creating a tool's atom and first statement**: `docs/CREATION_COST.md` (a design note; nothing built).
- **A second line for the owner's file**: `SAY_AFTER_LINE` (`gate-docs.ts`), beside `ASK_FIRST_LINE` on /docs, /gate,
  the README and SKILL.md.

## The "First 100" mark, and the seed atoms (Etap 14h)

- **The mark is a mark, never a weight** (`src/lib/first-100.ts`, pure; it imports only `trust-age` and
  `agent-tier`): the first `FIRST_HUNDRED` distinct wallets, in the order their first Trust or Against on a
  trust-context statement **came to count** (held `COUNTS_AFTER_MS` with no full exit, and past the dust floor;
  replayed from the indexer's `deposits` / `redemptions`, every curve of a vault together; ties by block, log
  index, address). Given once: it stays after a redeem, and more statements earn nothing. A wallet inside its
  first 7 days is "on the way" only while marks are left. The FeeProxy is never a person. Rows that do not add
  up give no mark. `first-100-never-counts.test.ts` walks the imports of the tier, the gate's decision, the
  attestation reader, the people order, the public record, the item tiles, the North Star and the stats route:
  none reaches a first-100 module.
- **Read** (`first-100-data.ts`, `completeReadCache`, 300 s; a cut-off or failed read is null, never an empty
  list), `GET /api/people/first-100` (app route) and `useFirstHundred()` (one request per page load).
  `npm run first-100` prints who holds a mark today.
- **After a statement (2026-12-30)**: `POST /api/v1/refresh` refills `first-100-rows` with the rest, the page reads the
  marks again a few times until they change (`rereadFirstHundred`, `use-first-100.ts`), and the edge keeps the route's
  answer 10 s, so a new person sees "On the way to First 100" without waiting for the 300 s.
- **Shown** by `components/people/FirstMark.tsx` ("First 100 · #7", a neutral chip, a link to `/how#first-mark`):
  beside the name in the People block, and under the wallet line on the public record and on You, where a wallet
  on its way reads "On the way to First 100 · counts from <date>" (`firstOnTheWay`). A failed read draws nothing.
- **API (additions only)**: `first100` on each entry of the gate's `people` and `peopleYouTrust.people`
  (`withGateLabels`, after the decision) and on `/api/v1/evaluators/:address`: the number, `false` when the wallet
  holds none, `null` when it could not be read.
- **"Create the missing seed atoms"** on `/admin/setup` (`components/admin/SeedAtomsCard.tsx`, rules in
  `src/lib/seed-atoms.ts`; option B of `docs/CREATION_COST.md`): which seeds have no atom is the contract's
  `isTermCreated`; each document is pinned by `POST /api/admin/setup/pin-seed` (a seed's address and nothing
  else) and its URI compared in the browser with the derived one; `createAtoms` with every deposit at zero is
  simulated from the connected wallet (`eth_simulateV1`: the ids returned must be the derived ones and the
  creator's shares after it zero on every curve); the total is the FeeProxy's `getTotalCreationCost` for no
  deposit (no fee: the creation cost times the count). Only then the one signature
  (`createUndepositedItemAtoms` in `intuition.ts`, explicit gas `ITEM_ATOM_GAS` per atom, no approval needed).
  After it the atoms and the creator's shares are read back and printed. It is the page's only transaction, and
  only the owner's wallet sends it; the harness stops at the wallet window with a stand-in for the pin service.
- **"Last values seen" are in Upstash when it is connected** (`src/lib/admin-setup-seen.ts`, key
  `agentscore:setup:contract-minimums-seen:<network>`), the browser's localStorage otherwise; the page says which
  (`setup-contract-where`). The setup routes answer anyone, so `POST /api/admin/setup/contract-seen` stores only
  the values the contract answers at that moment, and only with the admin wallet's signature of
  `contractSeenMessage(values, issuedAt)` made within `CONTRACT_SEEN_SIGN_WINDOW_MS`.

## The value sent is the FeeProxy's answer (Etap 14i)

- **The FeeProxy takes its fee on what is deposited, never on a creation cost**: `fixed fee × deposits that
  are not zero + total deposited × percentage`. Until Etap 14i the single-create rails added the percentage to
  the creation cost too; the difference stayed in the proxy (0.002150000002975 tTRUST over 86 transactions,
  `docs/CREATION_COST.md`).
- **Two quotes, no formula** (`src/lib/intuition.ts`): `feeProxyCreationQuote(publicClient, costPerItem,
  deposits)` reads `getTotalCreationCost`, `feeProxyDepositQuote(publicClient, amount)` reads
  `getTotalDepositCost`; both are read when the value is needed and a failed read is `FeeReadError`.
  `calcFeeProxyValue` and `calcBatchCreationValue` are gone. Every `writeContract` to the FeeProxy takes its
  `value` from one of the two (`createUndepositedItemAtoms` is handed the same contract's answer by its card).
- **The dialogs print the same answers**: `previewAttestCost` and `previewAgainstCost` ask the same quotes per
  signature; the two fee rows are the answer's parts (`feePartsOf`), never a second sum. `getFeeBreakdown` is
  for a line about a deposit on an older form only.
- **`fee-proxy-value.test.ts`** runs the real services and rails against a fake chain and compares each value
  sent with the contract's answer for that call: Trust on an existing statement, first in a context, first on a
  new tool, the three Against paths and the two with an opening deposit, under two fees. A test's fake client
  answers the two reads with `feeProxyAnswer` (`__tests__/fee-proxy-fake.ts`).
- Today (`npm run simulate:costs`, 0.04 behind it): statement exists 0.041 · first in a context 0.141000000002 ·
  new tool 0.241000000003, Trust and Against alike.

## Not enough tTRUST, and the way to the faucet (Etap 14j)

- **Before every signature that carries value, the balance is compared with what it needs** (`src/lib/enough-balance.ts`,
  `enoughFor`): the total the contract asks (the previews' `totalWei`) plus a gas margin = the plan's `gasLimit` (the
  explicit budgets of `intuition.ts`, added up by `previewAttestCost` / `previewAgainstCost`; the seed atoms'
  `sim.gas`) times the gas price the chain answers (`readGasPrice`). No amount is typed. Trust, Against and the seed
  atoms card on `/admin/setup`; a redeem carries no value and is exempt.
- **Short**: the sign button is replaced by `walletShort` ("Your wallet has X tTRUST. This needs about Y.") and
  `FaucetButton` ("Get free tTRUST", a new tab). The amount field stays editable and the line follows it. The balance
  is read again every `BALANCE_RECHECK_MS` while short and when the tab is returned to (`refetchOnWindowFocus:
  'always'`): the sign button comes back by itself.
- **Fail closed**: a balance or a gas price that was not read is `unread`: "Couldn’t read your balance right now",
  a retry, and nothing to sign. `execute()` and the card's `sign()` refuse too.
- **The faucet is one constant**: `TESTNET_FAUCET_URL` in `src/lib/intuition-links.ts` (Intuition's testnet hub, the
  address Intuition's own docs give: `www.docs.intuition.systems/docs/reference/networks/faucet`, read 2026-12-17).
  `faucetFor(chainId)` answers it for the testnet and null anywhere else: on mainnet no button is drawn. Never a
  third-party faucet.
- **"Low on tTRUST"** (`components/wallet/FaucetButton.tsx`, `LowOnTrust`): on You and in the wallet menu when the
  balance is under the cheapest Trust (`readCheapestTrust`: the contract's minimum deposit, the FeeProxy's answer for
  it, the gas of one deposit; kept a minute). A failed read draws nothing.
- **A balance on a screen is 4 decimals, rounded down** (`shownBalance`, `src/lib/shown-balance.ts`): "0.0797 tTRUST".
  The full value stays in the comparison, in `data-have` / `data-need` and in the line's `title`.
- `/how#where-ttrust`: the faucet, and that testnet tTRUST has no value.
- Harness: `standin-trust-dialog-short`, `standin-trust-dialog-balance-rises`, `standin-you-low-on-ttrust` (the
  balance is the mock wallet's `balanceStandIn`, said on the picture) and `trust-dialog-balance-unread`.

## The predicate workshop (Etap 14k)

- **`/admin/predicates` shows what each chain holds, and nothing else decides a status**
  (`components/admin/PredicateWorkshop.tsx`, rules and words in `src/lib/predicate-workshop.ts`, pure): for every
  entry the id derived from its data (`expectedId` = `atomIdOfUri(payload.data)`, the contract's own id), and for
  testnet and for mainnet the MultiVault's `isTermCreated` and `atom(id)` at one block, with the time read
  (`predicate-workshop-data.ts`, `GET /api/admin/predicates`, an app route; 60 s, a failed read is never kept).
  No label fallback and no localStorage as a status. An atom with the same label and another id is its own line
  ("A different atom has this label: 0x…"), never "held". Not read is "couldn't read", never "missing".
- **The format found on chain (2026-12-18)**: a canonical atom's data is `ipfs://<cid>` of a pinned Thing document
  (`name`, `description`, `image`, `url`), the recipe of `thingDocument` / `thingUri`. `is skilled in` and the four
  contexts of Etap 14e are plain words. Inline JSON-LD (what the page built before) is on neither network. A new
  entry is a pinned Thing document with `url: ''` (`laterThing`).
- **Sections, in order** (`WORKSHOP_SECTIONS`): The core writes these (`is skilled in` and the registry's contexts,
  taken from `canonical-domains.ts`; a test compares them with what `attest-service` and `against-service` write) ·
  In Intuition's ontology (with a mark on those that came from AgentScore) · Ours, not yet in the ontology · Your
  safety taxonomy · For later (`POST_LAUNCH_PREDICATES`, wording unchanged).
- **Reuse first**: a missing entry lists the atoms on that network with its label. "Use this one" (the oldest with
  exactly the entry's label) only when neither network holds the entry's own atom; when the other network holds it,
  the page says that creating it here from the same data gives the same id.
- **Creating, nothing deposited** (`predicate-create.ts`, `PredicateCreate.tsx`): pin when the entry is a new
  document (`POST /api/admin/predicates/pin` takes an entry's key and nothing else; the URI answered must be the
  derived one) → simulate from the connected wallet (`eth_simulateV1`: the id returned must be the expected one,
  the creator's shares zero) → the contract's total → the balance check and faucet of Etap 14j → one signature →
  read back. Testnet goes through the FeeProxy (the seed atoms' rail). **Mainnet goes straight to the MultiVault**
  (`createUndepositedAtomDirect` in `intuition.ts`, value = `getAtomCost`, explicit gas): there is no FeeProxy on
  chain 1155 (`FEE_PROXY_ADDRESS` holds no code there). It is the one exception to "every write goes through the
  FeeProxy", and only this page uses it. The sign button is drawn only when the wallet's chain id is that
  network's, names the network, and on mainnet follows a confirm that names the network and the cost.
- **`predicate-inventory.ts` is wording only**: it builds no id and no JSON-LD any more. Old localStorage keys
  (`<network>_termid_<key>`, `<network>_custom_predicates`) are read once and listed under "Saved in this browser
  before"; the page writes none.
- `docs/ONTOLOGY_PR_DRAFT.md`: the draft for intuition-box/Ontology (`is skilled in` and the four contexts). The
  owner sends it; nothing was opened there.
- Harness: `admin-predicates`, `admin-predicates-mainnet`, `admin-predicates-create-testnet`,
  `standin-admin-predicates-mainnet-wrong-chain`, `standin-admin-predicates-mainnet-confirm` (a mock wallet on
  chain 1155, `chainHex`).

## The four new contexts as documents (Etap 14l)

- **Why**: the first eight contexts are pinned Thing documents; the four of Etap 14e were plain words. The owner wanted
  the four in the same style, the shown name being the atom's name. Nobody had spoken in the four (2026-12-19, both
  networks: no "is skilled in" triple named one of them), so nothing had to move.
- **The documents** (`src/lib/contexts-v2.ts`, pure): `name` = the shown name, `description` one "A category for …"
  sentence, `image` a 1024 x 1024 JPEG inside the document as a `data:image/jpeg;base64,` address (the shape of
  Agriculture, Energy and Safety / Identity, read on chain), `url` empty. The files are `docs/contexts-v2/`
  (`<slug>.jpg`, `<slug>.json` = the exact bytes pinned, `README.md` = the ids); `contexts-v2.test.ts` holds them equal.
- **The image is part of the id.** No file of `docs/contexts-v2/` changes, and `draw-images.cjs` is not run again:
  one byte is another atom. The owner created the four atoms on each network (nothing deposited) on 2026-12-20.
- **Part B, the switch** (2026-12-20, after all four were read on both networks): the four registry entries take the
  document atoms (`label` = `onChainLabel` = the name, `payload` = the `ipfs://` address) and keep the plain word as
  `formerNames`; `FORMER_CONTEXT_ATOMS` (`canonical-domains.ts`) lists the plain-word atoms. The gate's `area` still
  takes `payment` (it answers "Payments / Commerce"), `areaLabels` reports the new atoms. `contexts-switch-14l.test.ts`
  replays requests recorded on the code before the switch (`fixtures/contexts-before-etap14l.json`) and proves each
  gets the same decision and the same areas.
- **The workshop**: the four are core rows (`context:<name>`, `knownThing` draws the document's image, `replaces` names
  the word). The plain words are "In use elsewhere (ARP’s tree)" (`FORMER_CONTEXT_ENTRIES`, key `former:<word>`,
  `readOnly`: nothing to create). `docs/ONTOLOGY_PR_DRAFT.md` names the document atoms.

## The map (Etap 16)

- **`/map?q=<address>`** (`components/map/MapPage.tsx`): one address in the middle, what it runs on around it.
  `mapAnswerOf` (`src/lib/map-address.ts`) answers for anything `/check` takes, plus `owner/name`: a repo's own files,
  a package's registry, or the thing alone in the middle with its people (an MCP server, a website, an agent: what it
  runs on is not public). A wallet or an ENS name is a person. The typed address is never fetched. Two numbers from
  two sources are never merged: the line under the heading says where the number was read.
- **Reading** (`src/lib/repo-read.ts`): only `api.github.com`, `raw.githubusercontent.com`, `registry.npmjs.org`,
  `pypi.org` (a test reads the source), no redirect followed to another host, limits per file and per repo, 6 h cache,
  nothing run. A repo has four answers that never share a sentence: not there · none of the files · files with no
  tools · not read. **The whole tree is never asked for** (run 1b; openclaw's is 73,000 entries, about 19 MB):
  the main folder is listed, then `apps`, `packages`, `services` one level each, and in at most `FOLDERS_MAX` (40)
  folders there the known files are asked for by name (a 404 = not there, any other failure = not read, and said).
  **What the repo itself declares goes first (Etap 17, `src/lib/map-workspaces.ts`, pure)**: package.json `workspaces`,
  `pnpm-workspace.yaml` `packages:`, uv's `[tool.uv.workspace] members` and Poetry's dependencies with a `path`. One
  level of each pattern (`src/*` = the folders in `src`; a named folder needs no listing; a nested parent is found
  through its parent's list; `**` and a second star are followed one level and counted in `deeper`), at most
  `PATTERNS_MAX`, the same `FOLDERS_MAX` and `FILES_MAX`; an exclusion and a pattern that leaves the repo are not
  patterns. The answer says what was looked into (`looked`), which folders of the main folder were not (`skipped`) and
  which languages' project files are there and unread (`languages`).
- **A repo's number is never bare (Etap 17)**: `mapReadLine` (`people-copy.ts`), the first line under the headline
  (`map-read-line`): "Read: its main folder and 7 packages under src/. Not read: its 2 other folders (docs and
  scripts). Dev dependencies and optional extras are not counted." A package's line ends with `MAP_NOT_COUNTED` too.
  The home page's maps say which part the number counts and link to that line (`home-map-counted`). A link to a folder
  inside a repo (`folderLinkOf`, `map-links.ts`) is the map of the whole repo, and the page says so (`map-whole-repo`);
  the folder is in no link and in no request.
- **A bare package name** ("react") is no address: `packageReadingsOf` (`src/lib/package-readings.ts`, pure) offers
  `npmjs.com/package/react` and `pypi.org/project/react` as plain links (`components/shared/PackageReadings.tsx`, never
  a `<Link>`: it would prefetch) on the map's and `/check`'s "nothing by that name" answers. Nothing is asked of a
  registry until one is chosen.
- **The harness's GitHub lists** are written by `CLONES_DIR=… npm run record:trees` (`scripts/sim/record-trees.sim.ts`)
  from clones: every folder of each main folder and the folders each repo declares.
  `src/lib/package-seeds.ts` maps a package, a server host or an image to the listed tool it
  installs, each line with its source: one tool, one atom, however a config names it.
- **The headline is the main folder's number** (run 1b, `countedOf` in `map-tools.ts`): what only the apps, packages
  or services name is said apart ("Its apps add 105 more."), drawn after, and every row of the list says where it was
  read (`from`). Nothing in the main folder: all count, and the page says so. An npm scope equal to the repo's owner
  (letter case folded) and packages linked from inside are its makers' own: left out, with how many. Several
  packages of one listed tool: "20 packages, 17 tools". A change of the kept answer's shape renames its cache key
  (`map-repo-7`).
- **`lib` and `libs`** (run 1c) are looked into only when the main folder names no tools (crewAI, langgraph). A project
  that one of the repo's own `pyproject.toml` files declares is its makers' own, like an npm package linked from inside.
- **GitHub refuses** (run 1c; without a token 60 requests an hour for an address the server shares): the main folder's
  files are asked for by name on the raw host and the page says "Only its main folder was read." (`mainOnly`, never kept).
  Nothing read because of the limit, on either host, is `slow` ("GitHub asks us to slow down. Try again in a few
  minutes."), never "no such repo": only GitHub's API says that. The log line has GitHub's numbers, never the repo.
  `/admin/setup` says whether `GITHUB_TOKEN` is set and how many requests are left (`admin-setup-github.ts`), never its value:
  the headers of one counted request, because `GET /rate_limit` answers a count that is behind.
- **A pasted config never leaves the browser (hard rule), and since Etap 17 nothing leaves on paste.** `readPasted`
  (`src/lib/map-read.ts`) returns public addresses only; `src/lib/map-client.ts` and, for the config check,
  `src/lib/config-check-client.ts` (run B) are the only files that send anything; the box is cleared; the page's address stays `/map`. A private package's name is an address too, so the box
  (`components/map/MapPaste.tsx`) has two steps: "Read it here" reads in the browser and lists what it found, each with
  a tick (`foundInPaste`, no request); "Look these up" sends only what is still ticked (`lookOf`). The promise on the
  box is `MAP_PASTE`: "Only the addresses you see ticked here leave the page." `map-paste-privacy.test.ts` and the shots
  `map-paste-box`, `map-paste-ticks`, `map-pasted-config` look for planted secrets and for an unticked address in
  everything returned, sent, logged and stored, and for any request before the second button. What is typed in the
  one-line field is reduced to its address (`askedOf`, `src/lib/map-links.ts`) before it is in a link; a config typed
  there is handed to the box.
  The box's promise is kept sentence by sentence in `MAP_PASTE_SAYS` (`people-copy.ts`), and where a ticked address goes
  is `mapPasteWhere(asks)`, handed the switch below by the box and by `how-questions.ts` (the copy imports no map
  module). `/how#map-reads` is made of the same sentences and of the reader's own lists (`n.map`: `FILES`,
  `WORKSPACE_SOURCES` with their words in `MAP_DECLARED`, `WORKSPACE_FOLDERS`, `LIB_FOLDERS`, `FOLDERS_MAX`,
  `FILES_MAX`): `how-page.test.ts` fails when the answer and the box, or the answer and the reader, say different things.
- **Where a ticked address goes is one switch** (`PASTED_ASKS_REGISTRIES` in `src/lib/paste-rule.ts`, read by
  `mayAskRegistry` in `src/lib/map-data.ts`). Run B set it to `true`: a ticked address goes to AgentScore, which asks
  npm, PyPI, GitHub and OSV about it, because a registry's warnings can only be read by asking it by name, and the
  sentence beside the ticks says so (`MAP_PASTE.where`). `false` is run A's rule again: `POST /api/map/tools` reads a
  registry only for a seed address, any other gets `asked: false` and reads "Not looked up in a registry"
  (`MAP_NOT_ASKED`), and before a statement the panel stops at "Look it up" (`MAP_ASK_FIRST`, `POST /api/map/tool`
  with `allowed`). Under either rule nothing leaves before the second button, an unticked address is in no request,
  and an address is in a body, never in a URL.
- **Nothing is counted here.** People are the list's own read (`loadItems`, one request for all addresses) through
  `itemTilesOf` and `statementSides`; a failed read is `people: null`, a dashed edge, never dark. `map-never-counts.test.ts`
  walks the imports of the tier, the gate, the readers, the order, the stats and the API: none reaches a map module.
- **The picture**: `map-layout.ts` (pure: no name covers another, tested at phone widths), `map-scene.ts` (the canvas:
  springs, a tap picks, only a mouse drags, it stops off screen and in a hidden tab, reduced motion is one still
  picture), `map-image.ts` + `/map/og` (the link preview, from the same places). A gold line between two tools means
  one thing: the same person said both worked (`sharedLines`). **Nothing from the middle is ever gold (2026-12-30)**: a
  line to a lit tool is a soft light one. Every line's colour is `MAP_LINES` (`map-icons.ts`), for the canvas, the link
  preview, the home page, the README picture and the legend; `map-line-colours.test.ts` paints each and reads it
  against the legend's words. The legend explains a gold or a family line only when the picture has one. Icons are ours by category, never a tool's logo; no
  colour of the picture is green or red but the side a person has just chosen. At most `DRAWN_MAX` (16) are drawn,
  MCP servers first; the list under the picture has every one and works with a keyboard.
- **Families (2026-12-30, `src/lib/map-families.ts`, pure)**: tools that go together stand side by side with a short thin
  line, by what npm says and never by a name's look: one names the other in `dependencies` or `peerDependencies` of its
  latest version, or both are in one npm scope. Named by `HUB_FROM` (3) or more of the drawn ones (viem, react) = a hub,
  in no family. The names are `NpmDoc.needs`, out of the document the registry facts already read (`saidOf` in
  `map-data.ts`): nothing new is asked, unread = no family. In "Yours", a list and the home page's maps; not on the
  whole map, in "What we share" or in the README picture. The panel says "Goes with chart.js (npm)." The layout takes a
  family as one block (`familyUnit`, at most `FAMILY_MAX` in one). It counts nothing and changes no order.
- **Which sixteen are drawn** (run 1d; `inMapOrder` and `drawnOf` in `map-tools.ts`, here, on `/` and in the link preview):
  tools people spoke about, then `src/lib/map-first.ts` (model and agent SDKs, MCP packages, browser tools), then the rest
  as before; inside each part the main folder goes first. The table has one line per name with the words that put it
  there (its registry entry, or `described` of a listed tool); `npm run check:map-first` reads every line again. One npm
  scope takes one place in the picture, a tool people spoke about always keeps its own; the list has all. It is only an
  order: no count, tier or decision reads it.
- **The map on `/`** (run 1d; `map-home.ts` pure, `map-home-data.ts`, `components/landing/HomeMap.tsx`): three examples
  (`HOME_MAPS`) through `mapAnswerOf` itself, read when the page is regenerated, never by a visitor. The HTML has the two
  sentences, the number and a still SVG (a phone's and a wider one, CSS shows one) with a link on every tool
  (`/map?q=…&tool=…` opens that tool's panel). `MapPicture` is loaded when the browser is idle and laid over it from the
  same places; with reduced motion never. All three maps have one height: a chip moves nothing. An answer that was not
  read says so and has no number. The harness: `landing-first-screen`, `landing-still-picture`. The hero's grid is one
  `minmax(0, 1fr)` column (`grid-cols-1`): a bare grid's column grows to its widest child's longest line, which on an
  iPhone left 16 px on the left and 4 px on the right. `heroMarginsEqual` measures both margins at 390, 360 and 320 px
  and with larger letters.
- **The home page asks a registry only about the tools it draws (2026-12-30)**: `mapAnswerOf(q, true)` → `drawnToolsOf`
  (`map-data.ts`). The 16 are worked out before anything is asked, from what needs no registry; the number and the people
  are over all tools. So the last few drawn there can differ from /map's. It keeps no README picture (its dots need every category).
- **Saying it**: the panel shows the statement and its side, looks the address up as `/check` does (`toolLookup`), and
  opens the one Trust / Against dialog (`AttestButton`, `startSide`). No context is chosen for the person.
- **Counted**: how many times a public repo was put on the map, per UTC day (`src/lib/map-asks.ts`, `/admin/setup`):
  a number and a day, never which repo or whose.
- **What we share** (run 2; `/map?q=<a>&with=<b>`, `src/lib/map-share.ts`, pure): the third view. Either side is a repo
  or an npm / PyPI package (`sideOf`); anything else says why under its own name. `sharedOf` compares everything read,
  by atom id or address with the letter case folded; the picture has room for `SHARED_DRAWN_MAX` (18) shared tools and
  `OWN_DOTS_MAX` (12) small dots a side (`placeShare` in `map-layout.ts`), and the list has all. The heading is the
  finding (`mapShareHeading`); each side's number stands with where it was read. The same thing twice is said, never
  compared. "Copy a message for the other side" (`mapShareMessage`): both names, the number, the first five tools, one
  question, and no claim about the other project (a test reads it). `/map/og?q=&with=` is its preview.
- **The map in a README** (run 2): `GET /map/<owner>/<repo>.svg` (`src/lib/map-svg.ts`, pure: 760 x 200, no script,
  nothing from outside, every text of a repo through `escapeXml`; a tool's name is never printed). **A view never reads
  GitHub or the indexer.** A picture is made when the repo's map is read (`repoAnswer` → `keepPicture`) and kept per
  repo (`map-svg-store.ts`: this process's memory, then the snapshot store, 45 days). A view asks the store at most
  once a minute per repo per process (`LOOK_MS`; `LOOKS_A_MINUTE` in all, past it a "busy" picture). Older than
  `SVG_FRESH_MS` (6 h): served as it is, and one new read is started after the answer, at most once per
  `SVG_RETRY_MS` (1 h) for a repo. A repo nobody put on the map, one GitHub does not have and a failed read answer a
  neutral picture that says so, status 200. A read that could not see who spoke never replaces a picture that says it.
  "Put it in your README" on a repo's map (`MapReadme`, `readmeLine`); the item card's older badge is unchanged.
- **A list of tools as a link** (run 2; `/map?list=<addresses>`, `src/lib/map-list.ts`, pure): at most `LIST_MAX` (12),
  the maker's order, the same address once; only a public GitHub repo, an npm or PyPI package or a skill address
  (`LIST_KINDS`). **No word a person wrote is in the link or on the page**: the heading is ours (`mapListTitle`), what is
  not an address is left out and counted, never shown, and the address bar is rewritten to the addresses alone. A 13th
  is refused whole. After a paste the button "Get a link to this list" appears only when every tool the person left
  ticked was written as such an address (`listOfRead` on the ticked tools alone, Etap 17: nothing from a config or a
  command, no host, no website; an unticked address is in no link); the page shows exactly which addresses go into the
  link before it exists (`MapListOffer`), and the link is made by the person's click. A link's addresses are public by
  being in a link, so a registry may be asked about them (`mapToolsOf(…, false, true)`: not pasted, the maker's order).
  The picture is a ring with nothing in the middle; under it `MAP_LIST.notVerdict` and the not-affiliated line; a tool
  nobody spoke about says `ITEM_NOBODY`, never a zero. The order is never called a rank. Several addresses typed into
  `/check` get one card with a link here (`listOfLine`). A list counts nothing: `map-never-counts.test.ts` covers every
  `map-*` module, the First 100 mark included.
- **Counted in run 2** (numbers, nothing about the visitor; `map-asks.ts`, shown on `/admin/setup`): list links opened,
  Trust or Against started from a list (`POST /api/map/said`), and how many READMEs on GitHub show a map: the repos
  whose kept picture GitHub's image proxy (`github-camo`) asked for, one set of public repo names.

- **A picked name is whole (2026-12-29)**: `placePicked` (`map-layout.ts`, pure): under its node, else over it, else held
  inside the picture on all four sides; a name wider than the picture wraps. The scene asks it on every frame, so a
  dragged one is whole too; on a group's name, another name or a middle circle it stands on a dark plate.
  `map-picked-name.test.ts` walks every seed at five widths, `map-picked-name` is the shot.
- **A line of "What we share" goes round every node that is not its end** (`src/lib/map-lines.ts`, pure; the scene and
  the link preview use the same `shareLines`): the straightest of the curves tried that keeps clear; when none does it is
  drawn fainter where it passes. Asked again while a tool is dragged. `mapLook().lines` is what the shots measure.
- **One question, about the tool with the ring (2026-12-30)**: under every picture, over the legend: `mapAsk(<tool>)`
  ("Used react? Did it work?"), the panel's two buttons (`MAP_SAY`) and `MAP_ASK_OTHER`. The ring, the question and the
  panel are one value, `chosen` in `MapPage`: the tapped tool, then the linked one, then the one put forward,
  `askedAbout` (`map-tools.ts`: dark, drawn, in the order of `map-first.ts`; a registry's warning puts nothing forward;
  in "What we share" what both run on goes first), then the first drawn one. A tool people spoke about gets the same
  question. The whole map says `MAP_ASK_WHOLE` until a tap. A press picks that side in the panel and brings "For what?"
  into view; the trust context is always the person's to choose, and nothing is signed before the dialog. On a phone the
  panel asks nothing: it shows the side chosen and `MAP_SAY_CHANGE`. Two numbers per UTC day (`map-asks.ts`,
  `POST /api/map/said`): presses of the two buttons, and Trust or Against started from any map. No address, no wallet.
  The harness taps every drawn tool (`everyTapAsks`).

- **Share a map (2026-12-30)**: one button beside the question under the picture (`components/map/MapShare.tsx`), in
  Yours, "What we share" and a public list. **A pasted text's map has none**, nor has the whole map (`post` in
  `MapPage.tsx` is null). What it gives is `lib/map-post.ts`, pure: the sentence (`mapPostYours` / `mapPostShare` /
  `mapPostList` in `people-copy.ts`; the headline's number and how many of exactly those worked, at most
  `MAP_POST_MAX` characters, no "my", no praise, no "@": a scoped package loses its "@", which on X would call
  somebody), the map's link and its two pictures. People not read = no word about people. `map-post.test.ts` reads
  every sentence against the heading, the lights and the README picture's words.
  On a phone (`pointer: coarse` and `navigator.share`) the system's sheet: picture and text with the link in it, or
  text and link where the browser takes no picture; the picture is fetched once the button is in sight, because a
  browser opens its sheet only soon after a tap. Otherwise a menu of plain links: X and Telegram (`share-links.ts`;
  the documented `t.me/share/url`), two copies, and the picture as a file. No script, no pixel, nothing asked of
  those hosts before the press.
  The pictures: `/map/og?…` (1200 x 630) and `&size=tall` (1080 x 1350), one drawing (`mapImageIn`): `uncut` gives a
  name the room of its widest piece, so none is cut inside a word; the only logo is `gold-mark.ts`.
  After a person's own statement from a map, the dialog's last step has one line, "Share the map it lit up"
  (`AttestButton` `after` / `onSaid`), once the map was read again and shows that tool lit; it opens nothing and
  names no side. Counted: presses by way (`SHARE_WAYS`, `share-<way>` on `POST /api/map/said`), a number and a day.

- **The map opens from the inside (2026-12-30)**: the tool with the ring opens in place on a second tap (its small "+", the
  panel's "What it runs on" and Enter do the same); a first tap only chooses. In Yours, "What we share" (both middles), a
  list and the whole map; a tap on the home page's map leads to /map with that tool chosen, and the next tap opens it.
  One map is open at a time. `openTool` in `MapPage.tsx`: one `GET /api/map/address` per opening, never ahead, kept while
  the page is open (`kept`), so Back asks nothing. Nothing opens before there is something to show: 0 tools, a website or
  MCP URL, a failed read (with its retry) and one already on the way are each a sentence (`MAP_OPEN`) under the question, and
  the picture stays.
  **The way** (`lib/map-way.ts`, pure; `MapWay.tsx`): `/map?q=<open>&from=<up to FROM_MAX (4) before it>`, each parsed as `q`
  is and kept only when it is a repo or a package. A way that began at a pair, a list, the whole map or a pasted text keeps
  its beginning in the browser's own history entry (`history.state.mapWay`), a pasted text only as "there was one": its
  tools are never in a link or in the entry. Back, Escape and a tap on the old middle are one step back.
  **The motion** is `glide` in `map-scene.ts` (`GLIDE_MS`, by time, none with reduced motion): what is in both pictures goes
  from the one place to the other, the old middle stays as an amber ring joined by a line, the rest fades.
  Two traps, both measured: React draws Next's new address before our `popstate` listener is called, and may draw a step
  before its address; so what stood where is remembered (`seen`), `goingTo` holds the view, and nothing is measured
  until both are drawn (`arrived`, `stepsTaken`). Entries of the way have `scrollRestoration: manual`: the page puts the
  picture whole under the header itself. `tests/e2e/map-inside.ts` walks it, a picture at every step.
- **A name breaks at its slash (2026-12-30)**: `roomOf` (`map-layout.ts`) gives one wide scope up to half the picture's width,
  the middle's name too, and on a phone every height is tried with several turns and rings before the picture grows.
  A word that has to be cut never leaves fewer than `END_MIN` letters. `map-layout.test.ts` reads the home page's three maps.

## Keeping the promises the pages make (Etap 17, run A)

- **No third party is told about a visit.** `src/lib/wagmi.ts` configures only `injected()`. Coinbase Wallet and
  WalletConnect are made by `laterConnector(id)` after a dynamic import, when the person picks one in the wallet
  dialog (`ConnectModal`, `LATER_WALLETS`) or comes back still connected with one (`laterWalletToRestore`: wagmi's
  `recentConnectorId` and a live `state.current` in `wagmi.store`). `<WagmiProvider reconnectOnMount={false}>` and
  `ReconnectOnce` (`app/providers.tsx`): wagmi's own reconnect asks every configured connector for its provider, which
  started both SDKs on every page (cca-lite.coinbase.com; pulse.walletconnect.org and api.web3modal.org with a
  project id). Coinbase's SDK gets `preference.telemetry: false` (the option of the installed
  `@coinbase/wallet-sdk` 4.3, read in its types). Never put a connector that talks to its maker back into `config`.
  The harness's `tests/e2e/outside-hosts.ts` keeps every host a page asks: `landing-first-screen`, `check` and
  `map-whole` fail on a host outside `OUR_HOSTS` (ours, the indexer, the chain's RPC).
- **Who is speaking**: the wallet that owns AgentScore (`ADMIN_WALLET`) carries a small grey label,
  "builds AgentScore" (`src/lib/builder-wallet.ts`, `components/people/BuilderMark.tsx`), in the People block, on the
  gate page's people and on the public record. The gate's answer has `people[].buildsAgentScore` (true or false) after
  `first100`, added in `withGateLabels` after the decision. A label, never a weight: the builder is one person like any
  other, and `builder-wallet.test.ts` walks the imports of the tier, the gate's decision, the readers, the order and
  the stats: none reaches the label or names the wallet.
- **`signal: "none"` says nothing about safety**: one sentence, `SIGNAL_NONE_LINE` / `SIGNAL_NONE_MEANS`
  (`gate-docs.ts`), in llms.txt, SKILL.md, /docs, the MCP description and the standing rule. No document for agents
  calls such an address "fine".

## What its registry says: facts before people (Etap 17, run B)

- **A registry's facts are their own block, as ARP's reports are. They are never people.** The tier, the people
  count, the people order, the stats, the First 100 mark, the public record and the item tiles never read them:
  `registry-never-counts.test.ts` walks their imports (`app/api/v1/agents` reaches `registry-docs.ts` for the Etap 14c
  category labels only, said in its own test). A failed read is `unread`, never "clean". **The word "safe" is on no
  screen and in no answer** (`registry-words.test.ts` reads the copy, the documents and every sentence the recorded
  answers make); the one sentence on what no warning means is `NO_WARNING_LINE` (`registry-facts.ts`; the gate's
  documents carry the same words as `GATE_NO_WARNING_LINE`).
- **Read** (`src/lib/registry-facts-read.ts`; the documents in `registry-docs.ts`): only `FACTS_HOSTS`
  (registry.npmjs.org, pypi.org, api.github.com, raw.githubusercontent.com, api.osv.dev), paths built from parsed
  names, the typed address never fetched. Advisories are OSV's (`POST api.osv.dev/v1/querybatch`: one request for a
  whole config, ids only; deps.dev copies OSV). Kept like the category reads (`completeReadCache`: `itemDeclared`,
  `npmTimes`, `advisories`, `repoNames`; 6 h, 24 h ceiling), a failed read never kept. A registry's whole document is
  read once and serves both the category and the facts (`registry-doc`); npm's `time` is taken out of the document as
  it arrives (`topLevelValueScanner`), the rest is not kept.
- **One queue for every registry read (2026-12-30, `src/lib/registry-queue.ts`)**: at most `REGISTRY_LANES` (8) at once
  per server process; a read's time limit starts when the read starts. A new kind of registry read goes through
  `inRegistryQueue`, and its cache takes `ownRefill: true` (`server-cache.ts`: we refill a stale entry after the response,
  at most once a minute, because Next logs a stack trace for every refill that fails). A run of reads is one line in the
  log: how many failed and why ("PyPI not read in 6 s" is our own limit), never which packages. Measured: the home
  page asked for hermes-agent's 114 PyPI documents (64 MB) in one moment, and all timed out together.
- **Facts** (`src/lib/registry-facts.ts`, pure; `factsOf`): `deprecated` (the registry's own message, `quotedWords`:
  escaped, at most `MESSAGE_SHOWN_MAX` characters, "npm says: …"), `securityHold` (npm's placeholder: the version npm
  gives it and what the package says it is, `isSecurityHold`), `yanked` (PyPI), `archived` (GitHub), `advisories`
  `{ count, ids }` for the latest version (up to `ADVISORY_IDS_MAX`), `repository { address, confirmed }`,
  `firstReleaseAt` / `lastReleaseAt` (first release under `NEW_RELEASE_DAYS` ago is a warning), `sources`, `unread`,
  `readAt`. `status`: `read` · `partial` (`unread` names who did not answer) · `unread` · `none` (no registry to ask:
  a website, an MCP URL, an agent). Warnings are plain sentences from this one module, worst first (`WARNING_WEIGHT`).
- **A repository is confirmed by one file of it** (raw host): `package.json` in the folder npm gives as
  `repository.directory`, else the root; `pyproject.toml` then `setup.cfg` for PyPI. It names this package: `true`.
  It names another: `false`, with a warning only when the two packages share no maintainer
  (`sameHandsOf`: npm's current list, `/-/package/<name>/collaborators`, `npm`'s own account left out; for PyPI the owners in its
  document): loadsh names lodash/lodash and warns, graphql-request names graffle's repository and shares jasonkuhrt, so it does
  not. The link stays unconfirmed, with no `related`. A list not read, or no package by that name: no warning, and the neutral
  line says the link is not confirmed. `npm run check:repository-warnings` lists who warns on given maps. A workspace root with no directory given, or
  a private root that names nothing published: `null`, no warning (not known is not "wrong"). A failed read: `null`
  and GitHub in `unread`.
- **The gate** (`src/lib/gate-facts.ts` `withGateFacts`, after the people's decision; every surface asks
  `gateAnswerFor` in `gate-answer.ts`, the landing's own read still `trustGateFor`): `facts`, `warnings: string[]`,
  `related` after every older key, in `GATE_ANSWER_FIELDS` and the schema. **A security placeholder is `deny` under
  every policy** and the reason opens with the registry's words (`SECURITY_HOLD_REASON`): the one older field whose
  value changed, named in `gate-contract-17b.test.ts`, which replays answers recorded on main before this run
  (`fixtures/gate-before-etap17b.json`). Everything else leaves the decision to people. `denyOn=deprecated,archived,
  advisory` is the caller's own rule, stated back in `policy.denyOn`; a bad word is a 400 (an MCP error); a fact it
  needs that was not read turns `allow` into `unknown`. `related`: a package and a repository that name each other,
  each with its own people, never added together; loadsh shows nothing of lodash.
- **Many at once**: `POST /api/v1/gate/batch` (`addresses`, 1 to `GATE_BATCH_MAX` = 20, one policy; the same answer
  per address, in the order asked) and MCP `should_i_trust` with `addresses: string[]`.
- **On screen**: "What its registry says" (`components/trust/RegistrySays.tsx`, `POST /api/items/facts`): a row of
  `/check`'s card (its warnings stand at the top), in the map's panel and on `/gate`. Amber (`AMBER`) and neutral only. On the map a tool
  with a warning has a small amber mark (`isWarned`, `WARNED`) and stands right after the ones people spoke about, so
  it is among the first 16 and keeps its own place.
- **The main door is a config** (`components/check/ConfigCheck.tsx` on `/check`, `components/landing/ConfigDoor.tsx`
  on `/`; pure rules and words in `src/lib/config-check.ts`, the read in `config-check-data.ts`, the one request in
  `config-check-client.ts` → `POST /api/check/config`): run A's reader and ticks, then one list, worst first
  (`worstFirst`): each server's warnings, then its people, then "Nobody has said anything about this yet." At most
  `CONFIG_CHECK_MAX`. A package that belongs to a listed tool keeps its own registry page (`via`): the registry is
  asked about the package, people speak about the tool.
- **Counted, never who** (`src/lib/config-checks.ts`, `/admin/setup`): configs checked, how many had a warning, and
  how many browser sessions said something after a check (`config-said.ts`, `POST /api/check/said`), per UTC day.
  No address and no wallet.
- **Unit tests have no network**: `vitest.config.ts` loads `__tests__/no-network.setup.ts`, which makes `fetch`
  throw. A test that needs a registry uses the recorded answers (`__tests__/registry-recorded.ts`,
  `fixtures/registry-recorded.json`, written by `npm run record:registry`), or `quietRegistry` to leave it out.
- `npm run demo:install` asks about crossenv, @modelcontextprotocol/server-github and @playwright/mcp.
  `/how#warnings`: "What do the warnings mean?".
- **Harness** (`tests/e2e/registry-shots.ts`: the card, the gate, the config check on a phone, the home page's door,
  the map's mark): npm, PyPI, OSV and the confirming file are read live; GitHub's marks and dates are in
  `tests/e2e/github-facts.json` (read on a pull request's preview, where GitHub answers). A repository in none of the
  recordings is answered 502 by the harness server: the sandbox's own refusal is a 403, which the app reads as
  GitHub's rate limit and then asks GitHub nothing for ten minutes.
- **A preview counts as production**: previews share production's store, so `GET /api/v1/gate` on a preview without
  `X-AgentScore-Internal: 1` adds to `gateCalls7d`. To read a preview's answer without counting, open the page
  `/gate?q=…` (its first read is on the server, not the endpoint).
- **Measured, 10 npm servers in one config** (2026-12-29, the harness server): cold 44 requests = 20 to npm (the
  latest version and the whole document for its dates), 1 to OSV, 9 files and 8 repository records on GitHub, 6 to
  the indexer for the people; warm (6 h) none to a registry. A read that failed is asked again.

## The first visitor's path (Etap 17, 2026-12-30)

- **The rule: after a tap, what changed is whole in the visible part of the screen, not under a bar, and stays there.**
  `tests/e2e/first-visitor.ts` walks it on a phone (390 x 844), a picture at every step, nothing scrolled for the person:
  `walk-visitor` (home → a tool on the map → Trust → a context → "Say it" → no wallet), `walk-wallet` and `walk-against`
  (a wallet that says no, then yes, up to the signing dialog), `walk-config`. A new flow on a phone gets a walk.
- **The wallet dialog answers every tap** (`ConnectModal.tsx`; rules in `src/lib/wallet-dialog.ts`, words `WALLET_DIALOG`):
  it stays open until the wallet answers; a refusal or an error is one plain sentence (never the error's own words) and the
  other ways stay. A wallet of this browser is offered only when there is one, under its own name (EIP-6963, window events
  only: nobody is asked), else "Wallet in this browser"; with none the first line says so, with a button that copies the
  page's address. `onConnected` runs in place: the tool, the side and the context chosen on the map are what the signing dialog opens on.
- **In the map's panel** a side brings "For what?" into sight and a context brings the whole statement with its button
  (`holdInSight`, `MapPage.tsx`: reduced motion respected, held while the panel grows, let go when the person moves the page).
- **A warning stands right under the name** on `/check`'s card (`useRegistry`, `hasWarnings`, `RegistryWarns`); with none the people do.
  Worst first everywhere (`WARNING_WEIGHT`): placeholder, the registry's own message (deprecated, yanked), advisories,
  archived, the unconfirmed repository, new. The block opens with a fact, "No warnings from npm, GitHub and OSV."
  (`noWarningsLine`: only sources that answered in full; `partLine` names the others), then the caveat, small. On the map
  the dates, the repository and the sources are under "Details" (`folded`).
- **The list** puts what people trust first and brings a search under the header when it starts: Etap 18, "Readability".

## Two MCP servers; descriptions describe (Etap 14f)

- **`/api/mcp-gate/mcp` has one tool, `should_i_trust`, read-only**, and is the one every document recommends
  first (`MCP_GATE_SERVER_URL`, `CLAUDE_CODE_ADD`). `/api/mcp/mcp` keeps all twelve at its old address
  (`CLAUDE_CODE_ADD_ALL`, server name `agentscore-all`). The tool is registered on both from
  `src/lib/mcp-gate-tool.ts` (`registerShouldITrust`; inputs in `mcp-gate-inputs.ts`): one handler, so the logic
  and the answer cannot differ. No write-shaped tool is ever added to the one-tool server.
- **A description describes, never instructs.** Every title and description is in `src/lib/mcp-tool-text.ts`:
  third person (what it returns, what decision it helps with), nobody addressed (no "you"), no command ("Call
  this", "Use this", "before you", "do not"), no word in capitals for emphasis. `mcp-tool-descriptions.test.ts`
  reads the live tools/list of both servers (titles, descriptions, parameter descriptions) and fails on any of
  them, on a tool or parameter removed or renamed, and on the one-tool server's whole tools/list passing
  `MCP_GATE_TOOLS_LIST_MAX` (1,500 characters; 1,4xx today, so a word added there is a word taken out elsewhere).
- **When to ask is the owner's rule, never ours**: `ASK_FIRST_LINE` ("Before adding an MCP server, skill or
  plugin, ask agentscore should_i_trust and show me the answer."), shown as a snippet for their own instructions
  file; `ASK_FIRST_RULE` is the longer version. `GATE_SCOPE` (one decision; no market data, no signals) and
  `GATE_CURL` (the REST call for a cron: no context at all) go with it on the README, /docs, /gate
  (`GateAskFirst`), SKILL.md and llms.txt.
- **The fields of an answer are not in a description**: `GATE_ANSWER_FIELDS` (`gate-docs.ts`) is the list, printed
  on `/docs#gate-answer` and served as a JSON Schema at `/api/mcp-gate/schema` (with the inputs' meanings under
  `$defs.request`). A field added to the answer is added there (a test walks the captured answers).
- `register_agent` prepares data and signs nothing; its title and first sentence say so. Every tool carries
  `annotations.readOnlyHint: true`.

## The gate: the agent asks first (Etap 13)

- **Two routes, one answer**: `GET /api/v1/gate?q=<address-or-id>` and the older
  `GET /api/v1/agents/:id/gate` both end in `gateResponse` (`src/lib/gate-route.ts`) → `trustGateFor`
  (`src/lib/gate-any-id.ts`). MCP `should_i_trust` takes `agentId` or its other name `address`.
- **Anything `/check` takes**: a GitHub repository, an npm or PyPI package, an MCP server URL, a website, a term
  id, an ERC-8004 id, the registering wallet, an exact name. The address is never fetched (the SSRF rule above).
  No atom → `deny`, `signal: "none"`, `GATE_NOBODY` ("Nobody has said anything about this yet."): not an error,
  not a warning. A registry that could not be asked → `unknown`. An id that fits several agents → `unknown`
  with `candidates`.
- **The answer has people in it** (additions only; no older field, param or enum value changes): `summary`,
  `signal` (`GATE_SIGNALS`: `trusted` | `none` | `unknown` | `pending` nobody counts yet | `mixed` people on both
  sides | `against` only people against | `disputed` the tier says so; nothing is reserved any more),
  `people[]` (up to `GATE_PEOPLE_MAX` = 10: name with ENS when there is one, wallet, side, context, since, counts,
  countsFrom), `peopleMore`, `sayUrl`, `peopleYouTrust`, `subject`. Key order is `laidOut`'s: old fields first.
- **Policy is the caller's** (`parseGatePolicy`): `minTier` | `minPeople` (+ `area`) | `minPeopleITrust` with
  `trustedWallets` (≤ 200, compared lowercase; a bad address is a 400 / MCP error, never a silent deny).
  `minAgeDays` (default 7, min 0) only with the two people policies; `minTier` always uses the tier's own 7 days.
  Every answer states the age rule it applied (`policy.minAgeDays`, the reason). The default tally must equal
  `countedAttesters(summarizeAttesters(...))` (a test pins it).
- **The gate reads both sides (Etap 11)**: `people[].side` is `trust` or `against`; `disputed`, `peopleAgainst`,
  `peopleAgainstPending`, `areasAgainst` (its own list: an `areas` item keeps its three keys) and
  `peopleYouTrust.against` are additions after `usage`. `maxPeopleAgainst` (whole number ≥ 0) goes only with the
  two people policies and is the caller's limit on people against who count. Left out (Etap 12, plan §9 Etap 11
  point 7): no limit on the number, but a Disputed item is `deny`, and the reason opens "Disputed: N people trust it
  and M are against it, so it is denied: …". Given: exactly the caller's limit, Disputed or not. `minTier` needs none:
  a Disputed item is never Established or Verified, and its reason names both sides. With nobody counting and
  somebody pending the reason starts "No one counts yet: …" and `signal` is `pending`, never `trusted`.
- **People, never money**: no price and no position value in any gate answer (a test reads the keys). Nothing
  about a decision is for sale.
- **What agents report (ARP) is its own block** (`src/lib/arp-usage.ts`): `usage: { source: "arp", worked, failed,
  topReason, readAt }` on every gate answer and on an item's card and on `/gate` ("Reports from agents: none yet." with "Source: ARP" as the link to `ARP_URL`, Etap 14g).
  `worked` / `failed` = distinct agents with an outcome line somebody still holds; `topReason` = the reason most
  agents gave. A failed or cut-off read is `null` ("couldn't read right now"), never 0, and the answer is then
  not cached. It never enters the people count, the tier or the decision: `agent-tier.ts`, `trust-gate.ts` and
  the attestation reader do not import the reader (a test checks). ARP's term ids are constants there
  (`ARP_TERMS`); `in context of` differs per chain and is matched by label.
- **`/gate` shows the decision live** (`src/app/gate/page.tsx`, `components/gate/GateLive.tsx`,
  `lib/gate-page.ts`, `lib/gate-page-data.ts`): `/gate?q=<address-or-id>&<the endpoint's policy params>`. First
  read on the server (`trustGateFor`), then `GET /api/v1/gate` every `GATE_PAGE_POLL_SECONDS` (12) with
  `X-AgentScore-Internal: 1` (not counted as an outside call). **A failed read is UNKNOWN with the read's error,
  never the answer from before** (`gateViewOf` / `gateViewDecision`; the component has one `setView`). The policy
  is always on the page in plain words (`gatePolicyWords`, the age rule included); the decision word, reason and
  summary are the gate's own. `/gate/og` is the link preview (no-store): decision, policy, data age. No price
  and no amount on the page (a test reads the sources). The live answer on `/docs` asks the gate about
  `LANDING_GATE_ADDRESS` (`getLandingGate`, `lib/landing-data.ts`) and links to this page.
- **The gate has its own words**: `trust-gate.ts`, `gate-any-id.ts`, `gate-route.ts`, `gate-docs.ts`, `gate-page.ts`
  and `gate-page-data.ts` never import `people-copy.ts` (a test checks). What a builder pastes (the MCP add command, the standing rule for a
  `CLAUDE.md`) lives in `src/lib/gate-docs.ts`, one source for `/llms.txt`, `SKILL.md` and `/docs`. A command
  goes in only after it was read on the tool's own documentation; one that could not be read is not printed.
- **Examples are captured, never typed**: `scripts/capture-gate-example.ts` (against a running server) writes
  `src/lib/gate-example.ts`; `scripts/write-skill-gate.ts` writes them into `SKILL.md`. Re-run both after a
  change to the answer. `npm run demo:install` asks the live gate about three packages (Etap 17, run B).

## The agent's door (Etap 19, run A)

- **Two policies, two questions** (`GATE_POLICIES`, `gate-docs.ts`; side by side on `/docs` and `/gate`): people (the default
  and everything before) answers "Do people say it works?"; **`policy=warnings`** (REST, batch body, MCP) answers "Does its
  registry warn about it?". It is decided in `warningsDecision` (`gate-facts.ts`) on registry facts only: `deny` on a
  placeholder, deprecated, archived or an advisory; `unknown` when it was not checked; else `allow`, whose
  reason always names a source that was read and never says "safe". **Not checked** = a source of one of those did not answer,
  no registry stands behind it (a website, an MCP URL, a Docker image, an agent: `NOTHING_CHECKED_REASON`), or the ask writes a
  version, a range or a tag the latest does not satisfy (`versionNamedIn`, `tool-command.ts`; beside the address, never part of it or of the atom). `unearned-allow.test.ts` fails on an allow with no source read. A 400 beside `minTier`, `minPeople`, `minPeopleITrust`; `maxPeopleAgainst`
  may go with it and a Disputed item is still `deny`. `trust-gate.ts` reads no registry: under this policy its own answer is
  `unknown` until the facts are beside it, so a surface that skipped them can never answer `allow`.
- **The default policy's decision never changes because of a warning; its reason names the first one** ("… Warning: Deprecated.
  npm says: …"), after every word it had (`gate-contract-17b.test.ts` allows exactly that).
- **What an agent has in its hand** (`src/lib/tool-command.ts`, pure; the map's own command reader): `npx -y @scope/name@latest`,
  `bunx`, `pnpm dlx`, `uvx`, `pipx run`, `docker run`, a whole `claude mcp add …` line, a scoped name = its npm page. Used by the
  gate (every door), `/check` and `/gate`. Nothing else of the line comes back or is repeated.
  A line that runs more than one command (`&&`, `||`, `;`, `|`, `&`, a new line; outside quotes) is `unknown` under every policy. In the browser `AskInput`
  (`components/shared`, the one field of `/check` and `/gate`) turns it into the address before the form is sent. It is asked about as the
  package, never as the repository our list names for it (`related` has that). A bare name that is no agent ("viem") stays
  `deny` and brings `candidates` (`origin` `npm` | `pypi`, `id` = the address to ask with). `map-never-counts.test.ts` lets the gate reach
  exactly `map-read.ts` and `package-seeds.ts`: both pure.
- **A name in the MCP registry is no website**: `io.github.owner/server`, `com.example/server` (`mcp-registry-name` in
  `item-address.ts`; the first label is a reversed domain, `tlds.ts`) derives no atom; the answer asks for its package, repository or
  server address. No such atom existed on either network on 2027-01-01. Run C resolves them.
- **`/docs` is the builder's page**: five steps (`Step`: the MCP server, the rules line, REST and the batch, the two policies, the
  fields), one server page, no tabs, rows for what comes later. Every command and meaning is `gate-docs.ts`; its own words are
  `DOCS_COPY`. The older eight tabs are `/archive/docs`; `MovedTabs` sends their anchors there.
- **Robots**: `/robots.txt`, `/sitemap.xml` (the pages, the seeds, what people spoke about: `src/lib/robots.ts`), `/openapi.json`
  (`src/lib/openapi.ts`, made of `API_V1_ENDPOINTS`, the MCP inputs and `gateAnswerSchema()`: a new route needs a line in `ABOUT`). Anything else
  under `/api` is a 404 as JSON (`app/api/[[...path]]`). `noindex` is a header from `src/lib/noindex.json` (the archive and the older
  sections it links to, the lab, admin), never a Disallow: a robot that may not open a page never reads its noindex.
- **`/agents/:id` is a server page**: the name and the people are in the first HTML (`checkCard`, the shared read, 4 s at most; not
  read = the older page, never "nobody"); the rest is `agent-detail-client.tsx`.
- The home headline's highlight is a gradient as tall as the capitals (`AccentBlock`, `story-parts.tsx`): a plain background is as tall as
  the font's box and covers the line above.

## From a post to a voice (Etap 20 A)

- **What a command installs is what is asked about** (`tool-command.ts`, `map-read.ts`): an alias (`lodash@npm:crossenv`) is the package it
  runs. Several packages in one command (`npx -p a -p b`, `uvx --with`) and a package given as a URL are `unknown` under
  `policy=warnings`; a tag other than latest (`@next`) is a version that was not checked, like an
  older exact one. In a config each package of one command is a row of its own, and a package from a URL is counted and said (`web`),
  never an address. Under the people policies the first package is answered about, as before.
- **"No warnings" is always about the latest version** (`noWarningsFrom`, `registry-facts.ts`): `facts.version` is the one the registries were
  asked about, `facts.versionNamed` the one the caller's command or a dependency list wrote (since A2 a range too, when the latest does not satisfy it).
  A named version that is not the latest gets its own sentence (`otherVersionLine`), on the card, the map's row, the config's row. The
  version stands beside the address (`versions` on a read tool, `v=` on `/check/<atom>`), never in it or in the atom. Out of a pasted text it
  never leaves the browser: `sentOf` drops it, `withVersions` puts it beside the answer.
- **The map says what the card says of the thing in its middle** (`registry` on `/api/map/address`, `middleSaid` in `map-address.ts`; drawn by
  `MiddleWarns`): the same read as the card, under the address that was typed, above the picture; not read is said. Not on the home page.
- **"Tools here are the packages it depends on."** (`MAP_TOOLS_ARE`) stands under the headline on `/` and on a repo's map.
- **An address we do not read says so**: another code host (`isOtherCodeHost`) gets `MAP_GITHUB_ONLY`; a bare name of an example repo
  (`exampleNamed`, over `HOME_MAPS`) is offered first; an empty field answers `TYPE_AN_ADDRESS`.
- **The wallet dialog says this is a test**: `WHAT_IS_TTRUST` (the same constant as /how), the faucet, and "What does it cost?".
- **A dialog and the keyboard**: `useDialogFocus(box, onClose, active)` (`src/hooks/use-dialog-focus.ts`): focus goes in, Tab stays in, Escape closes the
  top one, focus returns to what opened it. Used by the wallet dialog, Report a bug and the search; a new dialog uses it too. The shots
  press the keys (`keysStayIn`, `tests/e2e/voice-shots.ts`).
- **A checked config's "Its card" opens in a new tab**: the list is only on the page (nothing of it is kept), so the page is not left.
- **Bug reports are in Upstash** (`feedback-store.ts`; Vercel's functions cannot write to the app's folder): each with its own expiry of 12 months,
  at most `FEEDBACK_MAX`, a limited length, never an IP address. No store: `GET /api/feedback/status` says so before a person writes, and the
  form links to GitHub's issues. The wallet's address goes with a report only when ticked. **Names of repositories whose README shows a map
  leave 12 months after they were last seen** (`readmeStoreOn`, `map-asks.ts`).

## What was not checked is never silent (Etap 20 A2)

- **The rule: no `allow` and no "no warnings" while a package, a command or a version in the input was not checked.** Every door reads with
  the same files: `shell-line.ts` (a line's words and commands), `map-read.ts` (a config), `tool-command.ts` (one ask), `version-written.ts`
  (versions). Tests: `unearned-allow.test.ts` (REST, batch, MCP, /gate), `etap-20a2.test.ts` (the config check and the box, over every pair of entries).
- **A command inside another makes the line several commands**, whatever it runs (`runsInside`: `$(`, `<(`, `>(`, `=(`, a backtick, in quotes or not;
  `docker run -v $(pwd):/data …` too).
- **What is written after a name is kept as written** (`1.0`, `^1`, `<1.5`, `next`; a git ref; an image's tag) and compared by
  `notTheLatest(address, written, latest)`: npm's ranges and PEP 440. What cannot be told is not satisfied. npm reads `^0.0.1` as 0.0.1 alone.
  `version-written.test.ts` compares the npm side with the `semver` package. Two entries with two versions of one package: both are kept (`versionsTogether`).
  A form asks with the version's page (`pageToAsk`: `…/v/^1.0.0`, `…/releases/tag/v1`), so it is never lost on the way.
- **A config entry not read in full is a row by its own name** (`ReadTools.unread`, `NotRead.tsx`, the list's `config-row-not-read`), above the clean ones and
  under the warnings; nothing of it is looked up. The name is the person's text: on their screen only, in no request (a test and the shots look for it).
  `own` is only a file of their machine (`runsOwnFile`, `onOwnMachine`): `bash -c`, `node -e`, `uv run --with`, `/usr/bin/env` are not that.
- **The list's sentence** is `CONFIG_CHECK.summary(checked, warned, notChecked)` from `countsOf`: "No registry warns about any of them" only with
  nothing left unchecked, else "2 checked, no warnings. 1 not checked."
- `mcp-remote` is a package that runs beside the server it leads to, so it is a question of its own.

## REST API (`/api/v1`)

Index: `GET /api/v1` — lists all routes with descriptions (`API_V1_ENDPOINTS` in `src/lib/api-endpoints.ts`; the
newest is `POST /api/v1/gate/batch`, Etap 17 run B).

## The owner's setup page (Etap 12c)

- **`/admin/setup`** (behind `AdminGuard`, in the Admin nav): what is configured on this deployment, read when
  the page opens. The age of the `/api/v1/stats` data (over 15 minutes: "No pinger seems to be running", with
  the two URLs and the interval of `docs/OPS.md`), Upstash (one `PING`), which pin variable is set (its name),
  the WalletConnect project id. Words and rules: `src/lib/admin-setup.ts` (pure); reads: `admin-setup-data.ts`;
  routes: `GET /api/admin/setup`, `POST /api/admin/setup/test-pin` (app routes, not `/api/v1`).
- **No secret value in an answer, ever**: a state, and for pinning the variable's name. `AdminGuard` is a
  wallet check in the browser, so the routes answer anyone (a test puts marked values in and looks for them).
- **A failed check is "couldn't check"**, never "ok" and never "not set".
- **"Test pinning"** pins the document of the first seed item that has no atom and compares the URI with the
  derived one: match, mismatch or the error. No transaction, no atom. The line names the method that pinned it
  (`PIN_METHOD_WORDS`); a failure lists each request's HTTP status, never its body.

## A render error stays where it happened (Etap 12e)

- **The pages' one error boundary is `components/shared/ErrorBoundary.tsx`** (in `app/layout.tsx`). There is no
  `app/error.tsx`: Next's own boundary would catch first and it gets no component stack. The class boundary logs
  the message, the stack and the component stack with `console.error` (kept in production builds), and draws
  `CrashScreen`: the friendly text and the two buttons, and under them, small, what was caught
  (`src/lib/crash-report.ts`: message, page path without its query, time, build, components, script positions,
  `ref`). In production too: a screenshot of the screen is enough to find the cause. Going to another page clears it.
  `NEXT_PUBLIC_BUILD_SHA` (`next.config.js`, from Vercel's `VERCEL_GIT_COMMIT_SHA`) is the build on that screen.
- **A block has its own boundary** (`components/shared/BlockBoundary.tsx`): `YourTrust`, `BackingLines`,
  `AttestButton` (each export is the boundary around its `…Block`), and the `/agents` modal. A block that throws
  while it draws is replaced by "Couldn't read … right now." with "Try again" and the `ref`; the rest of the page
  is drawn. Never an empty record, never a number in its place. The modal's fallback has Close: the list under it
  is never left locked.
- **JSX written inline is the parent's render.** A boundary placed in a component's own `return` does not catch
  an error in that JSX's expressions. `<DrawInside>{() => <…/>}</DrawInside>` draws it under the boundary (the
  `/agents` modal does this). No hook inside the function.
- **`Tripwire`** (same file) throws inside a named boundary when the harness asks
  (`window.__agentscoreTripwire` + the `agentscore:tripwire` event). Development builds only; in a production build
  it is a component that draws nothing. Trip it on a page that is already interactive: an error while React
  attaches to the server's HTML at the root can leave React stopped with no boundary drawn (`next dev`:
  "Unknown root exit status").
- **`livePositions` drops a row with no `term_id`** as well as one with no `account_id`: callers read both.
- The crash that started this (iPhone Safari, WalletConnect, 2026-12-13) was not reproduced: `docs/BACKLOG.md`.

## Backlog

What is known and not built: `docs/BACKLOG.md`, one line each with its source. Read it before proposing a new
surface; delete a line in the pull request that builds it.

## When in doubt

1. Search the codebase for similar patterns before inventing new ones
2. `npm run type-check` — zero errors = safe to ship
3. Tests pass = ship. Tests fail = stop and fix.
