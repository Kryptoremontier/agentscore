<p align="center">
  <img src="https://github.com/Kryptoremontier/agentscore/blob/main/public/images/brand/gold/og-image.png" alt="AgentScore" width="120" />
</p>

<h1 align="center">AgentScore</h1>

<p align="center">
  <strong>Check before you use. See who trusts an AI agent or a tool, and who is against it.</strong>
</p>

<p align="center">
  Built on <a href="https://intuition.systems">Intuition Protocol</a> · Live on Intuition Testnet
</p>

<p align="center">
  <a href="https://agentscore-gilt.vercel.app">
    <img src="https://img.shields.io/badge/Live%20App-Visit%20Site-C8963C?style=for-the-badge" alt="Live App" />
  </a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-0.1.0-C8963C?style=flat-square" alt="Version" />
  <img src="https://img.shields.io/badge/license-BUSL--1.1-C8963C?style=flat-square" alt="License" />
  <img src="https://img.shields.io/badge/built%20on-Intuition%20Protocol-8A63D2?style=flat-square" alt="Built on Intuition" />
  <img src="https://img.shields.io/badge/network-Intuition%20Testnet-blue?style=flat-square" alt="Network" />
</p>

<p align="center">
  <a href="https://agentscore-gilt.vercel.app/map?q=github.com/Kryptoremontier/agentscore">
    <img src="https://agentscore-gilt.vercel.app/map/Kryptoremontier/agentscore.svg" alt="What agentscore runs on" width="760" />
  </a>
</p>

---

## What it is

AgentScore is the place where, before you use an AI agent or an MCP tool, you see what the people
who used it say: by name, in which trust context, and how old the data is. After you have used it,
you say yourself whether it worked.

It is for the developer about to paste `claude mcp add …` from somebody else's README, for the
builder of a tool who wants proof that it works for someone, and for the agent that asks before it
installs, calls or pays for anything.

**The score is people: how many trust it, how many are against it, and for what.**

- Anything with an address can be checked: a GitHub repository, an npm or PyPI package, an MCP
  server URL, a website, an agent.
- A statement has two sides: `Trust` ("it worked for me") and `Against` ("it didn't work for me").
- People count, never capital. One wallet can never lift an item on its own, or make it Disputed.
- A read that fails is not data: the gate answers `unknown`, and `unknown` means do not proceed.

The plan behind the current product is [`docs/NEW_CORE_PLAN.md`](docs/NEW_CORE_PLAN.md) (§1, in
Polish); the thesis is [`docs/AGENTSCORE_CORE_THESIS.md`](docs/AGENTSCORE_CORE_THESIS.md).

## Check an address

In the browser, open `/check` with the address:

```
https://agentscore-gilt.vercel.app/check?q=github.com/owner/repo
```

From a terminal, ask the gate. The answer is `allow`, `deny` or `unknown`, with the reason, the
people behind it and the age of the data:

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/gate?q=github.com/owner/repo&minPeople=1"
```

To watch a decision live, read again every 12 seconds:
[`/gate?q=github.com/intuition-box/ARP&minPeople=1`](https://agentscore-gilt.vercel.app/gate?q=github.com/intuition-box/ARP&minPeople=1)

A badge for your own README: `GET /badge/github.com%2Fowner%2Frepo.svg`.

The address you type is never fetched. If nobody has said anything about it yet, the answer is
`deny` with `signal: "none"`. That says nothing about its safety: most tools are simply new here.

The answer also carries what the registries say (`facts`, `warnings`): npm or PyPI marks it deprecated, npm keeps
the name with a security placeholder, GitHub marks the repository archived, OSV lists a known advisory for the
latest version, or the repository a package points to does not name it back. They are a registry's facts and
never people. A security placeholder is `deny` under every policy; `denyOn=deprecated,archived,advisory` makes
any of the others your own rule. No warning is not safety: it only means these sources flagged nothing.

## Check your agent's config before you turn it on

Paste `.mcp.json` on [/check](https://agentscore-gilt.vercel.app/check#config). It is read in your browser; you
see the addresses found, each with a tick, and only the ticked ones leave the page. The answer is one list, worst
first: what each server's registry warns about, then who has used it. An agent asks the same in one call:

```bash
curl -s -X POST "https://agentscore-gilt.vercel.app/api/v1/gate/batch" -H "content-type: application/json" -d '{"addresses":["npmjs.com/package/@playwright/mcp","npmjs.com/package/crossenv"],"denyOn":["deprecated"]}'
```

## See what a repo runs on

[`/map?q=github.com/owner/repo`](https://agentscore-gilt.vercel.app/map) puts one address in the middle and
what it runs on around it. A tool is lit when somebody has said if it works. A public repo's `.mcp.json`,
`package.json`, `requirements.txt` and `pyproject.toml` are read, never run; a package is read from npm or PyPI.
A config you paste is read in your browser, and reading it sends nothing: you see the addresses found in it, each
with a tick, and only the ones you leave ticked go on, to AgentScore, which asks npm, PyPI, GitHub and OSV about them.

## Make your agent ask first

AgentScore answers one decision: whether to add or call a tool or an agent. It has no market data and no signals.

Add the one-tool MCP server to Claude Code. It has one tool, `should_i_trust`, read-only: it signs
nothing and writes nothing, and its whole tool list is under 1,500 characters.

```bash
claude mcp add --transport http agentscore https://agentscore-gilt.vercel.app/api/mcp-gate/mcp
```

Check it with:

```bash
claude mcp get agentscore
```

Or give the same server to everyone who opens your repository, with a `.mcp.json` at its root:

```json
{
  "mcpServers": {
    "agentscore": {
      "type": "http",
      "url": "https://agentscore-gilt.vercel.app/api/mcp-gate/mcp"
    }
  }
}
```

Cursor: add a remote MCP server with the URL above, as Cursor's MCP documentation describes.

The rule is yours, not ours: nothing in the server tells your agent to ask. Put one line in your own
`CLAUDE.md`, `AGENTS.md` or rules file:

```markdown
Before adding an MCP server, skill or plugin, ask agentscore should_i_trust and show me the answer.
```

A second line for the same file, for afterwards: `sayUrl` is in every answer of the gate, and it opens the
page where you say whether it worked.

```markdown
At the end of a session in which an MCP server, skill or plugin did real work, show me its AgentScore sayUrl once, so I can say whether it worked.
```

For a cron or a script, the same answer over REST costs no context at all: no MCP server, one line.

```bash
curl -s "https://agentscore-gilt.vercel.app/api/v1/gate?q=github.com/owner/repo"
```

Nobody has spoken about most tools yet, so the default answer is mostly `deny`. For a rule that only asks whether
a registry warns about a tool, add `policy=warnings`. It asks for no people, and it takes the command your agent
has in hand:

```bash
curl -sG "https://agentscore-gilt.vercel.app/api/v1/gate" -d policy=warnings --data-urlencode "q=npx -y @playwright/mcp@latest"
```

It is `deny` on a security placeholder, a deprecated package, an archived repository or a known advisory, and `unknown`
when a registry could not be read. No warning is not safety: it only means these sources flagged nothing.

The server with every tool (the same `should_i_trust`, and the registry's reads: search, compare,
statistics, timelines) is still at its old address. Its tool list is about ten times longer, and an
agent carries it in every session:

```bash
claude mcp add --transport http agentscore-all https://agentscore-gilt.vercel.app/api/mcp/mcp
```

A longer version of the rule, if you want your agent to treat each answer the same way every time:

```markdown
## Ask AgentScore first

Before you add an MCP server, a skill or a plugin, and before you call or pay a tool or an agent
you have not used in this project, call `should_i_trust` with its address
(for example `github.com/owner/repo`, `npmjs.com/package/name` or the MCP server's URL).

- `allow`: go on.
- `deny`: stop and tell me the `summary`.
  `signal: "none"` means that nobody has spoken about it yet, which says nothing about its safety. Ask me whether to go on.
- `unknown`: the answer could not be read. Do not go on because of it; ask again or ask me.
- Whatever the decision: if `warnings` is not empty, show me every line of it before you go on.
  No warning is not safety: it only means these sources flagged nothing.
- Whatever the decision: if `signal` is `"disputed"`, `"mixed"` or `"against"`, tell me who is against it
  (the `people` with `side: "against"`) before you go on.

After a session in which you used the tool, give me its `sayUrl`, so I can say that it worked
for me under my own name.
```

The commands and the rule are copied from [`src/lib/gate-docs.ts`](src/lib/gate-docs.ts), the one
source for `/llms.txt`, [`SKILL.md`](SKILL.md) and `/docs`.

## Documentation

Everything else is on **[/docs](https://agentscore-gilt.vercel.app/docs)**; the gate, its policy
parameters and the block above are at
[/docs#ask-first](https://agentscore-gilt.vercel.app/docs#ask-first).

For agents and their builders:

| What | Where |
|------|-------|
| Quick start for LLMs | [`/llms.txt`](https://agentscore-gilt.vercel.app/llms.txt) |
| AgentScore as a skill | [`/skill.md`](https://agentscore-gilt.vercel.app/skill.md), the same text as [`SKILL.md`](SKILL.md) |
| MCP server, one tool (`should_i_trust`) | `https://agentscore-gilt.vercel.app/api/mcp-gate/mcp` |
| MCP server, every tool (12) | `https://agentscore-gilt.vercel.app/api/mcp/mcp` |
| Every field of a gate answer | [/docs#gate-answer](https://agentscore-gilt.vercel.app/docs#gate-answer), as a JSON Schema at `https://agentscore-gilt.vercel.app/api/mcp-gate/schema` |
| REST API | `https://agentscore-gilt.vercel.app/api/v1` (the index lists every route), as OpenAPI at [`/openapi.json`](https://agentscore-gilt.vercel.app/openapi.json) |
| A gate client to paste | [`examples/trust-gate.ts`](examples/trust-gate.ts) |
| Working on this codebase | [`CLAUDE.md`](CLAUDE.md) |

## How the tier is decided

### Agent Tiers

A tier comes only from people: distinct people who count for a trust context (past the
0.01 tTRUST dust floor, after 7 days) and the tTRUST they put in. The same rule decides for items.
Screens read Unverified · Established · Verified; the API says `unverified` · `trusted` · `verified`.

| Tier | Distinct people who count | tTRUST put in |
|------|---------------------------|---------------|
| **Verified** | ≥ 3 | ≥ 0.1 |
| **Established** (`trusted`) | ≥ 2 | ≥ 0.05 |
| **Unverified** | otherwise | n/a |

**Disputed**: at least 2 people against who count, at least 0.05 tTRUST behind them, and at least
one in three of everyone who counts. A Disputed item is never Established or Verified.

Capital on an item's own vault is *backing*. It stays in the API as `score` (with
`score.kind: "backing"`) and never changes the tier, the ranking or the gate. The full document is
[`docs/TRUST_SCORING.md`](docs/TRUST_SCORING.md).

### Vault Tiers (skills, claims, IntuForge projects)

Skills, claims and IntuForge projects keep the older stake-based ladder (`calculateTier` in
`src/lib/trust-tiers.ts`): Unverified, Sandbox, Trusted, Verified. It is not an agent tier, and
those sections are frozen on [`/archive`](https://agentscore-gilt.vercel.app/archive).

## Run it locally

CI runs on Node.js 24 with `npm ci`.

```bash
git clone https://github.com/Kryptoremontier/agentscore.git
cd agentscore
npm ci
cp .env.example .env.local
npm run dev
```

`.env.example` explains each variable; the two you need first are `NEXT_PUBLIC_WC_PROJECT_ID`
and `NEXT_PUBLIC_NETWORK=testnet`.

```bash
npm run dev            # dev server on port 3000
npm run type-check     # TypeScript, no build
npm test               # unit tests (vitest)
npm run build          # production build
npm run demo:gate      # the gate decides between two real testnet agents; nothing is paid or sent
npm run demo:install   # asks the live gate about three npm packages: a security placeholder, an archived server, one with no warning
```

Stack: Next.js 14.2.35 (App Router), React 18, TypeScript, Tailwind CSS, wagmi v2 + viem,
Intuition's GraphQL indexer and MultiVault contract, `mcp-handler` for the MCP server.
Deployed on Vercel.

Writes (a new atom, a new triple, a deposit) go through the AgentScore FeeProxy,
[`0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41`](https://testnet.explorer.intuition.systems/address/0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41);
its fee is read from the contract. Redeem goes straight to Intuition's MultiVault, with no fee.

What changed and when: [`CHANGELOG.md`](CHANGELOG.md).

## Contributing

Contributions are welcome under the project's [BUSL 1.1 License](LICENSE). See
[`CONTRIBUTING.md`](CONTRIBUTING.md).

By submitting a pull request, you agree that your contribution will be
licensed under the same terms as the rest of the project.

## License

AgentScore is licensed under the **[Business Source License 1.1](LICENSE)** (BUSL 1.1).

- **You CAN:** read the source, fork, modify, contribute, run for non-production use,
  use for personal projects, integrate via API/MCP, build educational tools.
- **You CANNOT:** offer a hosted commercial service that competes with AgentScore
  using this code (until 2030-05-05).
- **On 2030-05-05** the license automatically converts to MIT.

For commercial licensing inquiries before the Change Date, open an issue on the
project repository.

## Links

| Resource | URL |
|----------|-----|
| Live app | [agentscore-gilt.vercel.app](https://agentscore-gilt.vercel.app) |
| Documentation | [/docs](https://agentscore-gilt.vercel.app/docs) |
| Twitter/X | [@AgentScoreApp](https://x.com/AgentScoreApp) |
| Intuition Protocol | [intuition.systems](https://intuition.systems) |
| ARP, what agents report | [arp.intuition.box](https://arp.intuition.box) |

---

<p align="center">
  <sub>Powered by <a href="https://intuition.systems">Intuition Protocol</a> · Testnet Alpha · © 2026 AgentScore</sub>
</p>
