# AGENTSCORE — CORE THESIS
> Product constitution · v1.1 (v1.0 2026-06-21 + ERC-8004 addendum 2026-07-22, merged 2026-08-27)
> Author: kryptoremontier · STATUS: binding — every product and code decision must be
> consistent with this document. Core sections (1–4) change by explicit decision, never by drift.
> Agents (Cursor / INTU / advisors): read this before proposing strategy or architecture.

---

## 1. THE QUESTION WE ANSWER

billy (Intuition CEO), publicly, twice: *"Domain ontology is the biggest unsolved
piece — someone must build it on-chain"* and *"Interpretation pattern: whose
attestations are official — someone must start. That establishes the root of trust."*

Combined into one user question:

**"Whom should I believe that agent X is good in domain Y — and how do I know?"**

This is AgentScore's ONLY question. Every tab, score, and pixel either answers it
or should not exist. Ecosystem support: wieedze/matt_chain ("global agent score =
wrong unit", "best DeFi agent ≠ best research agent", "reputation is a property of
relationships"); Zet ("a list is a pair of atoms — compute lists on top of any
couple"; minimal identity on-chain, context off-chain). The official ERC-8004
launch (§7) made this framing the ecosystem's own headline: "who reputes the reputer?"

## 2. WHY NOBODY ANSWERS IT (measured, not assumed)

Mainnet recons (June 2026): categories ∩ reputation = 0/41 entities; trusts graph
is a star (1 wallet = 57%); evaluated by / opposes / refutes = 0 triples;
"agent X is good in domain Y according to trusted Z" = **not one row existed**.
The data layer billy asks about was EMPTY — a market gap, not an obstacle.
AgentScore therefore cannot be a reader of data that doesn't exist: **it must be
the place where that data is CREATED.**

## 3. THE UNIQUE STRUCTURE: AGENTSCORE TRUST STACK

```
LAYER 3 — INTERPRETATION ("whose attestations count")
  Trust tiers: T1 seed curators · T2 your own circle · T3 everyone.
  Score is a function of the chosen tier. No single global score.
LAYER 2 — ATTESTATIONS ("who claims what, with what stake")
  The canonical data unit (§4), created IN AgentScore via FeeProxy.
  Plus (v1.1): AgentScore as an ERC-8004 Trust Provider publishing
  its computed scores via the official provider pattern (§7).
LAYER 1 — ONTOLOGY ("which domains exist")
  The canonical buckets (the entries of the registry, `src/lib/canonical-domains.ts`:
  their number is the registry's length, never typed here) as the human display lens, CURATING A MAPPING onto
  the official OASF taxonomy (v1.1 pivot — see §7; we no longer mint
  mid-level taxonomy ourselves). Junk filter + atom-dedup (refineSkillTriples)
  as the read discipline for a fragmented graph.
```

Nobody else has all three: ARP has a staking fragment of L2; curator 0x665e3192
had a fragment of L1; ERC-8004 providers (Helixa, AsterPay) publish scores without
domain scoping or community attestation surface. **AgentScore = the only full stack.**

## 4. THE CANONICAL DATA UNIT — AN ATTESTATION

```
TRIPLE:    [item] — is skilled in — [canonical context]
TRUST    (FOR: the triple's vault):      "it worked for me, for this trust context"
AGAINST  (its counter-vault):            "it didn't work for me, for this trust context"
EACH POSITION HAS A WALLET → that wallet IS the person speaking
```

Rules: (1) reuse `is skilled in` 0xe332e7d6… (cross-network, never mint a new
competence predicate); (2) object = canonical domain atom ONLY, no free text in
the UI — cleanliness at the source; (3) the attester is EXPOSED, never hidden —
"5 attestations" always expands to "by whom"; (5) sybil resistance at the base:
dedup by wallet (distinct attesters), a fully-redeemed position is not an attestation.

Which atoms are canonical is the registry (`src/lib/canonical-domains.ts`), and how many there are is
its length (Etap 14e added four that already existed on both networks under the same id; see
`docs/TRUST_CONTEXTS_V2.md`). Rule (2) is unchanged: the object is always one of those atoms. A context
may be SHOWN under a display name ("Design / Creative" for the atom `design`); the statement names the
atom, and the atom's own label is one click away wherever the display name is shown.

(4) The negative side of a claim is its counter-vault: a person who used the item and for whom
it did not work. `reported for` + the safety taxonomy stays for a different statement — "this is
harmful" — and is shown on its own line, never mixed into either count.

(6) One wallet, one side. Per context, a wallet counts on the side where it holds shares. A
wallet with live shares on both sides of one triple, on any curves, counts on neither.

(7) Speak about what you used. The app asks every person to confirm they used the item before
they sign. It cannot prove use, and never claims that it did.

## 5. TABS = USER QUESTIONS

- **DOMAINS** — "I need an agent for domain X: who is verified and BY WHOM?"
  ✓ Attested section (staked claims, visible authors) strictly separated from
  Ecosystem signals (unweighted tags). Live since 2026-08-27 (Etap 2a).
- **AGENTS** — "Should I trust this one: good at what, who stands behind it,
  any reports?" Attest Competence = the primary action (Etap 1, live).
- **CURATORS (future)** — "Whose attestations mean something?" (evaluator score).
- **ATTEST FLOW (function, the heart)** — find-or-create-then-stake via FeeProxy;
  every attestation = a data row the ecosystem lacks + revenue.

## 6. HONESTY WITH SPARSE DATA (iron rule)

No data = **"Unverified"** + "be the first" CTA — never a fake score. Empty
states are growth engines. Score is layered (feature-flagged): v1 = distinct
attesters × stake → v2 = + attester quality (evaluator score) → v3 =
+ personalized trust-rank (Trust Flow Engine, when the graph matures).
Statistical discipline (adopted from the technocore audit, matching this
section's spirit): null ≠ 0.0; every ratio ships with its window size;
shrinkage for small samples.

Agent tiers. An agent's tier is derived only from attestations: distinct live attesters (wallets with shares > 0 on attestation triples) and tTRUST attested on those triples. Backing on the agent's atom vault never changes its tier. Verified: ≥ 3 attesters and ≥ 0.1 tTRUST. Trusted: ≥ 2 attesters and ≥ 0.05 tTRUST. Otherwise Unverified. A single wallet can never lift an agent above Unverified.

Both sides (Etap 10a + Etap 11, P3). People for: distinct wallets with live shares on an item's attestation triples, on any curve (positions made before Etap 10a are on curve 1, new ones on curve 2). People against: distinct wallets with live shares on their counter-vaults. **Disputed**: at least 2 people against, at least 0.05 tTRUST behind them, and at least one in three of everyone who spoke. A Disputed item is never Established or Verified: in the API its `tier` is `unverified` with `disputed: true`; on screen it reads Disputed. Otherwise the ladder is unchanged. A single wallet can never lift an item above Unverified and can never make it Disputed. Past the dust floor (0.01 tTRUST), amounts decide nothing: 1 tTRUST and 0.04 tTRUST are one person. Amounts are the tTRUST a person put in and has not redeemed, never the current value of a position. A person counts toward the tier and toward Disputed after 7 full days of holding; from the first minute they are shown, with the date they start to count.

How this is counted (the same on both sides): the dust floor is per trust context and is a 0.01 tTRUST deposit; amounts are never shares; the 7 days run from the first deposit after the person's last full exit from that side. "Everyone who spoke" is the people who count, on both sides.

**Early is rewarded; money never counts** (Etap 10a, P7). Positions on an item's statements use Intuition's Offset Progressive Curve, so a person who trusts, or is against, an item before others agree can gain when they do. This is the protocol's own reward for being early. It never changes the count: the tier, Disputed and the gate count distinct people only, and past the dust floor the amount decides nothing. A person who redeems stops counting from that moment, and their record keeps the dates. AgentScore never pays anyone for a decision; any gain comes from the protocol, from people who later agreed. A gain is paid from the deposits of people who came later; when early people redeem, later positions are worth less. AgentScore shows both, before a person signs.

Labels on screen (Etap 8a; the rule above is unchanged): the app uses Intuition's words — people *trust* an agent for a *trust context* (an attestation, on-chain) — so the middle rung reads **Established**, not "Trusted", which fought the verb ("1 person trusts it · not Trusted"). Unverified · Established · Verified on screen = `unverified` · `trusted` · `verified` in the API, unchanged. Established (`trusted` in the API): at least 2 people and 0.05 tTRUST. Etap 11 adds a fourth word on screen, **Disputed**, which is not a fourth API value: `tier: "unverified"` with `disputed: true`. The two buttons read **Trust** ("it worked for me") and **Against** ("it didn't work for me").

## 7. THE ERC-8004 LAYER (v1.1 — what changed 2026-07-21)

Intuition shipped the official ERC-8004 reputation layer: ~100-agent cohort as
canonical Atoms (`same as` → CAIP), the 4-triple provider pattern
(`has trust provider` / `has trust assessment` / `provided by` + mutable JSON at
a resolver URL), stakeable provider credibility, and the **OASF taxonomy**
(137 skills + 205 domains, `has category` hierarchy) as the official agent
classification. Consequences:

- **L1 pivot: we MAP, we don't mint.** The 17-subcategory minting plan is
  FROZEN permanently. Buckets sit above OASF as a display lens; the mapping
  table (OASF → bucket) is code, pattern = skill-domain-map.
- **Semantic split that keeps our L2 intact:** `has tag {oasf}` = what an agent
  DECLARES; `is skilled in + stake` = what the community ATTESTS. Both valid,
  different things.
- **AgentScore as Trust Provider (Etap 2b, needs Partner API key):** publish our
  computed scores ONLY via the official provider pattern (resolver JSON with
  dimensions + Ed25519 signature + "highest version that verifies" rollback
  rule). Never as direct mutable triples. AsterPay = the reference shape;
  Helixa's inconsistent subject anchoring = the anti-pattern.
- **L3 confirmed empty:** one bot wallet stakes uniformly on every provider
  edge of both launch partners — no organic provider-credibility market yet.
  Our interpretation tiers remain undeveloped terrain.
- **Testnet canon is itself fragmented** (duplicate OASF atoms, orphaned
  documented IDs, hierarchy on residue atoms): consume canon with
  dual-resolution + fold-to-representative. Never trust a single documented
  term_id on testnet without verification.

## 8. MINES (do not step on)

1. Do NOT mint the 17 subcategories (frozen — OASF covers the level).
2. Do NOT mint a new competence predicate (reuse is skilled in).
3. Do NOT write mutable scores as direct triples (provider pattern only).
4. Testnet OASF/trust-pattern atoms: dual-resolution always (duplicates exist).
5. Do NOT return to the abandoned 15-fold raw-atom batch (June).
6. Fully-redeemed positions are not attestations (code enforces this).
7. "Renders on a route" ≠ "reachable by a user" — verify the real user path,
   on the deployed preview, both viewports.

## 9. WHAT WE DON'T DO

No fake scores. No flat-reputation race with ARP (we answer "good at WHAT and
according to WHOM"). No duplicate minting — reuse-first, recon before mint.
No mixing attested signal with ecosystem noise. No hiding the "who".

## 10. ROADMAP (status 2026-08-27)

- **Etap 1 ✅** Attest Flow MVP — live, E2E-verified, first attestation on-chain
  2026-07-11 (Luda → Knowledge/Productivity, triple 0x54c64639…).
- **Etap 2a ✅** DOMAINS Attested section — live in production (301f0d2).
- **Agent-surface track (from the technocore audit, in progress):**
  REPO_MAP → public machine-readable surface (llms.txt + content negotiation on
  existing score endpoints + SKILL.md + agent.json; reuse /agents/:id/trust and
  /agents/:id/card — do not duplicate routes).
- **Engagement signals (technocore Etap 3): phase B PARKED by recon verdict
  (2026-09-03)** — 100% of agents null in a 90-day window; reciprocity does
  not map to a stake-on-claim substrate (closest proxy: co-staking).
  Re-run the recon when (i) ≥10 real registered agents have ≥3 distinct
  non-self stakers in a rolling 90d window, OR (ii) ≥20 attested
  (agent, domain) pairs have ≥3 distinct attesters each. Bottleneck is
  Attest Flow adoption, not signal math.
- **Etap 2b** (blocked on Partner API key application — postponed, tracked):
  provider identity + resolver JSON (with signature + anti-rollback).
- **Etap 2c** ERC-8004 cohort in DOMAINS via OASF→bucket mapping; attest flow
  targeting cohort agents (zero overlap today = we build the first bridges).
- **Etap 3-5** AGENTS profile per thesis · interpretation tiers + CURATORS ·
  identity predicates (incl. did:key claimed→verified via on-chain reverse proof).
- **Housekeeping debt:** INTU's stash (verify graphql-client/domain-data liveness
  BEFORE applying), bucket-source unification TODO (4af870e), Next.js bump +
  npm audit, docs upkeep.
- **Future (not started): persisted score-history snapshots.** The timeline
  endpoint's scoreHistory used to fabricate a synthetic curve; fixed to one
  real point + `historyStatus: 'not_recorded'` (2026-09-04). A real score
  trend needs periodic snapshots (cron + storage) — separate feature, not built.

## 11. THE THESIS IN ONE SENTENCE

**AgentScore is the first full trust stack for AI agents: a curated ontology
lens over the official taxonomy (L1), staked attestations with visible authors
created in-app plus provider-published scores (L2), interpreted through a
chosen circle of trust (L3) — a working answer to "whom to believe that agent X
is good in domain Y", in an ecosystem where identity proves WHO and AgentScore
says WHETHER IT'S WORTH IT.**
