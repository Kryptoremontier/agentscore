'use client'

import { useAccount } from 'wagmi'
import Link from 'next/link'
import {
  Target, TrendingUp, Crown, Shield,
  Flame, Eye, Sparkles, BookOpen, ChevronRight, Star, Lock, CheckCircle2,
} from 'lucide-react'
import { PageBackground } from '@/components/shared/PageBackground'
import { EvaluatorBadge } from '@/components/shared/EvaluatorBadge'
import { cn } from '@/lib/cn'
import { EVALUATOR_TIER_CONFIG, type EvaluatorProfile, type EvaluatorTier } from '@/lib/evaluator-score'
import { PersonName } from '@/components/shared/PersonName'
import {
  EVALUATOR_VOUCHED_COLUMN, EVALUATOR_VOUCHED_COLUMN_TIP, EVALUATOR_NOT_NEEDED_TIP, EVALUATOR_LEGEND,
  evaluatorCappedTip, evaluatorVouchedTip,
} from '@/lib/people-copy'

// One column template for the header and the rows. From sm up the Vouched and Picks columns are wide
// enough for their headers; they used to be 44 px each, and "ATTESTED" ran into "PICKS" (Etap 5b).
const TABLE_GRID = 'grid grid-cols-[44px_1fr_90px_68px_68px_48px_44px] sm:grid-cols-[44px_1fr_90px_68px_68px_80px_56px]'
// Narrow columns' headers: tighter type on a phone so they fit 44–48 px.
const HEAD_NARROW = 'text-[9px] sm:text-[10px] font-semibold text-[#7A838D] uppercase tracking-normal sm:tracking-widest'

const TIER_ICONS: Record<EvaluatorTier, React.ElementType> = {
  newcomer: Shield,
  scout:    Eye,
  analyst:  BookOpen,
  oracle:   Sparkles,
  sage:     Crown,
}

const TIER_HEX: Record<EvaluatorTier, string> = {
  newcomer: '#7A838D',
  scout:    '#38B6FF',
  analyst:  '#A78BFA',
  oracle:   '#C8963C',
  sage:     '#2ECC71',
}

const EVALUATOR_GUIDES = [
  {
    icon: TrendingUp,
    color: '#C8963C',
    rgb: '200,150,60',
    title: 'Your stake can count more',
    desc: 'A stronger track record gives your future stakes more influence in trust scoring.',
  },
  {
    icon: Target,
    color: '#2EE6D6',
    rgb: '46,230,214',
    title: 'Accuracy builds reputation',
    desc: 'Back agents that keep trust, or challenge agents that lose it, to improve your evaluator weight.',
  },
  {
    icon: Flame,
    color: '#2ECC71',
    rgb: '46,204,113',
    title: 'Good picks move you up',
    desc: 'Consistent, correct signals help you climb from Newcomer toward Sage.',
  },
]

const TIER_GUIDES: Record<EvaluatorTier, {
  headline: string
  detail: string
}> = {
  newcomer: {
    headline: 'Start here',
    detail: 'Make your first few picks and build history.',
  },
  scout: {
    headline: 'Getting active',
    detail: 'Enough activity to start measuring accuracy.',
  },
  analyst: {
    headline: 'Reliable signals',
    detail: '60%+ accuracy after at least 5 picks.',
  },
  oracle: {
    headline: 'Expert evaluator',
    detail: '75%+ accuracy after at least 10 picks.',
  },
  sage: {
    headline: 'Top reputation',
    detail: '85%+ accuracy after at least 20 picks.',
  },
}

function TierIcon({ tier, size = 14 }: { tier: EvaluatorTier; size?: number }) {
  const Icon = TIER_ICONS[tier]
  return <Icon style={{ width: size, height: size, color: TIER_HEX[tier] }} />
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) return (
    <div className="w-7 h-7 rounded-full flex items-center justify-center"
      style={{ background: 'rgba(200,150,60,0.18)', border: '1px solid rgba(200,150,60,0.5)', boxShadow: '0 0 10px rgba(200,150,60,0.3)' }}>
      <Crown className="w-3.5 h-3.5" style={{ color: '#C8963C' }} />
    </div>
  )
  if (rank === 2) return (
    <div className="w-7 h-7 rounded-full flex items-center justify-center"
      style={{ background: 'rgba(176,190,197,0.12)', border: '1px solid rgba(176,190,197,0.35)' }}>
      <Crown className="w-3.5 h-3.5 text-[#B0BEC5]" />
    </div>
  )
  if (rank === 3) return (
    <div className="w-7 h-7 rounded-full flex items-center justify-center"
      style={{ background: 'rgba(205,127,50,0.12)', border: '1px solid rgba(205,127,50,0.35)' }}>
      <Crown className="w-3.5 h-3.5 text-[#CD7F32]" />
    </div>
  )
  return (
    <div className="w-7 h-7 flex items-center justify-center">
      <span className="text-[#7A838D] font-mono text-sm">{rank}</span>
    </div>
  )
}

function AccuracyBar({ accuracy }: { accuracy: number }) {
  const pct = Math.round(accuracy * 100)
  const color = accuracy >= 0.8 ? '#2ECC71'
    : accuracy >= 0.6 ? '#C8963C'
    : accuracy >= 0.4 ? '#EAB308'
    : '#EF4444'
  return (
    <div className="w-full h-1 rounded-full mt-1.5" style={{ background: 'rgba(255,255,255,0.06)' }}>
      <div
        className="h-full rounded-full transition-all duration-700"
        style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${color}80, ${color})` }}
      />
    </div>
  )
}

function getWeightColor(weight: number): string {
  if (weight >= 1.3) return '#2ECC71'
  if (weight >= 1.1) return '#C8963C'
  if (weight >= 1.0) return '#B5BDC6'
  return '#EF4444'
}

function getAccuracyColor(accuracy: number): string {
  if (accuracy >= 0.8) return '#2ECC71'
  if (accuracy >= 0.6) return '#C8963C'
  if (accuracy >= 0.4) return '#EAB308'
  return '#EF4444'
}

/** initialData null = the leaderboard read failed (not "no evaluators"). */
export function EvaluatorsClient({ initialData: data }: { initialData: EvaluatorProfile[] | null }) {
  const initialData = data ?? []
  const { address } = useAccount()

  const myEntry = address
    ? initialData.find(e => e.address.toLowerCase() === address.toLowerCase())
    : undefined
  const myRank = myEntry ? initialData.indexOf(myEntry) + 1 : 0

  return (
    <PageBackground image="wave" opacity={0.2}>
      <div className="pt-24 pb-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">

          {/* ── Header ──────────────────────────────────────────────────── */}
          <div className="text-center mb-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium mb-5"
              style={{ background: 'rgba(200,150,60,0.12)', border: '1px solid rgba(200,150,60,0.3)', color: '#C8963C' }}>
              <Target className="w-3.5 h-3.5" />
              ACCURACY-WEIGHTED STAKING
            </div>

            <h1 className="text-4xl mb-3 font-extrabold tracking-display leading-display">
              <span style={{ background: 'linear-gradient(135deg,#C8963C,#E8B84B)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                Evaluator Leaderboard
              </span>
            </h1>
            <p className="text-[#7A838D] max-w-xl mx-auto text-sm leading-relaxed" data-page-purpose>
              Your track record as a staker becomes your reputation. Evaluators who
              consistently back agents that maintain trust earn higher staking weight.
            </p>
          </div>

          {/* ── My rank banner ───────────────────────────────────────────── */}
          {address && myEntry && myRank > 0 && (
            <div className="mb-5 px-5 py-3.5 rounded-xl flex items-center justify-between"
              style={{ background: 'rgba(200,150,60,0.08)', border: '1px solid rgba(200,150,60,0.25)' }}>
              <div className="flex items-center gap-3">
                <Star className="w-4 h-4 text-[#C8963C]" />
                <span className="text-sm text-[#B5BDC6]">Your ranking</span>
                <EvaluatorBadge profile={myEntry} size="sm" />
              </div>
              <span className="font-bold text-[#C8963C]">#{myRank} of {initialData.length}</span>
            </div>
          )}

          {address && !myEntry && (
            <div className="mb-5 px-5 py-3.5 rounded-xl flex items-center justify-between"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <div className="flex items-center gap-3">
                <Target className="w-4 h-4 text-[#7A838D]" />
                <span className="text-sm text-[#7A838D]">Stake on agents to earn your evaluator rank</span>
              </div>
              <Link href="/agents" className="flex items-center gap-1 text-xs text-[#C8963C] hover:text-[#E8B84B] transition-colors">
                Browse agents <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
          )}

          {/* ── Guide cards ──────────────────────────────────────────────── */}
          <div className="mb-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
            {EVALUATOR_GUIDES.map(item => (
              <div key={item.title} className="px-4 py-3.5 rounded-xl flex items-start gap-3"
                style={{ background: `rgba(${item.rgb},0.06)`, border: `1px solid rgba(${item.rgb},0.18)` }}>
                <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
                  style={{ background: `rgba(${item.rgb},0.12)`, border: `1px solid rgba(${item.rgb},0.25)` }}>
                  <item.icon className="w-4 h-4" style={{ color: item.color }} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold mb-1" style={{ color: item.color }}>{item.title}</p>
                  <p className="text-[11px] text-[#8F98A3] leading-snug">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>

          {/* ── Table ────────────────────────────────────────────────────── */}
          <div className="rounded-2xl overflow-hidden"
            style={{ background: 'rgba(13,15,17,0.9)', border: '1px solid rgba(200,150,60,0.15)' }}>

            {/* Header */}
            <div className={`${TABLE_GRID} gap-2 px-5 py-3 border-b border-white/5`}
              style={{ background: 'rgba(200,150,60,0.04)' }}>
              <span className="text-[10px] font-semibold text-[#7A838D] uppercase tracking-widest text-center">#</span>
              <span className="text-[10px] font-semibold text-[#7A838D] uppercase tracking-widest">Evaluator</span>
              <span className="text-[10px] font-semibold text-[#7A838D] uppercase tracking-widest text-right">Accuracy</span>
              <span className="text-[10px] font-semibold text-[#7A838D] uppercase tracking-widest text-right">Weight</span>
              <span className="text-[10px] font-semibold text-[#7A838D] uppercase tracking-widest text-right" title="Realized + unrealized P&L on evaluator positions">P&L</span>
              <span className={`${HEAD_NARROW} text-center`} title={EVALUATOR_VOUCHED_COLUMN_TIP}>{EVALUATOR_VOUCHED_COLUMN}</span>
              <span className={`${HEAD_NARROW} text-right`}>Picks</span>
            </div>

            {data === null ? (
              <div className="py-20 text-center text-[#7A838D]">
                <Target className="w-8 h-8 mx-auto mb-3 opacity-20" />
                <p className="text-sm">Couldn’t read the evaluator leaderboard — try again in a minute</p>
              </div>
            ) : initialData.length === 0 ? (
              <div className="py-20 text-center text-[#7A838D]">
                <Target className="w-8 h-8 mx-auto mb-3 opacity-20" />
                <p className="text-sm">No evaluator data found on testnet yet</p>
              </div>
            ) : initialData.map((e, i) => {
              const rank = i + 1
              const isMe = address && e.address.toLowerCase() === address.toLowerCase()
              const accuracyPct = Math.round(e.adjustedAccuracy * 100)
              const tierHex = TIER_HEX[e.evaluatorTier]
              const wColor = getWeightColor(e.evaluatorWeight)
              const aColor = getAccuracyColor(e.adjustedAccuracy)
              const isTop3 = rank <= 3
              const initials = e.address.slice(2, 4).toUpperCase()
              const isGated = e.rawEvaluatorWeight > 1.0 && e.meetsAttestationThreshold === false
              const attestationChecked = e.meetsAttestationThreshold !== null && e.meetsAttestationThreshold !== undefined

              return (
                <div
                  key={e.address}
                  className={cn(
                    `${TABLE_GRID} gap-2 px-5 py-3.5 border-b border-white/[0.04] transition-all`,
                    isMe
                      ? 'bg-[#C8963C]/[0.06] hover:bg-[#C8963C]/[0.09]'
                      : isTop3
                        ? 'bg-white/[0.015] hover:bg-white/[0.03]'
                        : 'hover:bg-white/[0.025]',
                  )}
                >
                  {/* Rank */}
                  <div className="flex items-center justify-center">
                    <RankBadge rank={rank} />
                  </div>

                  {/* Identity */}
                  <div className="min-w-0 flex flex-col justify-center">
                    <div className="flex items-center gap-2 mb-0.5">
                      <div className="w-7 h-7 rounded-full flex-shrink-0 flex items-center justify-center text-[10px] font-bold font-mono"
                        style={{
                          background: isMe ? 'rgba(200,150,60,0.22)' : `${tierHex}14`,
                          border: `1px solid ${isMe ? 'rgba(200,150,60,0.4)' : `${tierHex}30`}`,
                          color: isMe ? '#C8963C' : tierHex,
                        }}>
                        {initials}
                      </div>

                      <Link
                        href={`/profile/${e.address}`}
                        className={cn(
                          'font-mono text-sm truncate hover:underline underline-offset-2 transition-colors',
                          isMe ? 'text-[#C8963C] font-semibold' : 'text-[#B5BDC6] hover:text-white',
                        )}
                      >
                        <PersonName wallet={e.address} />
                      </Link>

                      {isMe && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded font-medium"
                          style={{ background: 'rgba(200,150,60,0.15)', color: '#C8963C', border: '1px solid rgba(200,150,60,0.3)' }}>
                          you
                        </span>
                      )}

                      <TierIcon tier={e.evaluatorTier} size={12} />

                      {e.streakCount > 2 && (
                        <span className="hidden sm:inline-flex items-center gap-0.5 text-[10px] font-medium"
                          style={{ color: '#C8963C' }}>
                          <Flame className="w-2.5 h-2.5" />
                          {e.streakCount}
                        </span>
                      )}
                    </div>

                    <AccuracyBar accuracy={e.adjustedAccuracy} />
                  </div>

                  {/* Accuracy */}
                  <div className="text-right flex flex-col items-end justify-center">
                    <span className="text-sm font-bold tabular-nums" style={{ color: aColor }}>
                      {accuracyPct}%
                    </span>
                    <span className="text-[10px] text-[#7A838D]">
                      {e.goodPicks}/{e.totalPositions}
                    </span>
                  </div>

                  {/* Weight */}
                  <div className="text-right flex items-center justify-end gap-1">
                    <span
                      className={cn('text-sm font-bold tabular-nums', isGated && 'line-through text-xs')}
                      style={{ color: isGated ? '#7A838D' : wColor }}
                    >
                      {e.evaluatorWeight.toFixed(2)}×
                    </span>
                  </div>

                  {/* P&L */}
                  <div className="text-right flex items-center justify-end">
                    {e.walletPNL && e.walletPNL.totalCostBasis > 0 ? (
                      <span
                        className="text-xs font-bold tabular-nums"
                        style={{ color: e.walletPNL.pnlPercent >= 0 ? '#2ECC71' : '#EF4444' }}
                        title={`Unrealized: ${e.walletPNL.totalUnrealized >= 0 ? '+' : ''}${e.walletPNL.totalUnrealized.toFixed(3)} tTRUST · Realized: ${e.walletPNL.totalRealized.toFixed(3)} tTRUST`}
                      >
                        {e.walletPNL.pnlPercent >= 0 ? '+' : ''}{e.walletPNL.pnlPercent.toFixed(1)}%
                      </span>
                    ) : (
                      <span className="text-xs text-[#7A838D]">—</span>
                    )}
                  </div>

                  {/* Vouched (the attestation gate) */}
                  <div className="flex items-center justify-center">
                    {!attestationChecked ? (
                      <span className="text-[10px] text-[#7A838D]">—</span>
                    ) : isGated ? (
                      <span
                        title={evaluatorCappedTip(e.rawEvaluatorWeight)}
                        className="inline-flex items-center gap-0.5"
                      >
                        <Lock className="w-3 h-3 text-[#7A838D]" />
                        <span className="text-[10px] text-[#7A838D]">{e.attestationCount}/1</span>
                      </span>
                    ) : e.meetsAttestationThreshold ? (
                      <span
                        title={evaluatorVouchedTip(e.attestationCount ?? 0)}
                        className="inline-flex items-center gap-0.5"
                      >
                        <CheckCircle2 className="w-3 h-3 text-[#2ECC71]" />
                        <span className="text-[10px] text-[#2ECC71]">{e.attestationCount}</span>
                      </span>
                    ) : (
                      <span className="text-[10px] text-[#7A838D]" title={EVALUATOR_NOT_NEEDED_TIP}>✓</span>
                    )}
                  </div>

                  {/* Picks */}
                  <div className="text-right flex items-center justify-end">
                    <span className="text-sm text-[#B5BDC6] tabular-nums">{e.totalPositions}</span>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Legend for the weight and Vouched columns (Etap 5b Run 2) */}
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 px-1 text-[11px] text-[#7A838D]" data-testid="evaluators-legend">
            <span className="inline-flex items-center gap-1.5">
              <span className="line-through tabular-nums">1.40×</span> — {EVALUATOR_LEGEND.struck}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-3 h-3" /> <span className="tabular-nums">0/1</span> — {EVALUATOR_LEGEND.lock}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3 h-3 text-[#2ECC71]" /> — {EVALUATOR_LEGEND.check}
            </span>
          </div>

          {/* ── Tier guide ───────────────────────────────────────────────── */}
          <div className="mt-5 rounded-2xl p-5 sm:p-6" style={{ background: 'rgba(255,255,255,0.035)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#7A838D]">Evaluator path</p>
                <h2 className="mt-2 text-xl font-semibold text-white">Climb tiers by making accurate picks.</h2>
              </div>
              <p className="max-w-sm text-sm leading-relaxed text-[#8F98A3]">
                Higher tiers can unlock stronger staking weight, so reputation comes from quality, not just activity.
              </p>
            </div>

            <div className="mt-5 grid grid-cols-2 sm:grid-cols-5 gap-2">
            {(Object.entries(EVALUATOR_TIER_CONFIG) as [EvaluatorTier, typeof EVALUATOR_TIER_CONFIG[EvaluatorTier]][]).map(([tier, cfg]) => {
              const hex = TIER_HEX[tier]
              const guide = TIER_GUIDES[tier]
              return (
                <div key={tier} className="px-3 py-3 rounded-xl text-center"
                  style={{ background: `${hex}0D`, border: `1px solid ${hex}2E` }}>
                  <div className="flex items-center justify-center mb-1.5">
                    <TierIcon tier={tier} size={16} />
                  </div>
                  <p className="text-xs font-semibold mb-0.5" style={{ color: hex }}>{cfg.label}</p>
                  <p className="text-[10px] font-medium text-[#B5BDC6] leading-tight">{guide.headline}</p>
                  <p className="mt-1 text-[10px] text-[#7A838D] leading-tight">{guide.detail}</p>
                </div>
              )
            })}
            </div>
          </div>

        </div>
      </div>
    </PageBackground>
  )
}
