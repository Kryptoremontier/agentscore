# Trust contexts v2: what exists, what fits, two proposals

Recon and a proposal. Read and design only: nothing was minted, no transaction was sent, no product code
changed. Every count below was read from the Intuition indexer on 2026-12-15 (testnet
`testnet.intuition.sh`, mainnet `mainnet.intuition.sh`), unless a line says otherwise.

> **Decided and built (Etap 14e, 2026-12-15).** The owner chose proposal A with all four contexts, shown under
> display names in the first eight's style: "Design / Creative" (`design`), "Payments / Commerce" (`payment`),
> "Infrastructure / Data" (`infrastructure`), "Automation / Browser" (`automation`). The on-chain labels stay what
> they are; the "?" next to a context and /docs show them, and the gate's `area` takes either name. No context is
> pre-selected from a declared category. Nothing of proposal B. Each of the four atom ids below was read again on
> both networks before it was written into `src/lib/canonical-domains.ts` (the contract's `calculateAtomId`,
> `isTermCreated` and `atom(id)`: all four match on testnet and on mainnet). The rest of this document is the recon
> as it was written before the decision.

Sources read first: `docs/AGENTSCORE_CORE_THESIS.md` (v1.1), `src/lib/canonical-domains.ts`,
`src/lib/oasf-domain-map.ts`, `src/lib/skill-domain-map.ts`, and the Step 1 recon in PR #60.

## The short version

- **The eight fit 31 of the 44 seed tools.** 6 more fit only by stretching "AI / Coding" to "anything a developer
  runs", and 7 have no honest answer (payments, browser automation, design). 23 of the 31 land in one context,
  AI / Coding. Five of the eight (Social, Entertainment, Agriculture, Energy, Safety / Identity) fit no seed.
- **One person has spoken.** On testnet there are 4 live statements for the eight, on 3 items, all from one wallet.
  Any split of contexts today splits nothing, and no data says what people would choose.
- **Recommendation: proposal A, four added top-level contexts, all four existing atoms on both networks (nothing to
  mint).** Child contexts (proposal B) wait until one context holds enough people for a split to say something, and
  until ARP's tree exists on mainnet: today it is on testnet only.

---

## 1. What exists today

Network size: testnet 178,860 atoms and 82,898 triples; mainnet 270,697 atoms and 287,128 triples.

### 1.1 The eight

All eight exist on mainnet. Six exist on testnet: **Energy and Safety / Identity are not minted on testnet** (the
first person to choose one creates it from the registry's payload, one extra signature, as the code already does).

| Context | Atom id | Mainnet | Testnet |
|---|---|---|---|
| Crypto / Onchain | `0xecc2b1dce5f8269777d9001faa532642691d7038eed3c639f04895ac5b312d42` | 2026-05-30, by `0x665e3192…` | 2026-09-03, through our FeeProxy |
| AI / Coding | `0x0caa623ae3f31ffaa9bf4e27acd1c25d1f7fe3a141145fd77c82cd21b4f59226` | 2026-05-30, by `0x665e3192…` | 2026-10-18, through our FeeProxy |
| Knowledge / Productivity | `0x8a0e3710014141458ee303a6cc504704ee3da370450d7f5cd5a898186a2f66e4` | 2026-05-30, by `0x665e3192…` | 2026-07-11, through our FeeProxy |
| Social | `0x9c7db27885e2e35f9a2f674943f61b02f321ea22d91dd48dea6d82647f884a91` | 2025-11-01 | 2025-10-22 |
| Entertainment | `0x4e0095d1e2ecfcdccc5abe6e562c513924fb5cddc35c5974ea45327c842618e6` | 2025-11-01 | 2025-10-22 |
| Agriculture | `0x19c043b6065719f719ceb67cbbb6989d41d69ba81c3c5cc43327ed7a4a135c0e` | 2026-06-14, by the owner `0x13921910…` | 2026-09-08, by `0x627c715B…` |
| Energy | `0xbfac4ea93d9ffa5126ee9a13d97e5fad326a8aeeec33c95d6f93e311b8818968` | 2026-06-14, by the owner | not minted |
| Safety / Identity | `0xa4f404dee0ff69863e6782150aecf688dc6337659da87a3fa0ff0b3ff5214eaf` | 2026-06-14, by the owner | not minted |

Triples that point at them (the atom as object):

| Context | Mainnet | Testnet |
|---|---|---|
| Crypto / Onchain | 9 `has category`, 2 `has tag`, 1 `belongs to` | 1 `is skilled in` |
| AI / Coding | 7 `has category` | 2 `is skilled in` |
| Knowledge / Productivity | 5 `has category`, 1 `has tag` | 1 `is skilled in` |
| Social | 41 `has tag`, 3 `has category`, 1 `is skilled in`, 1 `use` | 39 `has tag`, 2 `is skilled in` |
| Entertainment | 17 `has tag`, 3 `has category` | 3 `has tag` |
| Agriculture | 1 `bullish on` | 1 `bullish on` |
| Energy | 0 | not minted |
| Safety / Identity | 0 | not minted |

**People on those statements (testnet, the network the product runs on).** Six `is skilled in` statements name one of
the eight. Four have a live position, and all four positions belong to one wallet (`0x1392…0006`, the owner's test
wallet): Luda for AI / Coding, Luda for Knowledge / Productivity, `github.com/intuition-box/ARP` for AI / Coding,
Captain Dackie for Crypto / Onchain. Two have nobody (9ytshade.eth for Social, Luda for Social). Nobody is against
anything. So: **1 person, 3 items, 3 contexts with anybody, 5 contexts with nobody.**

On mainnet `is skilled in` has 216 triples, and they are people's own skills in free text (Intuition 20,
Community 11, Design 10, Writing 8, Project Management 7, …). One names one of the eight (Social).

### 1.2 OASF domain and skill atoms

The thesis (§7) counts the OASF taxonomy as 137 skills and 205 domains. That is the size of the taxonomy, not of
what is on chain. On chain an OASF atom exists only where an agent declared it.

**Mainnet.** One wallet wrote the ERC-8004 enrichment (`0xA1AbE59f1473887Ab40D4EcF43c43d780b1a7d22`, 1,196 triples,
2026-06-03 to 2026-07-08, 98 agents; that this is Intuition's own sync is my reading, not a signed fact):

- `has category` (`0x96c20ddd7f83034666e200aa976cbe2249946bf76a7c66333212be82f284ad4b`): 90 triples, **55 distinct
  OASF domain atoms, on 51 agents**. Most used: `finance_and_business` 7, `advanced_reasoning_planning` 5,
  `natural_language_processing` 4, `tool_interaction` 4, then `technology`, `agriculture`, `blockchain`, `energy`,
  `analytical_skills`, `data_analysis` at 3. Five carry a path (`technology/blockchain`,
  `analytical_skills/data_analysis`, …). The whole predicate has 120 triples: the other 30 are AgentScore-era
  labels (Crypto / Onchain 9, AI / Coding 7, Knowledge / Productivity 5, Social 3, Entertainment 3, three stray words).
- `has tag` (`0x7ec36d20…c1f5`): 254 triples from the same wallet, 49 distinct tags on 74 agents. Four are not
  skills (`reputation` 64, `x402` 54, `tee-attestation` 40, `crypto-economic` 23); **45 are OASF skills**, almost
  all used once or twice (`hypothesis_generation` 5, `chain_of_thought_structuring` 5, `workflow_automation` 4).
- Kind atoms, `has type`: `AIAgent` 98, `A2A Agent` 69, **`MCP Server` 68**
  (`0xb52bb294a1cbf67a3fccc6bc8423e0758a11acfeb60caf6a0465ffca9ec3ae79`), `OASF Agent` 16.
- The rest of the 28,648 atoms typed `AIAgent` on mainnet carry a trust assessment (`has trust provider`, 28,683
  triples) and almost nothing else: the whole `has category` predicate has 120 triples.
- There is no hierarchy between OASF atoms on chain: no `is a sub-domain of` predicate exists on mainnet at all
  (searched by ARP's id and by label).

**Testnet.** Two `has category` predicates, both carrying OASF slugs: `0xddde1d94…b0f2` (88 triples, 68 distinct
objects, 52 subjects, 3 writers) and `0x96c20ddd…ad4b` (54 triples, 42 objects, 18 subjects, 1 writer). The atoms
are duplicated: of 29 OASF labels checked, 15 have two or three atoms each (`blockchain` 3, `defi` 3, `security` 3,
`agriculture` 2, `software_engineering` 2, …). Thesis §8 mine 4 (dual resolution on testnet) still holds.

### 1.3 ARP's tree under `tool`

Testnet only. The predicate `is a sub-domain of`
(`0x9c2e2f2018dbfaa74fd3fd86cd54a62b16e771936f5d342e3751db8d0c046f80`) has 313 triples from 8 wallets (266 from
`0x906f3A52…`, 244 of them written on 2026-11-09). Two roots:

- **`tool`** (`0xd6cc02f562e37deba5f949487a3d29fead3f71934d43b41b4fb2fe10c062ca3e`): 273 nodes below it, 36 of them
  directly under it, three levels deep. It is not a strict tree: `video`, `observability` and `design` each have
  more than one parent.
- `governance` (`0x2170a6dc3d16526ebbaa965c84b01e9c54717348ad42696f7a218148da139a4a`): 41 nodes, a DAO tree
  (treasury, legal, protocol, community, design), not about tools.

What hangs on the `tool` tree: **1,545 `has tag` triples from 756 skills to 200 of the nodes** (the skills are ARP's
address form, `github.com/<owner>/<repo>?skill=<name>`; testnet has 683 such atoms by label, mainnet 0), plus 8
`in context of` (ARP's outcome reports: document 3, video 3, development 1, presentation 1).

Level 1 is two things mixed. Nineteen nodes have children (the domains); seventeen are single words with none.
Skills per level-1 node, counted once per node however deep the tag sits:

| Level-1 node | Skills | Nodes below | Atom id (testnet) |
|---|---|---|---|
| computer vision | 272 | 14 | `0xa85f16fdf2e7a4362d3a71493639bb4ab0e26be014a9b31f5719b0fcbdaf7d18` |
| video | 228 | 4 | `0xf9e9f0d50bf48df5d38c7ca6186b99df13a44f55041d6eb663028a16b8b645a2` |
| software engineering | 184 | 51 | `0x2148d51f1de615b712d4a8b348d601b91289e0052ae8b0654e4f74c1ccec0d25` |
| marketing | 105 | 0 | `0x429b5cb9ab52d8f873182c70ad5fe0ca2d3c3bfa97c408b7ba13c0b03faf0af3` |
| design | 94 | 9 | `0x1392c1e72e3408bd41c4d2b670e4ac4371ca30c1b92b43b15d8b25a6954cb066` |
| content, writing and marketing | 94 | 32 | `0x7257d4324e93877b59c21739a1e8da19f778b9c1da34b76e539eee87174c13ad` |
| infrastructure | 89 | 0 | `0x9e08c80d8ffa7aea2106af03322b54e621446749edc5789102bee4060e333885` |
| devops and cloud infrastructure | 57 | 27 | `0x416630371d5cd67e9b97af1a014c5379f5322a90dcf674e70d23e4173baa812a` |
| ai/ml engineering | 51 | 32 | `0x1669e5194f3ed3061be260df6f117440f1f33122b2bfb59bf88361d8da26c7ef` |
| research, knowledge and productivity | 48 | 27 | `0x4030da27c2f03d3f6af25789258b06f87fb5141c9ab1cad330135a3e72e406e6` |
| quality 47 · method 46 · image 42 · database 39 · collaboration 39 | | 0 each | |
| tool use and automation | 37 | 5 | `0xcd9ea87200504f1e5c8597c2d8cd481f0aa7440c0b36ab832c707acdbf951749` |
| development 36 · writing 29 · blockchain 27 | | 0 each | |
| data engineering and analytics | 25 | 14 | `0x312bab2b67a53507019d9efec2d9e064ffd3535080a225830831c5605cb35a44` |
| business and professional | 22 | 18 | `0xb0c35e9687306733d5fc10c6c7ce341fde148b940cce36fc124568cf32f0c27c` |
| scraping 20 · observability 20 · automation 19 | | 0, 4, 0 | |
| payment | 17 | 2 | `0xdf8da6c901961b14f138e608273e9e2bd3556b8cc8dd26b93002eef1f0a62b21` |
| cybersecurity | 10 | 9 | `0xcb723a2456c1cac0fdea0bdc849d13cbb2a74f76d9299a87de40979d244b5ab5` |
| document 9 · language processing 7 · browser 7 · website 6 · reasoning and planning 6 · audio & speech processing 6 · api 6 · audio 5 · research 4 | | | |
| governance, compliance and ethics | 2 | 2 | `0x7d2a089055513c79f2236a4312df59a380cf3a2bff5a72ea15bb41e3df987226` |

Three things to know before building on it:

1. **It is not on mainnet.** Of the 274 atoms (root included) 20 exist on mainnet, all plain words from the
   2025-11-01 batch (`tool`, `automation`, `browser`, `collaboration`, `database`, `design`, `development`,
   `document`, `image`, `infrastructure`, `marketing`, `method`, `payment`, `quality`, `research`, `video`,
   `writing`, `advertising`, `card`, `presentation`). No hierarchy triple, no skill, no tag from ARP.
2. **It is open and it has residue.** Eight wallets wrote it. Under `design` and `treasury` there are nodes named
   `rehearsal 2026-08-18T09:17`, there is a node that is 250 times the letter x, `Design` and `design` are two
   nodes, `audio` and `audio & speech processing` both sit at level 1, `marketing` and `content, writing and
   marketing` too. A product cannot take "whatever is under `tool`": it needs its own list of which nodes it reads.
3. **None of its nodes touches the eight.** No triple links a node to any of our context atoms.

### 1.4 What the consumer apps write

**The Portal (`app.intuition.systems`) writes lists, not contexts.** A list is an atom, and membership is
`(thing, has tag, <list atom>)`: 58,485 `has tag` triples on mainnet, 54,685 on testnet. The big lists are
`Web3 Project` 3,240, `Interests` 1,409, `Arbitrum Ecosystem` 1,055, `Infra` 437, `DeFi` 423, `Web3 Analytics Tool`
180. Our own Social and Entertainment atoms are used this way (41 and 17 `has tag` on mainnet). I found no category
or context predicate that the Portal writes.

**Sofia (the browser extension, `sofia.intuition.box`) writes contexts, on mainnet.** Shape:
`((I, <verb>, <page>), in context of, <context atom>)`, a statement about a statement. Predicate `in context of`
on mainnet is `0x892054b01d389bfe566166120470f572a56e3d4cd88c599b52c4708949625390`: 1,229 triples, 1,154 of them
from one wallet (`0x26F81d723Ad1648194FAA4b7E235105Fd1212c6c`, which I take to be Sofia's fee proxy from what it
writes; not confirmed). The inner verbs: `visits for work` 224, `visits for inspiration` 192, `visits for fun` 162,
`trusts` 145, `recommends` 129, `visits for learning` 129, `visits for music` 120, `visits for buying` 31.
**52 context atoms**, created 2026-03-24 (a few later):

| Context atom | Statements | Atom id (mainnet) |
|---|---|---|
| Web3 & Crypto | 385 | `0xb155d936c6cbe66b55f870d9bbf256509c5cf5289d8d8837232f65ad84a4451a` |
| Video & Cinema | 227 | `0x56c5988f2489e6557a8abfa03e1a9bbe5aee7332587c15a6f4fe3ce51738938b` |
| Tech & Dev | 136 | `0x61524d6e0b5632736b5dc1cd5f77d3a87eb67f6f36824eaad3410feba9004c56` |
| Music & Audio | 86 | `0x3416b9be13730261f12433b29adc7634e47e58c85814e418061a063d91ea645a` |
| Design & Visual Arts | 49 | `0x420ea4d0eba3364dbca6e84f6ed7f27c8fc4c197a0b4fcf8954e93a017a51f11` |
| Science & Knowledge | 29 | `0x323137957c96dd40718aa8592c1a2dd7964c0d5aa0c2ea39311d66524236fea9` |
| Gaming | 10 | `0x9fbc9108b7d8127642cd5eccd1334b4258d9e4529e8ed788b618016487d65f96` |
| Entrepreneurship & Business | 9 | `0xcce17461209093770314177674fd5d63d876112a94295db79c82cb978280886d` |

The rest are narrower and nearly unused: DeFi 7, Web3 Social 7, Journalism 6, Web Development 6, Graphic Design 5,
UI/UX Design 3, then 2 each for AI Agents & Automation, Security, Stablecoins & Payments, Infrastructure & Dev,
Open Source, Marketing & Growth, and 1 each for LLMs & Chatbots, Cybersecurity, AI / Machine Learning, Developer
Tools & DX and others. Six more are intents rather than fields (`for work` 34, `for music` 32, `for learning` 25,
`for inspiration` 23, `for buying` 8, `for fun` 6). No triple orders them into a tree. One of the 52 exists on
testnet (`Cybersecurity`).

ARP uses its own `in context of` on testnet (`0x61a88b9c372c0d164d2caf66947b67ed0fcb4c457178a271b6b3dc39fb1f8862`,
48 triples), with tree nodes as the context. The two predicates are different atoms.

### 1.5 What this adds up to

Three vocabularies exist next to ours, and none is a ready set of contexts for tools:

- **OASF** on chain is thin (55 domain atoms on 51 agents on mainnet), has no tree on chain, and is duplicated on testnet.
- **ARP's tree** is rich and is about exactly our kinds of things (756 skills), and lives on testnet only.
- **Sofia's contexts** are the only ones people use on mainnet (1,154 statements), and they are about web pages
  people visit, in a different triple shape.

What all three share with us is a handful of plain-word atoms that exist on both networks under the same id.
Proposal A is built on those.

---

## 2. Fit: which of the eight would a person honestly choose

Judged from each tool's own description (`described` in `src/lib/seed-items.ts`) against the line the dialog shows
for each context (`CONTEXT_WHEN`). One reader's judgment: nobody was asked.

- **yes**: the context's own line covers what the tool is used for.
- **loose**: it passes only as "a developer runs it", which says nothing about what it did.
- **none**: no line covers it; any choice would be a wrong word.

| Seed | Our label | Among the eight | Fit | Under A | Under B (child) |
|---|---|---|---|---|---|
| makenotion/notion-mcp-server | productivity | Knowledge / Productivity | yes | same | research, knowledge and productivity |
| stripe/agent-toolkit | payments | (AI / Coding by force) | **none** | Payments | payment |
| supabase/mcp | data | AI / Coding | loose | Infrastructure | data engineering and analytics |
| cloudflare/mcp-server-cloudflare | cloud | AI / Coding | loose | Infrastructure | devops and cloud infrastructure |
| atlassian/atlassian-mcp-server | productivity | Knowledge / Productivity | yes | same | research, knowledge and productivity |
| neondatabase/mcp-server-neon | data | AI / Coding | loose | Infrastructure | data engineering and analytics |
| hashicorp/terraform-mcp-server | cloud | AI / Coding | loose | Infrastructure | devops and cloud infrastructure |
| grafana/mcp-grafana | cloud | AI / Coding | loose | Infrastructure | devops and cloud infrastructure |
| browserbase/mcp-server-browserbase | web | (none) | **none** | Automation | tool use and automation |
| apify/apify-mcp-server | web | (Knowledge / Productivity by force) | **none** | Automation | tool use and automation |
| postmanlabs/postman-mcp-server | coding | AI / Coding | yes | same | software engineering |
| SonarSource/sonarqube-mcp-server | coding | AI / Coding | yes | same | software engineering |
| alchemyplatform/alchemy-mcp-server | crypto | Crypto / Onchain | yes | same | blockchain |
| paypal/paypal-mcp-server | payments | (none) | **none** | Payments | payment |
| zapier/zapier-mcp | productivity | Knowledge / Productivity | yes | same, or Automation | research, knowledge and productivity |
| webflow/mcp-server | web | (none) | **none** | Design | design |
| microsoft/mcp | cloud | AI / Coding | loose | Infrastructure | devops and cloud infrastructure |
| mondaycom/mcp | productivity | Knowledge / Productivity | yes | same | research, knowledge and productivity |
| figma/mcp-server-guide | media | (Entertainment by force) | **none** | Design | design |
| modelcontextprotocol/servers | coding | AI / Coding | yes | same | software engineering |
| github/github-mcp-server | coding | AI / Coding | yes | same | software engineering |
| microsoft/playwright-mcp | web | AI / Coding (testing) | yes | same, or Automation | software engineering |
| upstash/context7 | search | AI / Coding | yes | same | software engineering |
| getsentry/sentry-mcp | cloud | AI / Coding (debugging) | yes | same, or Infrastructure | devops and cloud infrastructure |
| 0xIntuition/intuition-mcp-server | crypto | Crypto / Onchain | yes | same | blockchain |
| anthropics/skills | coding | AI / Coding (its document skills: Knowledge / Productivity) | yes | same | software engineering |
| obra/superpowers | coding | AI / Coding | yes | same | software engineering |
| vercel-labs/agent-skills | coding | AI / Coding | yes | same | software engineering |
| vercel-labs/agent-browser | web | (none) | **none** | Automation | tool use and automation |
| mattpocock/skills | coding | AI / Coding | yes | same | software engineering |
| anthropics/claude-code, openai/codex, google-gemini/gemini-cli, cursor.com, cline/cline, Aider-AI/aider, sst/opencode (7) | coding | AI / Coding | yes | same | software engineering |
| elizaOS/eliza | coding | AI / Coding | yes | same | ai/ml engineering |
| coinbase/agentkit | crypto | Crypto / Onchain | yes | same | blockchain |
| coinbase/x402 | payments | Crypto / Onchain | yes | same, or Payments | payment |
| langchain-ai/langgraph, crewAIInc/crewAI, vercel/ai (3) | coding | AI / Coding | yes | same | ai/ml engineering |
| intuition-box/ARP | crypto | Crypto / Onchain or AI / Coding | yes | same | blockchain |

**Totals of 44: yes 31 (AI / Coding 23, Knowledge / Productivity 4, Crypto / Onchain 4), loose 6, none 7.**

- The seven with no answer are three groups: payments (Stripe, PayPal), browser and web data (Browserbase, Apify,
  agent-browser), design and site building (Figma, Webflow).
- The six loose ones are one group: cloud, databases, monitoring.
- The opposite problem is as real: 23 sure and 6 loose answers are the same word. "29 of 44 tools: AI / Coding"
  tells a reader nothing.
- Social, Entertainment, Agriculture, Energy and Safety / Identity are chosen for no seed.

**Items with people (testnet).** Luda: AI / Coding and Knowledge / Productivity, said by the one wallet. Captain
Dackie: Crypto / Onchain; it declares `defi`, `trading`, `blockchain` itself, so the choice fits. ARP: AI / Coding;
Crypto / Onchain would fit as well. None of the three is a case where nothing fits. Three items and one person
cannot show more.

**A second sample: ARP's 756 skills (§1.3).** Placed against the eight by their top-level node: video, image and
design (the largest cluster, over 300 skills) have only Entertainment, whose line ends "or other creative work";
marketing (105) and business (22) have nothing; infrastructure and devops (89 and 57) have only AI / Coding. It is
the same three gaps as in the seed list, plus marketing, found in a list we did not write.

The gap named in September, "Design / Creative" (`skill-domain-map.ts`, still `pending_canonical`), is confirmed.
Payments, automation and infrastructure are new since then: they come with MCP servers.

---

## 3. Two proposals

Both keep the eight atoms, the predicate (`is skilled in`), both sides, the tier rule and every existing statement
as they are. Neither needs a new predicate.

### Proposal A: four added top-level contexts (twelve in all)

Each one is an atom that **already exists on both networks under the same id** (plain-word atoms from the first
batch, `TextObject`, data = the word), and each is also a level-1 node of ARP's tree, so skills are already tagged
with it on testnet.

| Shown as | Atom (label on chain) | Atom id, mainnet and testnet | Already on it | Line in the dialog (draft) |
|---|---|---|---|---|
| Design | `design` | `0x1392c1e72e3408bd41c4d2b670e4ac4371ca30c1b92b43b15d8b25a6954cb066` | testnet: 93 `has tag`, 8 children in ARP's tree. Mainnet: nothing | Choose this when it worked for you on design: interfaces, images, video, a brand or a site's look. |
| Payments | `payment` | `0xdf8da6c901961b14f138e608273e9e2bd3556b8cc8dd26b93002eef1f0a62b21` | testnet: 2 children (card, card-payment), 17 skills below it. Mainnet: nothing | Choose this when it worked for you on taking or sending payments, invoices or checkout. |
| Infrastructure | `infrastructure` | `0x9e08c80d8ffa7aea2106af03322b54e621446749edc5789102bee4060e333885` | testnet: 89 skills tagged. Mainnet: nothing | Choose this when it worked for you on cloud, databases, deploys or monitoring. |
| Automation | `automation` | `0x39e20dc1a2c652c61c6038fa4c27eb04468c3e787dabd3d9944e01412b8a0564` | testnet: 19 `has tag`. Mainnet: 3 `has tag`, 2 `has category` (the OASF writer used this atom), 1 `enables` | Choose this when it worked for you on browsing, scraping or running steps across apps for you. |

With these, the seed list has no "none" and no "loose": Design 2, Payments 2, Automation 3, Infrastructure 6, and
six seeds on a border where a person may fairly pick either side (x402, Zapier, Playwright, Sentry, Supabase, Neon).

Considered and left out of the list:

- **Marketing** (`marketing`, `0x429b5cb9…0af3`, both networks, 105 skills on testnet): a real cluster among skills,
  but no seed and no listed item needs it. It waits (§4).
- **Capitalised or richer atoms on mainnet**: `Design` (`0xa1753a72…c629`, 8 triples), `Payments`
  (`0xb19cf709…ec02`, 17), Sofia's `Design & Visual Arts`. Each exists on one network only, so testnet would need a
  mint, and none is shared with ARP.
- **Four new atoms in the eight's style** ("Design / Creative", "Payments / Commerce", …), minted by the owner as
  Agriculture, Energy and Safety / Identity were. Better looking names, but it is a mint where an atom exists,
  against thesis §9.

**What changes**

- **Thesis.** §3 layer 1 and §4: "8 canonical buckets" becomes twelve canonical contexts; rule 2 (the object is a
  canonical context atom only, no free text) is unchanged. §7 and §8 mine 1 stay as written: nothing at the
  sub-category level is minted and the 17 stay frozen. §9 (reuse first) is followed.
- **Tier.** Nothing. `calculateAgentTier` counts distinct people across all contexts, so which context a person
  chose never changes a tier, the North Star or `agentsEstablished`.
- **Gate.** `GATE_AREAS` gains four names, so `area=` accepts four more values (matched without case, as today).
  No field, parameter or enum value changes: additions only. Decisions without `area` do not move.
- **Dialog.** The picker goes from 8 names to 12. It must stay names only in the grid (the Run B lesson: a line
  under every option pushed the amounts and the button off the first screen). Order: the contexts people already
  chose for this item first, then a fixed order. No pre-selection from the declared category: that would be the
  maker's word steering a person's statement.
- **/domains.** Twelve cards. The existing order (contexts with people first, the rest muted) already carries it:
  today 3 with people, 9 muted.
- **Copy.** Entertainment's line ("music, games, video, art or other creative work") gives creative work to Design
  and keeps what is made for fun. No statement changes meaning: Entertainment has no `is skilled in` statement on
  either network. Screens that say "the eight" say the number from the registry.
- **Smaller code effects, for the build that follows a yes.** `canonical-domains.ts` (four entries with
  `payload` = the word), a display name next to the on-chain label (`design` shown as "Design"), `CONTEXT_WHEN`,
  icons, `skill-domain-map.ts` (the pending "Design / Creative" resolves to `design`), the gate docs.
  `oasf-domain-map.ts` can stay: it maps what agents declare, and nothing forces a remap.

**What must be minted, and by whom.** Nothing ahead of time: all four atoms exist on mainnet and on testnet. The
statement itself (`[item] is skilled in [design]`) is created by the first person who says it, through the
FeeProxy, with the signatures the dialog already names. No owner transaction.

**What it does to the count when people are few.** Today nothing moves: no existing statement changes its object,
and one person is one person. Later, the cost is at the borders. Three people who used Supabase may say AI / Coding
twice and Infrastructure once: the tier is still Verified (three distinct people), but each context line is smaller,
and a caller who asks the gate for `minPeople=3&area=AI / Coding` is refused. Every added context adds border cases
(about six of 44 seeds here). That is the reason for four and not ten.

### Proposal B: child contexts under the eight, counted once per parent

A person may choose a child instead of the parent. The statement's object is the child's atom. For the parent, a
person counts once however many of its children they chose. The list, from ARP's level-1 domains (testnet ids):

| Parent | Child (label on chain) | Atom id | On mainnet? |
|---|---|---|---|
| AI / Coding | software engineering | `0x2148d51f1de615b712d4a8b348d601b91289e0052ae8b0654e4f74c1ccec0d25` | no |
| AI / Coding | devops and cloud infrastructure | `0x416630371d5cd67e9b97af1a014c5379f5322a90dcf674e70d23e4173baa812a` | no |
| AI / Coding | data engineering and analytics | `0x312bab2b67a53507019d9efec2d9e064ffd3535080a225830831c5605cb35a44` | no |
| AI / Coding | ai/ml engineering | `0x1669e5194f3ed3061be260df6f117440f1f33122b2bfb59bf88361d8da26c7ef` | no |
| AI / Coding | tool use and automation | `0xcd9ea87200504f1e5c8597c2d8cd481f0aa7440c0b36ab832c707acdbf951749` | no |
| Knowledge / Productivity | research, knowledge and productivity | `0x4030da27c2f03d3f6af25789258b06f87fb5141c9ab1cad330135a3e72e406e6` | no |
| Knowledge / Productivity | content, writing and marketing | `0x7257d4324e93877b59c21739a1e8da19f778b9c1da34b76e539eee87174c13ad` | no |
| Knowledge / Productivity | business and professional | `0xb0c35e9687306733d5fc10c6c7ce341fde148b940cce36fc124568cf32f0c27c` | no |
| Crypto / Onchain | blockchain | `0x5db3cc7f881c1f27b04b3e6e6bff0716735a233141a2a14ffca1490aa71e01cd` | no (mainnet has three other `blockchain` atoms) |
| Crypto / Onchain | payment | `0xdf8da6c901961b14f138e608273e9e2bd3556b8cc8dd26b93002eef1f0a62b21` | yes |
| Entertainment | design | `0x1392c1e72e3408bd41c4d2b670e4ac4371ca30c1b92b43b15d8b25a6954cb066` | yes |
| Entertainment | computer vision | `0xa85f16fdf2e7a4362d3a71493639bb4ab0e26be014a9b31f5719b0fcbdaf7d18` | no |
| Entertainment | audio & speech processing | `0xb14716c2ac981d645eca04ab145044a9969b045127366e269febab11802637bf` | no |
| Safety / Identity | cybersecurity | `0xcb723a2456c1cac0fdea0bdc849d13cbb2a74f76d9299a87de40979d244b5ab5` | no |
| Safety / Identity | governance, compliance and ethics | `0x7d2a089055513c79f2236a4312df59a380cf3a2bff5a72ea15bb41e3df987226` | no |

Fifteen children under five parents. Social has no child in either tree. Agriculture and Energy have OASF children
on chain (`crop_management`, `precision_agriculture`, `livestock_management`, `sustainable_farming`,
`agricultural_technology`; `energy_management`, `energy_storage`, `oil_and_gas`), used once or twice each by
ERC-8004 agents, and no listed thing needs them, so they are not in the list.

Two rows show where B does not solve the fit. `payment` under Crypto / Onchain is wrong for Stripe and PayPal: three
people who trust PayPal for payments would read "3 people: Crypto / Onchain" on the parent. `design` under
Entertainment has the September problem again, one level up. **B refines contexts that fit; it does not repair the
ones that are missing.** For those it needs A's contexts as parents anyway.

Which child belongs to which parent is a table in code, as `oasf-domain-map.ts` is (thesis §7: "we map, we don't
mint"). On-chain parent triples are optional and are for later.

**What changes**

- **Thesis.** §3 layer 1 gets a second level. §4 rule 2 changes: the object is a canonical context atom or a listed
  child. §7 says the sub-category plan is "frozen permanently" and §8 mine 1 says not to mint that level: B does not
  mint a taxonomy of ours, but on mainnet 13 of the 15 children do not exist, so the first people would create them.
  The owner would have to rewrite both lines knowingly.
- **Tier.** The rule does not change (distinct people across everything). The reader does: every per-context group
  needs the fold to the parent, and two new rules have to be written and tested. One: the dust floor stays per
  statement, so 0.01 split over two children counts in neither. Two: a wallet that trusts one child and is against
  another under the same parent, what is it for the parent? (Today's "one wallet, one side" is per statement.)
- **Gate.** `area=<parent>` must count people on its children, once each: that changes a tally a test pins to
  `countedAttesters`. `area=<child>` is new. `areas[]` stays at parent level and a child breakdown is a new key
  (additions only). More to explain to a caller: the same question now has two honest counts.
- **Dialog.** Two steps before signing, the context and then, optionally, the part of it. Every person gets one
  more decision. The North Star rule is that a new surface must shorten the path to three people; this lengthens it.
- **/domains.** A parent card with child lines under it; a child's list is a page of its own.

**What must be minted, and by whom.** On testnet, nothing: all fifteen exist. On mainnet, 13 child atoms do not
exist. Either the first person to choose one creates it (one extra signature for that person, the mechanism that
exists for the eight), or the owner creates the 13 beforehand. On-chain parent links would need the predicate atom
`is a sub-domain of` on mainnet (it is not there) and 15 triples, from the owner's wallet, and a decision whether we
write into the predicate ARP defined before ARP itself is on mainnet. With the table in code, none of that is needed.

**What it does to the count when people are few.** The parent's number is exactly today's number: nobody is lost
and nobody is counted twice. The child lines are the problem: with one person, fifteen lines read "0" and at most
two read "1", and that stays so for a long time. A screen of zeros under every context says "nobody is here" fifteen
more times.

---

## 4. Recommendation

**Do A, with those four, and nothing of B yet.**

1. A repairs what is broken today: 13 of 44 seeds (7 with no answer, 6 loose) get an honest word, and the largest
   cluster in ARP's skills (design, video, image) stops being filed under Entertainment.
2. It costs nothing on chain and nothing in the rules: four atoms that exist on both networks, no mint, no owner
   transaction, the tier and the North Star untouched, the gate changed by additions only.
3. It is the same choice ARP's tree made, with the same atoms. If B comes later, the children of `design`,
   `payment`, `infrastructure` and `automation` are already hanging under them on testnet.
4. B is a second level for a first level that has one person in it. It changes the thesis where the thesis says
   "frozen permanently", adds a step before signing, adds two counting rules, and its source tree is not on mainnet.
5. The owner's goal, contexts that fit MCP servers, skills, tools and agents, is met by A for every seed. What B
   would add is resolution inside AI / Coding (23 seeds in one word). That is real, and it is a problem of having
   many people, which we do not have.

**What should wait until there are more people** (the thresholds are my suggestion; the owner sets them):

- **Child contexts (B)**: until one context's list holds about 25 things with people, so that a split makes a
  list readable, and until ARP's tree is on mainnet. Start with AI / Coding only, five children, the table in code.
- **Marketing as a thirteenth context**: when the first marketing skill or tool is on the list with a person.
  The atom is ready on both networks.
- **Hiding Agriculture and Energy from the picker**: they have no statement on either network and fit no seed, but
  they are what ERC-8004 agents with `agriculture` and `energy` map to. With one person there is no evidence either way.
- **On-chain parent links** (`is a sub-domain of`) and anything written into ARP's tree.
- **Meeting Sofia's contexts** (`Tech & Dev`, `Design & Visual Arts`, …): a different shape and mainnet only. Worth
  a second look if AgentScore goes to mainnet, since those are the only contexts people there already use.
- **Splitting media** (video, image, audio as their own contexts): Design carries them until it is crowded.

**For the owner to decide**

1. A, B, or stay with the eight.
2. If A: these four, or fewer. The smallest honest set is three (Design, Payments, Automation: the seven with no
   answer); Infrastructure is the one that only repairs "loose".
3. Whether a context may be shown under a display name ("Design") while the gate's `area` stays the on-chain label
   (`design`). The alternative is four new atoms minted in the eight's style, which I do not recommend.

## How this was read

- Indexer GraphQL on both networks, read-only queries, 250 rows a page; counts are of indexed triples on 2026-12-15.
- "Live position" in §1.1 is the indexer's `positions.shares > 0`; the app's own reader also replays deposits and
  redemptions, and for these four statements both agree with what `/domains` shows.
- Who a writer wallet is (Intuition's ERC-8004 sync, Sofia's fee proxy) is inferred from what it wrote. The ids and
  counts do not depend on it.
- The fit in §2 is a judgment from descriptions. It should be checked against what the first real people choose.
