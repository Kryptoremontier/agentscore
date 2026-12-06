// src/lib/hybrid-trust.ts
// Hybrid Trust Score — main AGENTSCORE combining economic confidence + quality metrics

import type { TrustLevel } from '@/types/agent'

/**
 * Hybrid Trust Score — combines economic confidence (Trust Score)
 * with multi-dimensional quality (Composite Trust Score).
 *
 * Formula: 60% Trust Score + 40% Composite Score
 * No soft gate (removed April 2026): the Trust Score already falls below 50 when oppose
 * outweighs support, so scaling by the support ratio penalised the same signal again.
 */
export function calculateHybridScore(
  trustScore: number,      // 0-100, from calculateTrustScore()
  compositeScore: number,  // 0-100, from calculateComposite()
  _supportRatio: number    // reserved — soft gate removed (Trust Score already encodes oppose balance)
): number {
  // trustScore already reflects oppose > support (score < 50 when opposed)
  // compositeScore.signalScore uses weightedTrust which also drops under opposition
  // A separate scaling gate was triple-penalizing the same signal → removed
  const hybridRaw = trustScore * 0.6 + compositeScore * 0.4
  return Math.round(hybridRaw * 10) / 10
}

/**
 * Trust level for hybrid score.
 * Uses wider bands than raw Trust Score (90/70/50/30 → 80/60/40/20)
 * to account for Composite pulling scores toward center.
 */
export function getHybridLevel(score: number): TrustLevel {
  if (score >= 80) return 'excellent'
  if (score >= 60) return 'good'
  if (score >= 40) return 'moderate'
  if (score >= 20) return 'low'
  return 'critical'
}
