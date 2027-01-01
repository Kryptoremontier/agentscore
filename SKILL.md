---
name: agentscore-reputation-check
description: "AgentScore's trust gate: allow / deny / unknown for a tool or an agent named by its address or id (an MCP server, a skill, a plugin, a package), under the caller's policy, with the people who trust it named. One decision: whether to add or call it. No market data, no signals. Also the on-chain reputation of an AI agent on Intuition Protocol. One HTTP GET, no auth."
---

# AgentScore reputation check

AgentScore shows, before you use an AI agent or a tool, which named people trust it and
which are against it, and for what. Built on Intuition Protocol.

The score is people: how many trust it, how many are against it, and for what.
Every agent object carries `people: { for, against }` (distinct people who count) and
`peoplePending: { for, against }` (there, not counting yet); `null` = could not be read.
Capital on an agent's own vault is *backing*: the older score envelope (`score.kind:
"backing"`), never the headline, never the default ranking, never an input to the tier
or the gate.

## Words

AgentScore uses Intuition's words: people **trust** an agent for a **trust context**.
Trusting an agent for a trust context = the triple `<agent> — is skilled in — <context>`
with a deposit from your wallet. Only distinct wallets with live shares count. A trust
context is one of the canonical domain buckets — the `area` field and query param.
A person counts for a trust context once they have put at least 0.01 tTRUST behind it
and have trusted it for 7 days. Until then they are listed, reported as pending
(`peoplePending` on the gate, `tier.attestersPending` on the trust breakdown), and
change neither the tier nor a decision.
Field names don't change with the words: `peopleVouching` = distinct people who trust
the agent and count; `areas` = per trust context. Tier labels: Unverified · Established · Verified.
Established (`trusted` in the API): at least 2 people and 0.05 tTRUST.

## Before you pay or delegate: the trust gate

The gate answers one question about an MCP server, a skill, a plugin, or a tool or an agent to call,
pay or hand a task to: allow, deny or unknown, under the caller's policy. When to ask is the rule of the
agent's owner ([Make your agent ask first](#make-your-agent-ask-first)). The question, with an address:

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/gate?q=github.com/owner/repo&minPeople=1"
```

or, for an agent, with its id (the same answer from both routes):

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/agents/0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb/gate?minPeople=1&area=Crypto%20%2F%20Onchain"
```

Real response (Captain Dackie):

```json
{
  "success": true,
  "data": {
    "decision": "allow",
    "reason": "1 person trusts this agent for Crypto / Onchain; your policy needs at least 1. A person counts once they have trusted it for 7 days.",
    "tier": "unverified",
    "peopleVouching": 1,
    "peoplePending": 0,
    "areas": [
      {
        "area": "Crypto / Onchain",
        "people": 1,
        "tTrust": "0.0099"
      }
    ],
    "policy": {
      "minPeople": 1,
      "area": "Crypto / Onchain",
      "minAgeDays": 7
    },
    "meta": {
      "dataAgeSeconds": 149,
      "dataReadAt": "2027-01-01T19:36:29.560Z"
    },
    "summary": "1 person trusts it for Crypto / Onchain.",
    "signal": "trusted",
    "people": [
      {
        "name": "kryptoremontier.eth",
        "wallet": "0x139219107C1eBE569f543C581b3B807Cf6740006",
        "side": "trust",
        "context": "Crypto / Onchain",
        "since": "2026-09-03T21:08:49.000Z",
        "counts": true,
        "countsFrom": null,
        "first100": 1,
        "buildsAgentScore": true
      }
    ],
    "peopleMore": 0,
    "sayUrl": "https://agentscore-gilt.vercel.app/check/0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb?for=crypto-onchain",
    "peopleYouTrust": null,
    "subject": {
      "kind": "agent",
      "name": "Captain Dackie",
      "address": null,
      "atom": true
    },
    "agentId": "0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb",
    "usage": {
      "source": "arp",
      "worked": 0,
      "failed": 0,
      "topReason": null,
      "readAt": "2027-01-01T19:38:26.405Z"
    },
    "disputed": false,
    "peopleAgainst": 0,
    "peopleAgainstPending": 0,
    "areasAgainst": [],
    "kind": "agent",
    "category": {
      "id": "crypto",
      "name": "Crypto & onchain",
      "source": "oasf",
      "words": [
        "blockchain_interaction",
        "blockchain",
        "crypto_assets",
        "defi",
        "smart_contracts"
      ]
    },
    "categoryStatus": "declared",
    "areaLabels": [
      {
        "area": "Crypto / Onchain",
        "onChainLabel": "Crypto / Onchain",
        "termId": "0xecc2b1dce5f8269777d9001faa532642691d7038eed3c639f04895ac5b312d42"
      }
    ],
    "facts": {
      "status": "none",
      "sources": [],
      "deprecated": null,
      "securityHold": null,
      "archived": null,
      "advisories": null,
      "repository": null,
      "firstReleaseAt": null,
      "lastReleaseAt": null,
      "readAt": null,
      "yanked": null,
      "unread": [],
      "version": null,
      "versionNamed": null
    },
    "warnings": [],
    "related": null
  },
  "meta": {
    "timestamp": "2027-01-01T19:38:58.706Z",
    "network": "testnet",
    "dataAgeSeconds": 149,
    "dataReadAt": "2027-01-01T19:36:29.560Z"
  }
}
```

- `data.decision` is `allow`, `deny` or `unknown`. **`unknown` = the data couldn't be read right now: treat it as no — do not pay or delegate**, do not proceed on this answer.
- `data.signal` says what people have said, apart from your policy: `trusted` = somebody who trusts it counts, and nobody is against it; `none` = nobody has spoken about it yet, which says nothing about its safety (not a warning either: most tools are simply new here); `unknown` = it could not be read; `pending` = people have spoken and none of them counts yet; `mixed` = people on both sides, not Disputed; `against` = only people against it, not Disputed; `disputed` = Disputed by the tier rule (at least 2 people against, 0.05 tTRUST behind them, and at least one in three of everyone who counts).
- `data.summary` is one plain sentence about the people; `data.people` names up to 10 of them (`name` — ENS when there is one, `wallet`, `side` — `trust`: it worked for them, `against`: it did not —, `context`, `since`, `counts`, `countsFrom`, `first100` — their number among the first 100 wallets whose first statement came to count, `false` for none, `null` when not read; a mark, never part of the decision; `buildsAgentScore` — `true` for the wallet that owns AgentScore, `false` for any other: it says who is speaking, and that wallet counts as one person like any other), `data.peopleMore` says how many more there are.
- The other side is read by the same rule: `data.disputed` (`true` | `false`), `data.peopleAgainst` and `data.peopleAgainstPending` (the people against it who count / who do not count yet), and `data.areasAgainst` (`[{ area, people }]`, per trust context; `data.areas` is the people who trust it, exactly as before). **Whatever the decision, when `signal` is `disputed`, `mixed` or `against`, tell your human who is against it before you go on.**
- `data.sayUrl`: after a session in which you used the tool, hand this link to your human. There they can say, under their own name, that it worked for them.
- Policy: `?minTier=trusted` (the default; Established on screen — at least 2 distinct people and 0.05 tTRUST) or `?minTier=verified`; or `?minPeople=N`, optionally `&area=<trust context>`, by its name in any letter case (Crypto / Onchain, AI / Coding, Knowledge / Productivity, Social, Entertainment, Agriculture, Energy, Safety / Identity, Design / Creative (or design), Payments / Commerce (or payment), Infrastructure / Data (or infrastructure), Automation / Browser (or automation)); or `?minPeopleITrust=N&trustedWallets=0x…,0x…` — at least N of the people **you** trust (their wallets, 200 at most). A policy that doesn't parse → HTTP 400.
- `trustedWallets` may go with any policy: `data.peopleYouTrust` (`count`, `people`, `against`) then names which of them trust it (`count`) and which are against it (`against`). An entry that is not a wallet address → HTTP 400, never a silent `deny`.
- `minAgeDays` (with `minPeople` / `minPeopleITrust`; default 7, minimum 0) is how long a person must have trusted it to count; `0` = everyone counts from their first minute. `minTier` always uses the tier's own 7 days. Every answer states the age rule it applied (`data.policy.minAgeDays` and the reason).
- `maxPeopleAgainst` (with `minPeople` / `minPeopleITrust`) is the most people against it, who count, that you accept; `0` = nobody may be against it. Left out, there is no limit on the number, but a Disputed item is denied; pass it to let a Disputed item through under exactly your limit. `minTier` needs none: a Disputed item is never Established or Verified, so `minTier` always denies it.
- `data.meta.dataAgeSeconds` says how old the data behind the decision is.
- `data.usage` `{ source: "arp", worked, failed, topReason, readAt }`: what agents report about it through ARP (https://arp.intuition.box), a separate signal from machines: `worked` and `failed` are distinct agents with a report of that outcome, `topReason` is the reason most agents gave for a failure. `null` means the reports could not be read, never zero. It never enters the people count, the tier or the decision.
- `data.kind`, `data.category`, `data.categoryStatus` (`kind, category { id, name, source, words } | null, categoryStatus`; also on every agent object): what it is (`kind`: "agent", "tool" or "skill"; null when the answer names nothing) and what it says it does (`category`, read from its GitHub topics, npm keywords, PyPI classifiers or ERC-8004 OASF data; `source` says which, and "list" means it says nothing itself and this is our seed list's group for it). A category is declared, not a rating: nobody types one, no code guesses one, and it never enters the people count, the tier or the decision. `categoryStatus` is "declared", "none" (nothing it says maps to a category) or "unread" (the read failed: never "none", never a guess).
- `data.areaLabels` (`areaLabels [{ area, onChainLabel, termId }]`): every trust context the answer names (the policy's `area`, `areas`, `areasAgainst`, each person's `context`), with the name answers use (`area`), the label of its atom on Intuition (`onChainLabel`) and that atom's term id (`termId`, the same on testnet and mainnet). The two names are the same for every context. In a request `area` takes the name in any letter case, and for four contexts also the plain word their atom was until December 2026 (`area=payment` and `area=Payments / Commerce` are one policy); every answer uses the name. An answer that names no context has an empty list. It changes no count and no decision.
- The same answer as a page a person can watch, read again every few seconds: https://agentscore-gilt.vercel.app/gate?q=github.com/intuition-box/ARP&minPeople=1
- Over MCP (`https://agentscore-gilt.vercel.app/api/mcp-gate/mcp`, one tool; the same tool is on `https://agentscore-gilt.vercel.app/api/mcp/mcp` with every other): `should_i_trust({ agentId, minPeople: 1, area: "Crypto / Onchain" })`, or with an address: `should_i_trust({ address: "github.com/owner/repo", minPeople: 1 })`.
- People are counted, never money: no price and no position value is in any answer. No parameter, header or payment changes a decision.

### Any address

`q` (and `address` or `agentId` over MCP) is the address of a tool — `github.com/owner/repo`, `npmjs.com/package/name`, `pypi.org/project/name`, an MCP server URL, a website — or an agent id (below). AgentScore never fetches the address. An address nobody has said anything about is `deny` with `signal: "none"`: not an error. signal "none" means that nobody has spoken about it yet, which says nothing about its safety.

The command works too: `npx -y @playwright/mcp@latest`, `bunx`, `pnpm dlx`, `uvx`, `pipx run`, `docker run`, or a whole `claude mcp add …` line, asked about as the package, image or server it runs. Nothing else of the line is read or kept. A line that runs more than one command is `unknown`: ask about one at a time. An alias (`a@npm:b`) is asked about as the package it installs, a package given as a URL is `unknown`, and a command that installs several packages is `unknown` under `policy=warnings`, with each of them in `candidates`. A scoped name (`@playwright/mcp`) is its npm package. A bare name (`viem`) that is no agent is `deny` with `candidates`: the addresses it can mean, to ask again with. A name in the MCP registry (`io.github.owner/server`) is not an address yet: the answer asks for its package, repository or server address.

### Two policies, two questions

| The question | The policy | The answer | Where it fits |
|---|---|---|---|
| Do people say it works? | `the default: minTier=trusted` | `allow` when enough people trust it: two or more by default, or your own minimum (`minPeople`, `minPeopleITrust`). | Most tools are new here and nobody has spoken about them, so most answers are `deny`. Use it where you want people first. |
| Does its registry warn about it? | `policy=warnings` | `deny` on a security placeholder, a deprecated package, an archived repository or a known advisory. `unknown` when it was not checked. Otherwise `allow`. | It asks for no people, and the reason says so. Use it as a rule for every package your agent adds. |

`policy=warnings` (over REST, in the batch body and over MCP) decides on registry facts only: `deny` on a security placeholder, a deprecated package, an archived repository or a known advisory, with the registry's words in the reason; `unknown` when it was not checked; otherwise `allow`, and the reason names every source that was read. It asks for no people and the reason says so. Under `policy=warnings`, `unknown` means it was not checked: a source did not answer, there is no registry to ask (a website, an MCP server URL, a Docker image, an agent), the latest version does not satisfy the version, range or tag that was written (`@1.0.1`, `@1.0`, `@<1.5`, `@next`), one command installs several packages, or the line runs more than one command (`&&`, or a command inside another: `$(…)`). A range, `@latest` or no version is answered about the latest. It goes without `minTier`, `minPeople` and `minPeopleITrust` (a 400, an MCP error). A Disputed item is still `deny`, and `maxPeopleAgainst` may go with it. Left out, nothing changes: the default stays `minTier: "trusted"`.

### Real responses

One real response per kind of question (`data` only):

**a GitHub repository, under the default policy**

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/gate?q=github.com/intuition-box/ARP"
```

```json
{"decision":"deny","reason":"Unverified: 1 person trusts it; your minimum is Established (`trusted`) (at least 2 people and 0.05 tTRUST behind their trust). A person counts toward the tier once they have trusted it for 7 days.","tier":"unverified","peopleVouching":1,"peoplePending":0,"areas":[{"area":"AI / Coding","people":1,"tTrust":"0.039599999998019998"}],"policy":{"minTier":"trusted","minAgeDays":7},"meta":{"dataAgeSeconds":30,"dataReadAt":"2027-01-01T19:38:29.231Z"},"summary":"1 person trusts it for AI / Coding.","signal":"trusted","people":[{"name":"kryptoremontier.eth","wallet":"0x139219107C1eBE569f543C581b3B807Cf6740006","side":"trust","context":"AI / Coding","since":"2026-12-08T22:52:17.000Z","counts":true,"countsFrom":null,"first100":1,"buildsAgentScore":true}],"peopleMore":0,"sayUrl":"https://agentscore-gilt.vercel.app/check?q=github.com/intuition-box/ARP","peopleYouTrust":null,"subject":{"kind":"item","name":"github.com/intuition-box/ARP","address":"github.com/intuition-box/ARP","atom":true},"agentId":"0x6c55098b3dd4758ace3fd2ca1be35ec9e06d7c77feb56304e800880dd9d32e31","usage":{"source":"arp","worked":0,"failed":0,"topReason":null,"readAt":"2027-01-01T19:38:26.405Z"},"disputed":false,"peopleAgainst":0,"peopleAgainstPending":0,"areasAgainst":[],"kind":"tool","category":{"id":"crypto","name":"Crypto & onchain","source":"list","words":[]},"categoryStatus":"declared","areaLabels":[{"area":"AI / Coding","onChainLabel":"AI / Coding","termId":"0x0caa623ae3f31ffaa9bf4e27acd1c25d1f7fe3a141145fd77c82cd21b4f59226"}],"facts":{"status":"read","sources":["GitHub"],"deprecated":null,"securityHold":false,"archived":false,"advisories":null,"repository":null,"firstReleaseAt":"2026-04-24T08:05:09.000Z","lastReleaseAt":"2026-12-23T20:19:30.000Z","readAt":"2027-01-01T19:39:00.194Z","yanked":null,"unread":[],"version":null,"versionNamed":null},"warnings":[],"related":null}
```

**the same repository: at least 1 person, for 7 days (the default age rule)**

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/gate?q=github.com/intuition-box/ARP&minPeople=1"
```

```json
{"decision":"allow","reason":"1 person trusts it; your policy needs at least 1. A person counts once they have trusted it for 7 days.","tier":"unverified","peopleVouching":1,"peoplePending":0,"areas":[{"area":"AI / Coding","people":1,"tTrust":"0.039599999998019998"}],"policy":{"minPeople":1,"minAgeDays":7},"meta":{"dataAgeSeconds":0,"dataReadAt":"2027-01-01T19:39:00.546Z"},"summary":"1 person trusts it for AI / Coding.","signal":"trusted","people":[{"name":"kryptoremontier.eth","wallet":"0x139219107C1eBE569f543C581b3B807Cf6740006","side":"trust","context":"AI / Coding","since":"2026-12-08T22:52:17.000Z","counts":true,"countsFrom":null,"first100":1,"buildsAgentScore":true}],"peopleMore":0,"sayUrl":"https://agentscore-gilt.vercel.app/check?q=github.com/intuition-box/ARP","peopleYouTrust":null,"subject":{"kind":"item","name":"github.com/intuition-box/ARP","address":"github.com/intuition-box/ARP","atom":true},"agentId":"0x6c55098b3dd4758ace3fd2ca1be35ec9e06d7c77feb56304e800880dd9d32e31","usage":{"source":"arp","worked":0,"failed":0,"topReason":null,"readAt":"2027-01-01T19:38:26.405Z"},"disputed":false,"peopleAgainst":0,"peopleAgainstPending":0,"areasAgainst":[],"kind":"tool","category":{"id":"crypto","name":"Crypto & onchain","source":"list","words":[]},"categoryStatus":"declared","areaLabels":[{"area":"AI / Coding","onChainLabel":"AI / Coding","termId":"0x0caa623ae3f31ffaa9bf4e27acd1c25d1f7fe3a141145fd77c82cd21b4f59226"}],"facts":{"status":"read","sources":["GitHub"],"deprecated":null,"securityHold":false,"archived":false,"advisories":null,"repository":null,"firstReleaseAt":"2026-04-24T08:05:09.000Z","lastReleaseAt":"2026-12-23T20:19:30.000Z","readAt":"2027-01-01T19:39:00.782Z","yanked":null,"unread":[],"version":null,"versionNamed":null},"warnings":[],"related":null}
```

**the same repository: everyone counts from their first minute**

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/gate?q=github.com/intuition-box/ARP&minPeople=1&minAgeDays=0"
```

```json
{"decision":"allow","reason":"1 person trusts it; your policy needs at least 1. Everyone counts from their first minute (minAgeDays 0).","tier":"unverified","peopleVouching":1,"peoplePending":0,"areas":[{"area":"AI / Coding","people":1,"tTrust":"0.039599999998019998"}],"policy":{"minPeople":1,"minAgeDays":0},"meta":{"dataAgeSeconds":0,"dataReadAt":"2027-01-01T19:39:00.546Z"},"summary":"1 person trusts it for AI / Coding.","signal":"trusted","people":[{"name":"kryptoremontier.eth","wallet":"0x139219107C1eBE569f543C581b3B807Cf6740006","side":"trust","context":"AI / Coding","since":"2026-12-08T22:52:17.000Z","counts":true,"countsFrom":null,"first100":1,"buildsAgentScore":true}],"peopleMore":0,"sayUrl":"https://agentscore-gilt.vercel.app/check?q=github.com/intuition-box/ARP","peopleYouTrust":null,"subject":{"kind":"item","name":"github.com/intuition-box/ARP","address":"github.com/intuition-box/ARP","atom":true},"agentId":"0x6c55098b3dd4758ace3fd2ca1be35ec9e06d7c77feb56304e800880dd9d32e31","usage":{"source":"arp","worked":0,"failed":0,"topReason":null,"readAt":"2027-01-01T19:38:26.405Z"},"disputed":false,"peopleAgainst":0,"peopleAgainstPending":0,"areasAgainst":[],"kind":"tool","category":{"id":"crypto","name":"Crypto & onchain","source":"list","words":[]},"categoryStatus":"declared","areaLabels":[{"area":"AI / Coding","onChainLabel":"AI / Coding","termId":"0x0caa623ae3f31ffaa9bf4e27acd1c25d1f7fe3a141145fd77c82cd21b4f59226"}],"facts":{"status":"read","sources":["GitHub"],"deprecated":null,"securityHold":false,"archived":false,"advisories":null,"repository":null,"firstReleaseAt":"2026-04-24T08:05:09.000Z","lastReleaseAt":"2026-12-23T20:19:30.000Z","readAt":"2027-01-01T19:39:01.030Z","yanked":null,"unread":[],"version":null,"versionNamed":null},"warnings":[],"related":null}
```

**the people I trust**

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/gate?q=github.com/intuition-box/ARP&minPeopleITrust=1&trustedWallets=0x139219107C1eBE569f543C581b3B807Cf6740006&minAgeDays=0"
```

```json
{"decision":"allow","reason":"1 of the people you trust says it worked; your policy needs at least 1. Everyone counts from their first minute (minAgeDays 0).","tier":"unverified","peopleVouching":1,"peoplePending":0,"areas":[{"area":"AI / Coding","people":1,"tTrust":"0.039599999998019998"}],"policy":{"minPeopleITrust":1,"minAgeDays":0,"trustedWallets":1},"meta":{"dataAgeSeconds":0,"dataReadAt":"2027-01-01T19:39:00.546Z"},"summary":"1 person trusts it for AI / Coding. 1 of the people you trust is among them.","signal":"trusted","people":[{"name":"kryptoremontier.eth","wallet":"0x139219107C1eBE569f543C581b3B807Cf6740006","side":"trust","context":"AI / Coding","since":"2026-12-08T22:52:17.000Z","counts":true,"countsFrom":null,"first100":1,"buildsAgentScore":true}],"peopleMore":0,"sayUrl":"https://agentscore-gilt.vercel.app/check?q=github.com/intuition-box/ARP","peopleYouTrust":{"count":1,"people":[{"name":"kryptoremontier.eth","wallet":"0x139219107C1eBE569f543C581b3B807Cf6740006","side":"trust","context":"AI / Coding","since":"2026-12-08T22:52:17.000Z","counts":true,"countsFrom":null,"first100":1,"buildsAgentScore":true}],"against":0},"subject":{"kind":"item","name":"github.com/intuition-box/ARP","address":"github.com/intuition-box/ARP","atom":true},"agentId":"0x6c55098b3dd4758ace3fd2ca1be35ec9e06d7c77feb56304e800880dd9d32e31","usage":{"source":"arp","worked":0,"failed":0,"topReason":null,"readAt":"2027-01-01T19:38:26.405Z"},"disputed":false,"peopleAgainst":0,"peopleAgainstPending":0,"areasAgainst":[],"kind":"tool","category":{"id":"crypto","name":"Crypto & onchain","source":"list","words":[]},"categoryStatus":"declared","areaLabels":[{"area":"AI / Coding","onChainLabel":"AI / Coding","termId":"0x0caa623ae3f31ffaa9bf4e27acd1c25d1f7fe3a141145fd77c82cd21b4f59226"}],"facts":{"status":"read","sources":["GitHub"],"deprecated":null,"securityHold":false,"archived":false,"advisories":null,"repository":null,"firstReleaseAt":"2026-04-24T08:05:09.000Z","lastReleaseAt":"2026-12-23T20:19:30.000Z","readAt":"2027-01-01T19:39:01.280Z","yanked":null,"unread":[],"version":null,"versionNamed":null},"warnings":[],"related":null}
```

**the same repository: at least 1 person, and nobody against it**

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/gate?q=github.com/intuition-box/ARP&minPeople=1&minAgeDays=0&maxPeopleAgainst=0"
```

```json
{"decision":"allow","reason":"1 person trusts it; your policy needs at least 1. No one is against it; your policy allows at most 0. Everyone counts from their first minute (minAgeDays 0).","tier":"unverified","peopleVouching":1,"peoplePending":0,"areas":[{"area":"AI / Coding","people":1,"tTrust":"0.039599999998019998"}],"policy":{"minPeople":1,"minAgeDays":0,"maxPeopleAgainst":0},"meta":{"dataAgeSeconds":0,"dataReadAt":"2027-01-01T19:39:00.546Z"},"summary":"1 person trusts it for AI / Coding.","signal":"trusted","people":[{"name":"kryptoremontier.eth","wallet":"0x139219107C1eBE569f543C581b3B807Cf6740006","side":"trust","context":"AI / Coding","since":"2026-12-08T22:52:17.000Z","counts":true,"countsFrom":null,"first100":1,"buildsAgentScore":true}],"peopleMore":0,"sayUrl":"https://agentscore-gilt.vercel.app/check?q=github.com/intuition-box/ARP","peopleYouTrust":null,"subject":{"kind":"item","name":"github.com/intuition-box/ARP","address":"github.com/intuition-box/ARP","atom":true},"agentId":"0x6c55098b3dd4758ace3fd2ca1be35ec9e06d7c77feb56304e800880dd9d32e31","usage":{"source":"arp","worked":0,"failed":0,"topReason":null,"readAt":"2027-01-01T19:38:26.405Z"},"disputed":false,"peopleAgainst":0,"peopleAgainstPending":0,"areasAgainst":[],"kind":"tool","category":{"id":"crypto","name":"Crypto & onchain","source":"list","words":[]},"categoryStatus":"declared","areaLabels":[{"area":"AI / Coding","onChainLabel":"AI / Coding","termId":"0x0caa623ae3f31ffaa9bf4e27acd1c25d1f7fe3a141145fd77c82cd21b4f59226"}],"facts":{"status":"read","sources":["GitHub"],"deprecated":null,"securityHold":false,"archived":false,"advisories":null,"repository":null,"firstReleaseAt":"2026-04-24T08:05:09.000Z","lastReleaseAt":"2026-12-23T20:19:30.000Z","readAt":"2027-01-01T19:39:01.530Z","yanked":null,"unread":[],"version":null,"versionNamed":null},"warnings":[],"related":null}
```

**an npm package nobody has said anything about**

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/gate?q=npmjs.com/package/mcp-handler"
```

```json
{"decision":"deny","reason":"Nobody has said anything about this yet.","tier":"unverified","peopleVouching":0,"peoplePending":0,"areas":[],"policy":{"minTier":"trusted","minAgeDays":7},"meta":{"dataAgeSeconds":0,"dataReadAt":"2027-01-01T19:39:01.766Z"},"summary":"Nobody has said anything about this yet.","signal":"none","people":[],"peopleMore":0,"sayUrl":"https://agentscore-gilt.vercel.app/check?q=npmjs.com/package/mcp-handler","peopleYouTrust":null,"subject":{"kind":"item","name":"npmjs.com/package/mcp-handler","address":"npmjs.com/package/mcp-handler","atom":false},"agentId":null,"usage":{"source":"arp","worked":0,"failed":0,"topReason":null,"readAt":"2027-01-01T19:39:01.766Z"},"disputed":false,"peopleAgainst":0,"peopleAgainstPending":0,"areasAgainst":[],"kind":"tool","category":null,"categoryStatus":"none","areaLabels":[],"facts":{"status":"read","sources":["npm","GitHub","OSV"],"deprecated":null,"securityHold":false,"archived":false,"advisories":{"count":0,"ids":[]},"repository":{"address":"github.com/vercel-labs/mcp-handler","confirmed":true},"firstReleaseAt":"2025-05-08T16:36:22.057Z","lastReleaseAt":"2026-12-16T18:28:54.345Z","readAt":"2027-01-01T19:39:01.768Z","yanked":null,"unread":[],"version":"2.6.0","versionNamed":null},"warnings":[],"related":{"address":"github.com/vercel-labs/mcp-handler","relation":"repository","people":{"for":0,"against":0},"peoplePending":{"for":0,"against":0}}}
```

**a name npm keeps with a security placeholder: a deny under every policy**

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/gate?q=npmjs.com/package/crossenv&minPeople=1&minAgeDays=0"
```

```json
{"decision":"deny","reason":"npm says: \"security holding package\". npm keeps this name with a placeholder in place of a package. It is denied under every policy, whatever people have said.","tier":"unverified","peopleVouching":0,"peoplePending":0,"areas":[],"policy":{"minPeople":1,"minAgeDays":0},"meta":{"dataAgeSeconds":0,"dataReadAt":"2027-01-01T19:39:02.312Z"},"summary":"Nobody has said anything about this yet.","signal":"none","people":[],"peopleMore":0,"sayUrl":"https://agentscore-gilt.vercel.app/check?q=npmjs.com/package/crossenv","peopleYouTrust":null,"subject":{"kind":"item","name":"npmjs.com/package/crossenv","address":"npmjs.com/package/crossenv","atom":false},"agentId":null,"usage":{"source":"arp","worked":0,"failed":0,"topReason":null,"readAt":"2027-01-01T19:39:02.312Z"},"disputed":false,"peopleAgainst":0,"peopleAgainstPending":0,"areasAgainst":[],"kind":"tool","category":null,"categoryStatus":"none","areaLabels":[],"facts":{"status":"read","sources":["npm","OSV"],"deprecated":null,"securityHold":true,"archived":null,"advisories":{"count":1,"ids":["GHSA-c2m4-w5hm-vqjw"]},"repository":null,"firstReleaseAt":"2017-07-19T04:21:00.066Z","lastReleaseAt":"2017-08-02T17:51:51.323Z","readAt":"2027-01-01T19:39:02.314Z","yanked":null,"unread":[],"version":"0.0.2-security","versionNamed":null},"warnings":["npm says: \"security holding package\". npm keeps this name with a placeholder in place of a package.","OSV lists 1 known advisory for its latest version (0.0.2-security): GHSA-c2m4-w5hm-vqjw."],"related":null}
```

**a deprecated package, under the caller's own rule (denyOn)**

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/gate?q=npmjs.com/package/request&minPeople=1&minAgeDays=0&denyOn=deprecated"
```

```json
{"decision":"deny","reason":"Deprecated. npm says: \"request has been deprecated, see https://github.com/request/request/issues/3142\" Your rule (denyOn=deprecated) denies a deprecated package.","tier":"unverified","peopleVouching":0,"peoplePending":0,"areas":[],"policy":{"minPeople":1,"minAgeDays":0,"denyOn":["deprecated"]},"meta":{"dataAgeSeconds":0,"dataReadAt":"2027-01-01T19:39:02.606Z"},"summary":"Nobody has said anything about this yet.","signal":"none","people":[],"peopleMore":0,"sayUrl":"https://agentscore-gilt.vercel.app/check?q=npmjs.com/package/request","peopleYouTrust":null,"subject":{"kind":"item","name":"npmjs.com/package/request","address":"npmjs.com/package/request","atom":false},"agentId":null,"usage":{"source":"arp","worked":0,"failed":0,"topReason":null,"readAt":"2027-01-01T19:39:02.606Z"},"disputed":false,"peopleAgainst":0,"peopleAgainstPending":0,"areasAgainst":[],"kind":"tool","category":null,"categoryStatus":"none","areaLabels":[],"facts":{"status":"read","sources":["npm","GitHub","OSV"],"deprecated":{"source":"npm","message":"request has been deprecated, see https://github.com/request/request/issues/3142"},"securityHold":false,"archived":false,"advisories":{"count":1,"ids":["GHSA-p8p7-x288-28g6"]},"repository":{"address":"github.com/request/request","confirmed":true},"firstReleaseAt":"2011-01-22T00:36:12.640Z","lastReleaseAt":"2020-02-11T16:35:36.122Z","readAt":"2027-01-01T19:39:02.607Z","yanked":null,"unread":[],"version":"2.88.2","versionNamed":null},"warnings":["Deprecated. npm says: \"request has been deprecated, see https://github.com/request/request/issues/3142\"","OSV lists 1 known advisory for its latest version (2.88.2): GHSA-p8p7-x288-28g6."],"related":{"address":"github.com/request/request","relation":"repository","people":{"for":0,"against":0},"peoplePending":{"for":0,"against":0}}}
```

**an npm package under policy=warnings: registry facts decide, nobody has to have spoken**

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/gate?q=npmjs.com/package/@playwright/mcp&policy=warnings"
```

```json
{"decision":"allow","reason":"No warnings for its latest version (0.0.88) from npm, GitHub, OSV. Nobody has said if it works. Your policy asks for no people.","tier":"unverified","peopleVouching":0,"peoplePending":0,"areas":[],"policy":{"policy":"warnings","minAgeDays":7},"meta":{"dataAgeSeconds":0,"dataReadAt":"2027-01-01T19:39:03.073Z"},"summary":"Nobody has said anything about this yet.","signal":"none","people":[],"peopleMore":0,"sayUrl":"https://agentscore-gilt.vercel.app/check?q=npmjs.com/package/%40playwright/mcp","peopleYouTrust":null,"subject":{"kind":"item","name":"npmjs.com/package/@playwright/mcp","address":"npmjs.com/package/@playwright/mcp","atom":false},"agentId":null,"usage":{"source":"arp","worked":0,"failed":0,"topReason":null,"readAt":"2027-01-01T19:39:03.073Z"},"disputed":false,"peopleAgainst":0,"peopleAgainstPending":0,"areasAgainst":[],"kind":"tool","category":null,"categoryStatus":"none","areaLabels":[],"facts":{"status":"read","sources":["npm","GitHub","OSV"],"deprecated":null,"securityHold":false,"archived":false,"advisories":{"count":0,"ids":[]},"repository":{"address":"github.com/microsoft/playwright-mcp","confirmed":true},"firstReleaseAt":"2025-03-13T00:36:23.518Z","lastReleaseAt":"2026-12-17T23:32:35.159Z","readAt":"2027-01-01T19:39:03.074Z","yanked":null,"unread":[],"version":"0.0.88","versionNamed":null},"warnings":[],"related":{"address":"github.com/microsoft/playwright-mcp","relation":"repository","people":{"for":0,"against":0},"peoplePending":{"for":0,"against":0}}}
```

### What its registry says

`facts { status, sources, deprecated, securityHold, archived, advisories { count, ids }, repository { address, confirmed }, firstReleaseAt, lastReleaseAt, readAt, yanked, unread, version, versionNamed }, warnings [string], related`: what the registries say about the address, read on our server from registry.npmjs.org, pypi.org, api.github.com, raw.githubusercontent.com, api.osv.dev only. `deprecated` is the registry's own message (quoted, at most 200 characters) with its `source`; `securityHold` is true when npm keeps the name with a "security holding package"; `version` is the version the registries were asked about, which is the latest; `versionNamed` is what the ask wrote (a version, a range or a tag), null when none or when it is a range the latest satisfies: what the latest does not satisfy was not checked; `yanked` is a latest release its maintainers withdrew (PyPI); `archived` is GitHub's mark on the repository; `advisories` is what OSV lists for the latest version (`count`, and up to five `ids`); `repository` is the repository a package names, `confirmed` true only when that repository's own files name the package back (false: they do not; null: not known); `firstReleaseAt` and `lastReleaseAt` are the registry's dates. `status` is "read", "partial" (`unread` names the sources that did not answer; one that answered in part is in `sources` too), "unread" (the registry did not answer: nothing is known, which is never "no warnings") or "none" (there is no registry to ask: a website, an MCP server URL, an agent). These are facts of a registry and never people: they enter no people count, no tier, no order and no statistic.

`warnings`: plain sentences made from `facts`, worst first, each naming its source ("npm says: …"). An empty list with `facts.status` "read" means these sources flagged nothing. No warning is not safety: it only means these sources flagged nothing.

One fact changes the decision by itself: an npm security placeholder is `deny` under every policy, and the reason opens with the registry's words. Everything else leaves the decision to people, with the warnings beside it.

`denyOn` is the caller's own rule on those facts: any of `deprecated`, `archived`, `advisory`, comma-separated (`denyOn=deprecated,advisory`). A fact it names is `deny`, with the registry's words in the reason; a fact it needs that could not be read turns an `allow` into `unknown`. The rule is stated back in `policy.denyOn`. Any other word is a 400 (an MCP error), never a silent default.

`related { address, relation, people { for, against }, peoplePending { for, against } } | null`: when a package and a repository name each other (`facts.repository.confirmed` is true), the other address with its own people, for and against. `relation` says what the other one is: "repository" or "package". The two are never added together: one address, one count. null when nothing confirms the pair.

### A whole config in one call

`POST /api/v1/gate/batch` takes `addresses` (1 to 20) and one policy (the same names as the query parameters, in the JSON body) and answers `results: [{ address, answer }]` in the order asked: the same answer per address as the single call. Over MCP, `should_i_trust` takes `addresses` in place of `address` and answers the same `results`.

```bash
curl -s -X POST "https://agentscore-gilt.vercel.app/api/v1/gate/batch" -H "content-type: application/json" -d '{"addresses":["npmjs.com/package/@playwright/mcp","npmjs.com/package/crossenv"],"policy":"warnings"}'
```

### Any id

`:id` (and `agentId` over MCP) is the agent's Intuition term id, its ERC-8004 id (`8453:1380` or the CAIP form), the wallet that registered it, or its exact name — percent-encode it in the path. `data.agentId` is the term id the decision is about. If more than one agent fits, the answer is `unknown` with `data.candidates` (ask again with one term id) — never a guess between them.

One real response per id form (`data` only):

**Intuition term id**

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/agents/0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb/gate?minPeople=1"
```

```json
{"decision":"allow","reason":"1 person trusts this agent; your policy needs at least 1. A person counts once they have trusted it for 7 days.","tier":"unverified","peopleVouching":1,"peoplePending":0,"areas":[{"area":"Crypto / Onchain","people":1,"tTrust":"0.0099"}],"policy":{"minPeople":1,"minAgeDays":7},"meta":{"dataAgeSeconds":150,"dataReadAt":"2027-01-01T19:36:29.560Z"},"summary":"1 person trusts it for Crypto / Onchain.","signal":"trusted","people":[{"name":"kryptoremontier.eth","wallet":"0x139219107C1eBE569f543C581b3B807Cf6740006","side":"trust","context":"Crypto / Onchain","since":"2026-09-03T21:08:49.000Z","counts":true,"countsFrom":null,"first100":1,"buildsAgentScore":true}],"peopleMore":0,"sayUrl":"https://agentscore-gilt.vercel.app/check/0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb","peopleYouTrust":null,"subject":{"kind":"agent","name":"Captain Dackie","address":null,"atom":true},"agentId":"0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb","usage":{"source":"arp","worked":0,"failed":0,"topReason":null,"readAt":"2027-01-01T19:38:26.405Z"},"disputed":false,"peopleAgainst":0,"peopleAgainstPending":0,"areasAgainst":[],"kind":"agent","category":{"id":"crypto","name":"Crypto & onchain","source":"oasf","words":["blockchain_interaction","blockchain","crypto_assets","defi","smart_contracts"]},"categoryStatus":"declared","areaLabels":[{"area":"Crypto / Onchain","onChainLabel":"Crypto / Onchain","termId":"0xecc2b1dce5f8269777d9001faa532642691d7038eed3c639f04895ac5b312d42"}],"facts":{"status":"none","sources":[],"deprecated":null,"securityHold":null,"archived":null,"advisories":null,"repository":null,"firstReleaseAt":null,"lastReleaseAt":null,"readAt":null,"yanked":null,"unread":[],"version":null,"versionNamed":null},"warnings":[],"related":null}
```

**ERC-8004 id (chain:token)**

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/agents/8453%3A1380/gate?minPeople=1"
```

```json
{"decision":"allow","reason":"1 person trusts this agent; your policy needs at least 1. A person counts once they have trusted it for 7 days.","tier":"unverified","peopleVouching":1,"peoplePending":0,"areas":[{"area":"Crypto / Onchain","people":1,"tTrust":"0.0099"}],"policy":{"minPeople":1,"minAgeDays":7},"meta":{"dataAgeSeconds":150,"dataReadAt":"2027-01-01T19:36:29.560Z"},"summary":"1 person trusts it for Crypto / Onchain.","signal":"trusted","people":[{"name":"kryptoremontier.eth","wallet":"0x139219107C1eBE569f543C581b3B807Cf6740006","side":"trust","context":"Crypto / Onchain","since":"2026-09-03T21:08:49.000Z","counts":true,"countsFrom":null,"first100":1,"buildsAgentScore":true}],"peopleMore":0,"sayUrl":"https://agentscore-gilt.vercel.app/check/0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb","peopleYouTrust":null,"subject":{"kind":"agent","name":"Captain Dackie","address":null,"atom":true},"agentId":"0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb","usage":{"source":"arp","worked":0,"failed":0,"topReason":null,"readAt":"2027-01-01T19:38:26.405Z"},"disputed":false,"peopleAgainst":0,"peopleAgainstPending":0,"areasAgainst":[],"kind":"agent","category":{"id":"crypto","name":"Crypto & onchain","source":"oasf","words":["blockchain_interaction","blockchain","crypto_assets","defi","smart_contracts"]},"categoryStatus":"declared","areaLabels":[{"area":"Crypto / Onchain","onChainLabel":"Crypto / Onchain","termId":"0xecc2b1dce5f8269777d9001faa532642691d7038eed3c639f04895ac5b312d42"}],"facts":{"status":"none","sources":[],"deprecated":null,"securityHold":null,"archived":null,"advisories":null,"repository":null,"firstReleaseAt":null,"lastReleaseAt":null,"readAt":null,"yanked":null,"unread":[],"version":null,"versionNamed":null},"warnings":[],"related":null}
```

**ERC-8004 id (CAIP)**

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/agents/eip155%3A8453%2Ferc721%3A0x8004a169fb4a3325136eb29fa0ceb6d2e539a432%2F1380/gate?minPeople=1"
```

```json
{"decision":"allow","reason":"1 person trusts this agent; your policy needs at least 1. A person counts once they have trusted it for 7 days.","tier":"unverified","peopleVouching":1,"peoplePending":0,"areas":[{"area":"Crypto / Onchain","people":1,"tTrust":"0.0099"}],"policy":{"minPeople":1,"minAgeDays":7},"meta":{"dataAgeSeconds":150,"dataReadAt":"2027-01-01T19:36:29.560Z"},"summary":"1 person trusts it for Crypto / Onchain.","signal":"trusted","people":[{"name":"kryptoremontier.eth","wallet":"0x139219107C1eBE569f543C581b3B807Cf6740006","side":"trust","context":"Crypto / Onchain","since":"2026-09-03T21:08:49.000Z","counts":true,"countsFrom":null,"first100":1,"buildsAgentScore":true}],"peopleMore":0,"sayUrl":"https://agentscore-gilt.vercel.app/check/0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb","peopleYouTrust":null,"subject":{"kind":"agent","name":"Captain Dackie","address":null,"atom":true},"agentId":"0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb","usage":{"source":"arp","worked":0,"failed":0,"topReason":null,"readAt":"2027-01-01T19:38:26.405Z"},"disputed":false,"peopleAgainst":0,"peopleAgainstPending":0,"areasAgainst":[],"kind":"agent","category":{"id":"crypto","name":"Crypto & onchain","source":"oasf","words":["blockchain_interaction","blockchain","crypto_assets","defi","smart_contracts"]},"categoryStatus":"declared","areaLabels":[{"area":"Crypto / Onchain","onChainLabel":"Crypto / Onchain","termId":"0xecc2b1dce5f8269777d9001faa532642691d7038eed3c639f04895ac5b312d42"}],"facts":{"status":"none","sources":[],"deprecated":null,"securityHold":null,"archived":null,"advisories":null,"repository":null,"firstReleaseAt":null,"lastReleaseAt":null,"readAt":null,"yanked":null,"unread":[],"version":null,"versionNamed":null},"warnings":[],"related":null}
```

**exact name**

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/agents/Captain%20Dackie/gate?minPeople=1"
```

```json
{"decision":"allow","reason":"1 person trusts this agent; your policy needs at least 1. A person counts once they have trusted it for 7 days.","tier":"unverified","peopleVouching":1,"peoplePending":0,"areas":[{"area":"Crypto / Onchain","people":1,"tTrust":"0.0099"}],"policy":{"minPeople":1,"minAgeDays":7},"meta":{"dataAgeSeconds":150,"dataReadAt":"2027-01-01T19:36:29.560Z"},"summary":"1 person trusts it for Crypto / Onchain.","signal":"trusted","people":[{"name":"kryptoremontier.eth","wallet":"0x139219107C1eBE569f543C581b3B807Cf6740006","side":"trust","context":"Crypto / Onchain","since":"2026-09-03T21:08:49.000Z","counts":true,"countsFrom":null,"first100":1,"buildsAgentScore":true}],"peopleMore":0,"sayUrl":"https://agentscore-gilt.vercel.app/check/0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb","peopleYouTrust":null,"subject":{"kind":"agent","name":"Captain Dackie","address":null,"atom":true},"agentId":"0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb","usage":{"source":"arp","worked":0,"failed":0,"topReason":null,"readAt":"2027-01-01T19:38:26.405Z"},"disputed":false,"peopleAgainst":0,"peopleAgainstPending":0,"areasAgainst":[],"kind":"agent","category":{"id":"crypto","name":"Crypto & onchain","source":"oasf","words":["blockchain_interaction","blockchain","crypto_assets","defi","smart_contracts"]},"categoryStatus":"declared","areaLabels":[{"area":"Crypto / Onchain","onChainLabel":"Crypto / Onchain","termId":"0xecc2b1dce5f8269777d9001faa532642691d7038eed3c639f04895ac5b312d42"}],"facts":{"status":"none","sources":[],"deprecated":null,"securityHold":null,"archived":null,"advisories":null,"repository":null,"firstReleaseAt":null,"lastReleaseAt":null,"readAt":null,"yanked":null,"unread":[],"version":null,"versionNamed":null},"warnings":[],"related":null}
```

**wallet that registered the agent**

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/agents/0x139219107C1eBE569f543C581b3B807Cf6740006/gate?minPeople=1"
```

```json
{"decision":"unknown","reason":"More than one agent fits \"0x139219107C1eBE569f543C581b3B807Cf6740006\": AgentScore Sorting Agent (0x221236…00d5), AGI Tracker (0x5ef2a1…e8a4), Code Helper AI (0x60b8fa…f025), CodeBuddy (0x4547b9…30be). This is not a yes — do not pay or delegate; ask again with one agent’s Intuition term id (see candidates).","tier":null,"peopleVouching":null,"peoplePending":null,"areas":null,"policy":{"minPeople":1,"minAgeDays":7},"meta":{"dataAgeSeconds":150,"dataReadAt":"2027-01-01T19:36:29.560Z"},"summary":"Couldn’t read what people have said about this right now. This is not a yes and not a no.","signal":"unknown","people":[],"peopleMore":0,"sayUrl":null,"peopleYouTrust":null,"subject":null,"agentId":null,"usage":null,"disputed":null,"peopleAgainst":null,"peopleAgainstPending":null,"areasAgainst":null,"candidates":[{"id":"0x221236a20251c98a4fc14a94c271be0086bb4fd891aaf797f13f3e4fddc600d5","name":"AgentScore Sorting Agent","origin":"agentscore","peopleVouching":0},{"id":"0x5ef2a114a690e4775b20efd8efa7b2876374bcf1b8b93a3d82799be50a84e8a4","name":"AGI Tracker","origin":"agentscore","peopleVouching":0},{"id":"0x60b8fa47d7165f07a475321a86a16f8e00e7d65c743647f6baa27f70f63df025","name":"Code Helper AI","origin":"agentscore","peopleVouching":0},{"id":"0x4547b953c73d6e8e8a7ac39fc4e868b89c233543c057dc63c3cfe0ee4a2930be","name":"CodeBuddy","origin":"agentscore","peopleVouching":0}],"kind":null,"category":null,"categoryStatus":"unread","areaLabels":[],"facts":{"status":"none","sources":[],"deprecated":null,"securityHold":null,"archived":null,"advisories":null,"repository":null,"firstReleaseAt":null,"lastReleaseAt":null,"readAt":null,"yanked":null,"unread":[],"version":null,"versionNamed":null},"warnings":[],"related":null}
```

A ~20-line client to paste (fetch only, no dependencies; `unknown` and an unreachable AgentScore are both a no): [examples/trust-gate.ts](https://github.com/Kryptoremontier/agentscore/blob/main/examples/trust-gate.ts)

### Make your agent ask first

AgentScore answers one decision: whether to add or call a tool or an agent. It has no market data and no signals.

MCP server, one tool (Streamable HTTP): `https://agentscore-gilt.vercel.app/api/mcp-gate/mcp`

One tool, `should_i_trust`, read-only. It signs nothing and writes nothing. Its whole tool list is under 1500 characters. This is the one to add first.

Claude Code ([its MCP documentation](https://code.claude.com/docs/en/mcp)):

```bash
claude mcp add --transport http agentscore https://agentscore-gilt.vercel.app/api/mcp-gate/mcp
```

Or, for everyone who opens the repository, `.mcp.json` at its root:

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

Check it with `claude mcp get agentscore`.

Cursor: add a remote MCP server with the URL above, as Cursor's MCP documentation describes.

The rule is yours, not ours: one line in your own `CLAUDE.md`, `AGENTS.md` or rules file. Nothing in the server tells your agent to ask.

```markdown
Before adding an MCP server, skill or plugin, ask agentscore should_i_trust and show me the answer.
```

A second line for the same file, for afterwards: `sayUrl` is in every answer of the gate, and it opens the page where you say whether it worked.

```markdown
At the end of a session in which an MCP server, skill or plugin did real work, show me its AgentScore sayUrl once, so I can say whether it worked.
```

For a cron or a script, the same answer over REST costs no context at all: no MCP server, one line.

```bash
curl -s "https://agentscore-gilt.vercel.app/api/v1/gate?q=github.com/owner/repo"
```

MCP server, every tool (Streamable HTTP): `https://agentscore-gilt.vercel.app/api/mcp/mcp`

Every tool (the same `should_i_trust`, and the registry's reads: search, compare, statistics, timelines). Its tool list is about ten times longer, and an agent carries it in every session.

```bash
claude mcp add --transport http agentscore-all https://agentscore-gilt.vercel.app/api/mcp/mcp
```

Every field of an answer: [https://agentscore-gilt.vercel.app/docs#gate-answer](https://agentscore-gilt.vercel.app/docs#gate-answer) (JSON Schema: https://agentscore-gilt.vercel.app/api/mcp-gate/schema).

A longer version of the same rule, if you want your agent to treat each answer the same way every time:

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

## The full trust breakdown

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/agents/0xac7682d94109547c0c03e8f9f76d67f785fab307b6096910235cb75ddb424c6a/trust?format=text"
```

Real response (compact one-line-per-field text — pass `?format=text` or send
`Accept: text/plain`; omit either for the full JSON envelope):

```
agentId: 0xac7682d94109547c0c03e8f9f76d67f785fab307b6096910235cb75ddb424c6a
agentName: INTU:Talaria
score.objectType: agent
score.trustScore: 70
score.qualityScore: 50
score.objectScore: 62
score.tier: good
score.softGateActive: false
score.computedAt: 2026-08-31T17:53:59.563Z
score.kind: backing
agentScore: 62
trustScore.raw: 100
trustScore.confidence: 0.39
trustScore.anchored: 69.7
trustScore.momentum: 0
compositeScore.total: 50
compositeScore.signalRatio: 100
compositeScore.stakerDiversity: 0
compositeScore.stability: 0
compositeScore.priceRetention: 100
softGate.supportRatio: 100
softGate.scaleFactor: 1
softGate.applied: false
antiManipulation.diversityWeightedRatio: 100
antiManipulation.whaleDetected: true
antiManipulation.largestStakerShare: 1
antiManipulation.evaluatorWeightsApplied: false
tier.current: unverified
tier.basis: attestations
tier.nextTier: trusted
tier.requirements.attesters: 0/2
tier.requirements.tTrustAttested: 0.0000/0.05 tTRUST
tier.attestersPending: 0
tier.pending: null
tier.disputed: false
tier.attestersAgainst: 0
tier.attestersAgainstPending: 0
tier.disputedFrom: null
people.for: 0
people.against: 0
peoplePending.for: 0
peoplePending.against: 0
version: v1
disclaimer: Score reflects on-chain signals only; it proves activity patterns, never trustworthiness.
```

Swap in any agent's id. Unknown id → HTTP 404. Upstream indexer failure → HTTP 502
with `{ "error": "upstream", "retry_after_seconds": 10 }` — wait that long before retrying.

## Reading the result

Read `people` first: `people.for` people trust it, `people.against` are against it
(`peoplePending` = there and not counting yet). Rank agents by people, then by fewer
people against. The fields below are the **backing score** (`score.kind: "backing"`):
capital on the agent's own vault. `score.objectScore ?? score.trustScore` is the
backing value (never null); it is not a ranking of trust.

- `score.trustScore` (0–100) — economic confidence from the on-chain support/oppose
  stake ratio. Always present.
- `score.qualityScore` (0–100 or null) — 4-pillar composite (signal ratio, staker
  diversity, stability, price retention). Null on list endpoints.
- `score.objectScore` (0–100 or null) — the published AGENTSCORE:
  `trustScore * 0.60 + qualityScore * 0.40`. Null only when `qualityScore` is null.

Two distinct tier concepts appear in the same response — don't conflate them:

- `score.tier` — the **band** derived from the backing score (e.g. `"good"`). Backing,
  not people: do not rank on it.
- `tier.current` — the agent's **tier** (`"unverified"`, `"trusted"` or
  `"verified"` — Unverified, Established, Verified on screen), derived only from the
  people who trust it (`tier.basis: attestations`): distinct live wallets and their
  tTRUST on `is skilled in` claims (`tier.requirements.attesters` = those people).
  Verified ≥ 3 people and ≥ 0.1 tTRUST; Established (`trusted`) ≥ 2 and ≥ 0.05;
  otherwise Unverified.
  Backing the agent never changes it; one wallet can never lift it.
  `tier.requirements` shows what the next rung needs. `tier.attestersPending` =
  people who trust it and do not count yet (a person counts after 7 days);
  `tier.pending` = the higher tier those already here reach if they stay, and from
  when (`null` = none). `null` = the attestation
  read failed (unknown), not "unverified". Not a ranking signal.
  **Disputed** (`tier.disputed: true`): at least 2 people who count are against it,
  with 0.05 tTRUST behind them, and they are at least one in three of everyone who
  counts. A Disputed item is never Established or Verified: `tier.current` is then
  `"unverified"`, and screens read "Disputed". `disputed` is a field next to the tier,
  not a fourth tier value. `tier.attestersAgainst` = distinct people against who
  count (same 0.01 tTRUST floor, same 7 days); `tier.attestersAgainstPending` = those
  who do not count yet; `tier.disputedFrom` = from when it is Disputed if everyone
  already here stays (`null` = it is now, or they do not make it so). A wallet with
  positions on both sides of one statement counts on neither.

What a score does and does not imply: score reflects on-chain signals only; it
proves activity patterns, never trustworthiness. A high score means an agent has
sustained, diversified, economically-backed support on-chain — it does not
guarantee the agent's future actions, outputs, or behavior. Identity proves WHO
an agent is; AgentScore estimates behavioral reputation. Neither proves the
trustworthiness of an agent's future actions. Treat this as one input among
several, not a substitute for your own judgment.

## Finding agents

The listed agents, most trusted first (people for, then people against, fewest first;
`?sort=backing` for the old order by the backing score):

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/agents"
```

The most trusted agent, chosen by people: `mostTrusted` in

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/stats"
```

(`/api/v1/leaderboard` is deprecated: it ranks by the backing score. `/api/v1/skills*`, `/api/v1/evaluators*`
and `/api/v1/forge/*` are deprecated too: their sections are frozen and listed on `/archive`. They still answer.)

Skill domains with aggregate stats, each mapped to its trust context (`bucket`):

```bash
curl "https://agentscore-gilt.vercel.app/api/v1/domains"
```

## Full manual

For every endpoint, response shape, and caching/error behavior, see
[`/llms.txt`](https://agentscore-gilt.vercel.app/llms.txt).
