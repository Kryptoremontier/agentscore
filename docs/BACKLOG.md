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
- `GITHUB_TOKEN` in Vercel, for the map's reads (`/admin/setup` says whether it is set) and the GitHub existence check's rate limit. That check has never run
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
  reads the plan from the contract and shows the right one. Since Etap 14g a new statement is created with
  nothing on it (2 signatures, 3 with a new tool's atom); the opening deposit is kept for a contract that refuses.
  Not looked at: what else the new implementation changed. Mainnet answers the same three minimums (read
  2026-12-16), its Against paths were not simulated. (PR #64, found by the harness; Etap 14g)
- The contract's minimum deposit (0.01 tTRUST since 2026-12-15 23:42 UTC) now equals the dust floor's deposit, so
  the floor filters no new deposit. Left as it is on the owner's word; whether the floor should follow the
  contract's minimum (or stand above it) is his to decide. (Etap 14g)
- The seed atoms: `/admin/setup` has "Create the missing seed atoms" (option B of `docs/CREATION_COST.md`,
  Etap 14h). It was built and simulated, never signed: the 19 atoms exist once the owner signs it there
  (1.900000000019 tTRUST, one signature). Until then the first person on those tools still pays for the atom.
- "First 100" is one mark per wallet, and a wallet is not a person: somebody with a hundred wallets could take
  a hundred marks. No sybil defence was built with the mark; it stays for Etap 15. The mark counts for nothing
  (no count, tier, decision or order reads it), so today it buys nothing but the chip. (Etap 14h, the owner's brief)
- "On the way to First 100 · counts from <date>" is covered by unit tests only: no wallet on testnet is inside
  its first 7 days, so there is no real picture of it. (Etap 14h)
- 0.002150000002975 tTRUST sits in the FeeProxy contract: what 86 transactions sent above the contract's own
  answer before Etap 14i (six wallets, 0.0018 of it the owner's; the list is in `docs/CREATION_COST.md`). The
  proxy's bytecode shows no function that takes a balance out, so nothing was built to return it; whether to
  make the six wallets whole another way is the owner's call. (Etap 14i, from chain data)
- `/admin/setup`'s "last values seen" are in Upstash when it is connected (Etap 14h); the routes still answer
  anyone, so writing "seen" asks for the admin wallet's signature. Nothing else on the page is signed.
- MCP `outputSchema` on `should_i_trust` itself (the twelve-tool server): not added, because it is part of
  tools/list and every session would carry it. The schema is at `/api/mcp-gate/schema`. (PR #64)
- The map gives an MCP server its host (`mcp.x.dev`), because a config's URL path may hold a secret, while
  `/check?q=https://mcp.x.dev/mcp` keeps the path. For a server not on our list these are two atoms. A listed server is
  one in both (`package-seeds.ts`). Which of the two an unlisted server should be is the owner's to decide. (Etap 16)
- Packages that are a listed tool under a name we could not prove: `@x402/*` names `x402-foundation/x402` (the list has
  `coinbase/x402`), `opencode-ai` names no repository. They stand on the map as themselves. (Etap 16)
- `intuition-box/ARP` keeps an MCP config under `packaging/claude/arp/`, outside the folders the map reads (the main
  one, `apps`, `packages`, `services`). (Etap 16)
- What an MCP server runs on is not public, and nobody can say it in the app: the map offers "Know its repo? Enter that."
  and keeps no link between the two. (Etap 16)
- A repo that declares no workspaces and keeps its packages in folders of its own (`run-llama/llama_index`:
  `llama-index-core/`, `llama-index-integrations/…`) is read as its main folder only, and the page says how many folders
  were not read. Three of the four packages its main `pyproject.toml` names are its makers' own, which the map cannot
  know without reading those folders. Looking into every folder of the main folder is not built. (Etap 17, run A)
- A workspace exclusion (`!apps/docs` in pnpm-workspace.yaml) is not followed: the folder is still read with its
  siblings. Rust and Go project files are named as not read; reading them is not built. (Etap 17, run A)
- The home page's headline keeps "X runs on N tools" for the main folder's number, with a small line under the picture
  that says which part it counts. Whether the headline itself should change is the owner's to decide. (Etap 17, run A)
- A ticked address from a pasted config is passed on to npm, PyPI, GitHub and OSV since run B (the config check needs
  the registry's answer, and the sentence beside the ticks says so). Run A's rule (only an address on our list is passed
  on) is one switch away, `PASTED_ASKS_REGISTRIES`; with it off the config check would show warnings for listed tools
  only. The owner's to decide. (Etap 17, run B)
- A repository is confirmed by ONE file of it (the folder npm names, else the root). A package published from a folder
  its registry entry does not name, in a repo whose root is private and declares no workspaces (typescript), reads
  "whether that repository names it back is not known": no warning, no `related`. Reading more of the repo to settle
  it is not built. (Etap 17, run B)
- `related` on a repository's answer (its package) needs GitHub's API to have answered; when it has not, `related`
  is null and GitHub is in `facts.unread`. (Etap 17, run B)
- Registry facts cover npm, PyPI and GitHub. A Docker image, a crates.io or Go module address has `facts.status:
  "none"`; so has an MCP server URL and a website. (Etap 17, run B)
- Advisories are OSV's for the LATEST version only: a config that pins an older version is not checked against that
  version (the paste reader keeps no version). (Etap 17, run B)
- PyPI gives no deprecation message; a project marked "Development Status :: 7 - Inactive" is not read as deprecated.
  Only a yanked latest release is. (Etap 17, run B)
- The config check's three counters (`/admin/setup`) need Upstash; "said something after a check" is counted per
  browser session, so one person in two browsers is two. (Etap 17, run B)
- The live gate example on `/docs` (`landing-data.ts`) still reads people only (`trustGateFor`): no registry block in
  it. (Etap 17, run B)
- The README picture needs the snapshot store (Upstash) to outlive a server process: a deployment without it (a
  preview) answers "Not on the map yet" until that process has read the repo's map. (Etap 16, run 2)
- "READMEs that show a map" counts the repos GitHub's image proxy asked a picture for. A README on GitLab, npm or a
  website is not counted, and anyone can send that proxy's name: it is a number for the owner, not a measurement. (Etap 16, run 2)
- A list link holds addresses only. A list with its maker's name (`&by=`) and a title are run 3's, not built. (Etap 16, run 2)
- "What we share" compares two things. Three or more on one picture was not asked for and is not built. (Etap 16, run 2)
- Which apps keep the text beside a picture is each app's own choice: the phone's sheet hands over both, and an app may drop
  one. Not measured per app. A link preview that X has already drawn for a map stays as it was until X asks again. (Sharing a map, 2026-12-30)
- A link to a map opened from a pair, a list, the whole map or a pasted text does not say where it began: only repos and
  packages are in `from=`. The person's own Back knows it. (The map from the inside, 2026-12-30)
- A command or a config can point npm or PyPI at another registry through its environment (`npm_config_registry`, `UV_INDEX_URL`).
  We ask the public registries and do not say so; a flag (`--registry`) is already "not read". (Etap 20 A2)
- Checking the very version a command asks for, instead of saying that it was not checked. (Etap 20 A)
