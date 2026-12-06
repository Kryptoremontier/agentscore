/**
 * The two bonding curves AgentScore uses on Intuition's MultiVault (Etap 10a).
 *
 * Curve 1 ("Linear Curve") is the protocol's default: atoms, skills, claims, IntuForge and backing
 * on an agent's own vault stay there, and every position made before Etap 10a is there.
 *
 * Curve 2 ("Offset Progressive Curve") is where every NEW Trust position goes (thesis P7): its
 * share price rises with supply, so a person who trusts before others agree can gain when they do.
 * Measured on testnet 13579 (docs/NEW_CORE_PLAN.md §7.6): 0.04 tTRUST through the FeeProxy with
 * `curveId 2` gives the first person 0.038145 shares on curve 2.
 *
 * The curve never changes who counts: a person is a wallet with live shares on any curve
 * (lib/attestation-reader.ts), and thresholds are in tTRUST put in, never in shares.
 */

/** The protocol's default curve. */
export const DEFAULT_CURVE_ID = 1n

/** The curve of every new Trust position: FeeProxy `deposit` and `createTriples` on `is skilled in` triples. */
export const TRUST_CURVE_ID = 2n

/** Every curve a Trust position can be on: the ones made before Etap 10a (1) and the new ones (2). */
export const TRUST_CURVES: readonly bigint[] = [DEFAULT_CURVE_ID, TRUST_CURVE_ID]
