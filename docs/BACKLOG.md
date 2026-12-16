# Backlog

What is known and not built, so nothing is forgotten. One line each, with where it comes from.
Nothing here is scheduled: an item starts only if it raises the North Star (`CLAUDE.md`, top).
When an item is built, delete its line in the same pull request.

## Product

- `/api/v1/agents` and MCP `search_agents` list only the 8 native agents; tools and ERC-8004 agents
  are not searchable by name. (Etap 12c brief, the owner's report)
- "People you trust" is a list the caller passes (`trustedWallets`); deriving it from the caller's
  own Intuition graph, as the recon found possible. (PR #46, "Later it could be filled from the
  caller's own follows, if the owner wants that")
- The rest of the person's profile: `/profile/[address]` shows what they said, with dates, "redeemed on"
  and "This is a record, not a rank." (Etap 14). Not built: "How it held up" (how often 2 or more others
  later said the same, or the opposite), the `Known:` line (distinct wallets that said something about
  this person), the place on each line ("2nd of 4"), `/evaluators` as a list of people, and
  `stats.peopleWithRecord`. (`docs/NEW_CORE_PLAN.md` §9 Etap 14, points 1 to 3, 6 and 7)
- Trust contexts, what waits after Etap 14e (proposal A is built): child contexts counted once per parent
  (proposal B), Marketing as a thirteenth context, hiding Agriculture and Energy from the picker, on-chain parent
  links, meeting Sofia's contexts on mainnet, splitting media out of Design. Each with its threshold in
  `docs/TRUST_CONTEXTS_V2.md` §4; `oasf-domain-map.ts` still maps what agents declare onto the first eight only.
- Personal lists (a person's own list of what they use, as Intuition lists: `(thing, has tag, <list atom>)`).
  Out of scope in Etap 14c; the triple shape is in its PR.
- AgentScore's own registered agents have no source that says what they do, so their category is "No category
  declared". Reading their declared topics (the older "is skilled in" objects) would need the owner's yes:
  those are free text, never mapped so far. (Etap 14c)
- The gate examples in `SKILL.md` and `/docs` were captured before Etap 14c and do not show `kind`, `category`,
  `categoryStatus`. Re-capture them (`scripts/capture-gate-example.ts`, then `scripts/write-skill-gate.ts`) against
  a server that can read GitHub. (Etap 14c)
- Etap 15: sybil v1, tier thresholds at scale, the curve-2 exit dynamics, the mainnet decision.
  (`docs/NEW_CORE_PLAN.md` §9 Etap 15)
- The North Star counts listed agents only (`agentsEstablished + agentsVerified`); the tools' counts
  are beside it as `itemsEstablished` / `itemsVerified`. Whether the North Star itself takes tools in
  is the owner's call. (PR #44, PR #47)
- A PWA manifest check, if people ask for an installable app. (Etap 12c brief)
- Frozen backing screens (skill positions, claims) still say stake / buy / sell and value a position
  as shares × price. (PR #43, "outside this etap"; the sections are on `/archive` since PR #49)
- `/skills`, `/register` and `/leaderboard` are temporary redirects (307). Make them permanent or
  remove the old routes once nothing links to them. (PR #49, `next.config.js`)

- The crash of 2026-12-13 (production, iPhone Safari, wallet 0xd04D…96a1 through WalletConnect, the "Trust" tab:
  the error screen) has no known cause. Not reproduced with that wallet or the owner's, presented read-only, on
  `/agents`, `/check` and the agent modal: Chromium on `next dev` and on the production deployment, WebKitGTK 2.52
  on the production deployment, and 64 cases of a failed or odd answer (16 kinds, from the RPC, the indexer and the app's API, on 4 pages). Not
  tried, because the sandbox has neither: Safari on iOS, and a real WalletConnect session. The next crash prints
  its message, components and script positions on the error screen and in the console: send that screenshot.
  (Etap 12e)
- The harness has no WebKit project and no WalletConnect connector: every wallet shot is Chromium with an injected
  wallet. (Etap 12e)
- Not a gap, a decision: the evaluator tiers on `/docs` stay blue (Scout) and purple (Analyst), as they are (Archive).
  The owner decided this on 2026-12-13; the other four decisions of the Etap 12f list were built in Etap 12g.
- The Established tier chip is green (`#22c55e`, `AGENT_TIER_DISPLAY.trusted`), so Trust and Against are not the only
  green on agent surfaces. The owner kept it green on 2026-12-13, outside Etap 12g; the harness's side-colour check
  skips tier chips (`data-tier-chip`). (Etap 12g)

## Docs for builders

- The Cursor command, once verified. Today the docs print one sentence and no command
  (`src/lib/gate-docs.ts`). On 2026-12-12 `cursor.com/docs/context/mcp` and `docs.cursor.com`
  redirected to `docs.grok.com`, a page that describes "Grok Build" and never names Cursor, so
  nothing was taken from it. (PR #46, PR #47, PR #52)

## For the owner, outside the repository

- Whatever `/admin/setup` shows as not set on production: the outside pinger (`docs/OPS.md`),
  Upstash, one pin variable, the WalletConnect project id. (PR #44: "Needs the owner before a new
  item can be created on production"; PR #52)
- `GITHUB_TOKEN` in Vercel, for the GitHub existence check's rate limit. That check has never run
  live from the build sandbox; it is unit-tested. (PR #44)
- The first live Against, signed by the owner. The owner's wallet cannot make it where it already
  trusts (Luda, the ARP repository, Captain Dackie). (PR #48)
- Delete the 52 merged remote branches. The list is in PR #51; the Etap 12c session re-checked that
  each is fully merged into `main` and was not allowed to delete branches. Keep `main`,
  `cursor/development-environment-setup-ccd1`, `probe/region-fra1`, `probe/region-iad1`. (PR #51, PR #52)
- A lawyer reads the "Your early Trust" screen and the P7 wording before mainnet.
  (`docs/NEW_CORE_PLAN.md` §9 Etap 15 point 5)

## Repository

- `npm run lint` fails on `main` and is non-blocking in CI ("tighten once the warning backlog is
  cleared"). (PR #43, `.github/workflows/ci.yml`)
- `docs/REPO_MAP.md` still says "Next.js 14.2.0"; `package.json` has 14.2.35. (PR #51)
- `/admin/setup`'s two routes answer anyone who calls them, because `AdminGuard` is a wallet check in
  the browser. They carry no secret value. If a setup answer ever needs one, it needs a signed
  request first. (PR #52)
- Testnet's MultiVault got a new implementation on 2026-12-15 at 21:17 UTC (block 9969963, proxy
  `0x2Ece…AB91`: `0x7b32…2f94` → `0x54a3…f76f`). It now takes a first deposit on a counter-triple as it
  is, so the first Against on an existing statement is 1 signature where it was 3 (`open_side`). The app
  reads the plan from the contract and shows the right one; nothing was changed for it. Not looked at:
  whether a new item's first Against (`create_statement`, 4 signatures) can now be shorter, what else the
  new implementation changed, and whether mainnet has it. `scripts/simulate-first-against.ts` documents
  case B, which no longer happens on testnet. (PR #64, found by the harness)
- **Against cannot be signed on testnet since 2026-12-15 23:42 UTC** (block 9974186): the MultiVault's settings
  changed, `minDeposit` 0.001 → 0.01 tTRUST, and creating an atom or a triple 0.001 → 0.1 tTRUST each. Our
  `OPENING_DEPOSIT_WEI` (0.001) is now under the minimum (`MultiVault_DepositBelowMinimumDeposit`), the Against
  plan cannot be read, and the dialog says "Couldn't read which side you are on right now, so nothing was
  signed." (it fails closed; nothing is lost). Trust still works and prints the new costs as read: the first
  Trust on a new tool is now 0.246 tTRUST in all for 0.04 behind it. To decide: the opening deposit read from
  the contract's `minDeposit`, and whether 0.2 tTRUST to put a tool on the list is acceptable. The harness's
  `against-dialog-first` and `against-dialog-new-item` fail until then. (PR #64, found by the harness)
- MCP `outputSchema` on `should_i_trust` itself (the twelve-tool server): not added, because it is part of
  tools/list and every session would carry it. The schema is at `/api/mcp-gate/schema`. (PR #64)
