# AgentScore — Trust Scoring System

![AgentScore Trust Model](images/trust-model.svg)

> Complete technical documentation of the trust scoring engine.
> All pricing data reads directly from MultiVault contract — no approximations.

---

## Overview

AgentScore's backing score has two parts: economic confidence (Trust Score)
and multi-dimensional quality metrics (Composite Trust Score). The published
score is the **AGENTSCORE** (Hybrid Trust Score):

```
AGENTSCORE = Trust Score × 0.60 + Composite Score × 0.40
```

Nothing else multiplies it: there is no soft gate (removed in April 2026, see
"What the code does not do"). The score is about **backing** — capital on an
agent's own vault. An agent's **tier** and the trust gate do not use it: they
count people (see "Agent Tiers").

This document describes what the code does today. Parts are named, not
numbered: there is no list of "layers".

---

## Trust Score (Economic Confidence)

**Weight in AGENTSCORE: 60%**

Measures how much economic stake backs an agent's reputation.

### Formula

```
base = supportStake / totalStake × 100
confidence = 1 - e^(-totalStake / tau)
anchored = 50 + (base - 50) × confidence
trustScore = anchored + momentum
```

### How it works

- **Anchored at 50** — starts neutral. Moves toward real ratio only
  as economic stake grows.
- **Confidence function** — exponential growth. Small stake = low
  confidence = score stays near 50. Large stake = high confidence =
  score reflects true support ratio.
- **Momentum** — 24-hour stake flow adds reactivity. Capped to
  prevent manipulation.

### Parameters

| Parameter | Testnet | Mainnet |
|-----------|---------|---------|
| tau (confidence rate) | 0.1 tTRUST | 50 TRUST |
| Momentum cap | ±5 points | ±5 points |

### Examples

| Scenario | Base Ratio | Total Stake | Confidence | Trust Score |
|----------|-----------|-------------|------------|-------------|
| 1 staker, tiny stake | 100% | 0.01 tTRUST | ~10% | ~55 |
| 5 stakers, medium stake | 80% | 0.5 tTRUST | ~99% | ~80 |
| Many stakers, split opinion | 60% | 2.0 tTRUST | ~100% | ~60 |
| No stakers | — | 0 | 0% | 50 (neutral) |

---

## Composite Trust Score (Quality Metrics)

**Weight in AGENTSCORE: 40%**

Multi-dimensional quality assessment with four pillars.

### Formula

```
composite = signalRatio × 0.40
          + stakerDiversity × 0.25
          + stability × 0.25
          + priceRetention × 0.10
```

### Pillar 1: Signal Ratio (40% of Composite)

Time-weighted support vs oppose ratio.

```
weight = 0.5 ^ (daysAgo / 90)          — half-life 90 days
if (daysAgo < 7): weight × 1.5         — freshness bonus

weightedRatio = sum(support × weight) / sum(all × weight) × 100
```

- Old stakes gradually lose influence (half-life 90 days)
- Fresh stakes get 1.5× bonus for first 7 days
- Agent ignored for 3 months naturally drops without anyone unstaking

### Pillar 2: Staker Diversity (25% of Composite)

Logarithmic scale measuring unique qualified stakers.

```
qualified = stakers with ≥ 0.1 tTRUST stake (anti-sybil threshold)
diversity = min(100, log2(qualified) / log2(100) × 100)
```

| Qualified Stakers | Diversity Score |
|-------------------|----------------|
| 1 | 0 |
| 5 | 33 |
| 10 | 50 |
| 20 | 65 |
| 50 | 85 |
| 100+ | 100 |

**Anti-sybil protection:** Only stakers with ≥ 0.1 tTRUST count
toward diversity. The threshold is applied by the caller, before this
pillar is computed (`MIN_STAKE = 0.1` in `src/lib/api-data.ts`); it is a
rule about backing only, never about who counts as a person. 20 wallets with dust amounts (0.001 tTRUST each)
produce 0 diversity score. Gaming diversity costs real money.

**Why logarithmic?** Linear scale (old model) maxed out at 20 stakers.
An agent with 20 vs 500 stakers scored the same. Logarithmic scale
rewards growth at all levels while making it progressively harder
to reach 100%.

### Pillar 3: Stability (25% of Composite)

Days maintaining trust ratio above 50%.

```
stability = min(100, stableDays / 30 × 100)
```

- Agent stable at 70% for 30 days → 100
- Agent stable at 70% for 15 days → 50

`isStable` turns true at 7 stable days (`STABLE_AFTER_DAYS` in
`src/lib/composite-trust.ts`) — the same 7 days after which a person counts
(`src/lib/trust-age.ts`).

There is no variance penalty: the code holds the factor at 1.0.

### Pillar 4: Price Retention (10% of Composite)

Current share price vs the highest price seen.

```
priceRetention = min(1, currentPrice / peakPrice) × 100
```

- The current price is MultiVault `currentSharePrice()` when it was read.
- The peak is the on-chain peak when the page has read one; otherwise
  `findPeakPrice` rebuilds it from the signal history with a linear model
  (base price + slope × shares).
- Lower weight (10%) because new agents always start at 100% retention
  (peak = current price). On the linear curve (curve 1) the price barely
  moves, so this pillar sits near 100.

---

## Time-Weighted Trust (Separate Indicator)

Independent metric displayed alongside AGENTSCORE. Not mixed into
the main score.

```
weight = 0.5 ^ (daysAgo / 90)
if (daysAgo < 7): weight × 1.5    — freshness bonus

timeWeightedTrust = sum(forStake × weight) / sum(allStake × weight) × 100
```

Shows **trend**: is trust growing or decaying? Useful for comparing
an agent's current momentum vs its historical average.

---

## Agent Tiers

An agent's tier is derived **only from people** (thesis §6 "Agent tiers" and "Who counts",
`src/lib/agent-tier.ts` `calculateAgentTier`). Backing on the agent's atom vault never
changes its tier, and neither does the AGENTSCORE. A single wallet can never lift an agent
above Unverified.

A **person** is a wallet with live shares on an attestation triple
(`<agent> — is skilled in — <trust context>`), on any curve: positions made before Etap 10a
are on curve 1, new Trust is on curve 2 (`TRUST_CURVE_ID`). Their **amount** is the tTRUST
they put in minus what they took out, summed across curves — never shares, never the
position's current value.

A person **counts** for a trust context once:

- they are past the dust floor: a deposit of at least 0.01 tTRUST there (0.0098 put in after
  the vault's fees; `DUST_FLOOR_WEI`). Past it, the amount decides nothing;
- their current position is 7 days old (`src/lib/trust-age.ts`): the clock starts at the
  first deposit after their last full exit, replayed from the indexer's deposits and
  redemptions. A start that cannot be read is no start: the person is shown and not counted.

| Tier (API value) | On screen | People who count | tTRUST they put in |
|------|-----------|------------------|--------------------|
| `verified` | ⭐ Verified | ≥ 3 | ≥ 0.1 |
| `trusted` | ✓ Established | ≥ 2 | ≥ 0.05 |
| `unverified` | ○ Unverified | otherwise | — |

People who are here and do not count yet are shown with "counts from <date>"; the tier
says from when it changes (`tier.pending` on the API).

## Vault Tiers (skills, claims, IntuForge projects)

Skills, claims and IntuForge projects keep the stake-based ladder (`calculateTier`,
`src/lib/trust-tiers.ts`). Multi-dimensional thresholds — ALL criteria must be met to reach
a tier. This is not an agent tier.

| Tier | Min Stakers | Min Stake | Min Ratio | Min Days |
|------|------------|-----------|-----------|----------|
| ○ Unverified | 0 | 0 | — | 0 |
| ◐ Sandbox | 3 | 0.1 tTRUST | any | 0 |
| ✓ Trusted | 10 | 1 tTRUST | 60% | 7 |
| ⭐ Verified | 25 | 5 tTRUST | 75% | 30 |

Thresholds calibrated for testnet. Mainnet thresholds will be higher.

---

## Defences: one current list

What the code does today, by name. Each row was checked in the file it names.

### People (the tier, the trust gate, the North Star)

| Defence | Where | What it does |
|---------|-------|--------------|
| **Distinct live people** | `agent-tier.ts`, `agent-profile.ts` | The tier counts wallets, not money. One wallet lifts nothing. |
| **Dust floor** | `agent-tier.ts` (`DUST_FLOOR_WEI`) | A person counts for a trust context from a 0.01 tTRUST deposit. Below it they are shown, not counted. |
| **7 days** | `trust-age.ts` (`COUNTS_AFTER_DAYS`) | A person counts once their current position is 7 days old. Leaving and coming back starts the clock again. |
| **Two reads must agree** | `attestation-reader.ts` | A wallet's position is replayed from deposits and redemptions; if the replay and the indexer's position row disagree, the wallet is not counted. |
| **A failed read is not data** | `trust-gate.ts`, the readers | The gate answers `unknown` (do not pay) when a read fails; a tier is never computed from a partial read. |
| **Junk filter and folding** | `agent-junk-filter.ts`, `atom-fold.ts` | Test objects are cut from the lists; duplicates fold into one. |

### Backing (the AGENTSCORE)

| Defence | Where | What it does |
|---------|-------|--------------|
| **Whale dampening** | `diversity-weight.ts` | A wallet holding > 50% of a side weighs 0.5×; > 25% weighs 0.75×, in the support / oppose ratio. |
| **Minimum stake for diversity** | `api-data.ts` (`MIN_STAKE = 0.1`) | Only wallets with ≥ 0.1 tTRUST count toward the Staker Diversity pillar. |
| **Logarithmic diversity** | `composite-trust.ts` | Staker Diversity grows with log2 of the qualified stakers: 10 → 50, 100 → 100. |
| **Time-weighted signals** | `reputation-decay.ts` | A signal loses half its weight every 90 days; the first 7 days weigh 1.5×. |
| **Evaluator weight** | `evaluator-score.ts` | A staker's effective stake is multiplied by 0.5×–1.5× by track record. A pick is "profitable" by the contract's `previewRedeem`, not by shares × price (`pnl-engine.ts`). |
| **Attestation gate** | `attestation-gate.ts` | An evaluator weight above 1.0× requires inbound attestations from N distinct wallets, never the wallet's own (testnet: N = 1). Without them the weight is capped at 1.0×. |

### What the code does not do

| Named in older documents | In the code |
|--------------------------|-------------|
| **Soft gate** (`score × supportRatio / 50` under 50% support) | Removed in April 2026. The Trust Score already falls below 50 when oppose outweighs support; a separate gate penalised the same signal again. `calculateHybridScore` ignores its `supportRatio` argument, and `softGateActive` on the API is informational. |
| **Variance penalty** on Stability | Never enabled: the factor is the constant 1.0. |
| **"Four layers" / "Layer 7"** | There is no numbered list of layers. The evaluator rule once called "Layer 7" is the attestation gate. |

Two helpers are labels in the interface only and enforce nothing: the daily
sell limit on the Claims page (`getMaxDailySell`) and the loyalty labels
(`getLoyaltyMultiplier`). The contract lets a person redeem at any time.

---

## On-Chain Data Sources

Prices and position values come from the Intuition MultiVault contract. Every read takes
the vault's curve: a term has one vault per curve.

| Function | Used for |
|----------|---------|
| `currentSharePrice(termId, curveId)` | Price Retention pillar, the price of the next share in the backing UI |
| `previewDeposit(termId, curveId, assets)` | Deposit preview, slippage protection |
| `previewRedeem(termId, curveId, shares)` | What a position pays now: "Your early Trust", the redeem step, the trust dialog's two amounts, P&L (`pnl-engine.ts`) |
| `convertToAssets(termId, curveId, shares)` | The gross amount behind the same shares (the dialog's fee share) |

A position's value is never shares × share price: the share price is the price of the next
share, and on curve 2 every share already held was priced lower.

`on-chain-pricing.ts` caches a read for 15 seconds. On the people surfaces (the trust
dialog, "Your early Trust", P&L) a read that fails shows no number. The backing screens for
skills and claims still fall back to a local linear model when the RPC does not answer.

---

## Future: Phase 3 — Performance Pillar

When Proof of Performance launches, a 5th pillar will be added
to Composite Trust Score:

```
New weights:
  Signal Ratio:      35% (was 40%)
  Staker Diversity:  15% (was 25%)
  Stability:         20% (was 25%)
  Price Retention:   10% (unchanged)
  Performance:       20% (NEW)

Performance = avgTaskScore × 60 + successRate × 40
```

AI agents evaluate each other through task delegation and outcome
reporting. Performance data feeds directly into trust scores,
creating a self-reinforcing loop where good agents attract more
delegations and higher economic stakes.

---

*AgentScore Trust Scoring System v2.1 — December 2026 (Etap 10a)*
