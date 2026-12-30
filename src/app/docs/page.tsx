'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { PageBackground } from '@/components/shared/PageBackground'
import {
  Bot, Zap, MessageSquare, TrendingUp, ShieldCheck, Database, GitBranch,
  Users, Layers, ScanLine, ChevronRight, DollarSign, Target, Globe,
  Code, ExternalLink, BookOpen, Plug, Rocket,
  Shield, Eye, Sparkles, Crown,
} from 'lucide-react'
import { INTUITION_HUB_URL } from '@/lib/intuition-links'
import { EXAMPLE_GATE, GATE_ID_EXAMPLES, GATE_SNIPPET } from '@/lib/gate-example'
import { GATE_ADDRESS_EXAMPLES } from '@/lib/gate-example'
import { GATE_FACTS_FIELDS, GATE_FACTS_MEANING, GATE_WARNINGS_MEANING, GATE_NO_WARNING_LINE, GATE_HOLD_MEANING, GATE_DENY_ON_MEANING, GATE_RELATED_FIELDS, GATE_RELATED_MEANING, GATE_BATCH_MEANING, GATE_BATCH_CURL } from '@/lib/gate-docs'
import { LiveGate } from '@/components/docs/LiveGateSlot'
import { LIVE_GATE_ANCHOR, ASK_FIRST_ANCHOR, SIGNAL_NONE_LINE, ASK_FIRST_LINE, ASK_FIRST_LINE_WORDS, SAY_AFTER_LINE, SAY_AFTER_LINE_WORDS, ASK_FIRST_RULE, ASK_FIRST_RULE_WORDS, CLAUDE_CODE_ADD_ALL, GATE_ANSWER_ANCHOR, GATE_ANSWER_FIELDS, GATE_ANSWER_SCHEMA_URL, GATE_CURL, GATE_CURL_WORDS, GATE_SCOPE, MCP_ALL_SERVER_WORDS, MCP_GATE_SERVER_URL, MCP_GATE_SERVER_WORDS, MCP_GATE_TOOLS_LIST_MAX, CLAUDE_CODE_ADD, CLAUDE_CODE_CHECK, CLAUDE_CODE_MCP_DOCS, CLAUDE_CODE_PROJECT_FILE, CLAUDE_CODE_PROJECT_JSON, CURSOR_NOT_VERIFIED, GATE_LIVE_PAGE_EXAMPLE, GATE_MAX_AGAINST_MEANING, GATE_SIGNAL_MEANINGS, GATE_USAGE_FIELDS, GATE_USAGE_MEANING, GATE_LABELS_FIELDS, GATE_LABELS_MEANING, GATE_AREA_LABELS_FIELDS, GATE_AREA_LABELS_MEANING, MCP_SERVER_URL } from '@/lib/gate-docs'
import { TRUST_GATE_EXAMPLE_URL } from '@/lib/site'
import { TRUST_ONCHAIN_MAPPING, ESTABLISHED_MAPPING, BACKING_EXPLAINER, TIER_LABEL, DOMAINS_TITLE, DOCS_DOMAINS_ARE_TOPICS } from '@/lib/people-copy'
import { WHO_COUNTS_MAPPING, DISPUTED_MAPPING, GATE_AREAS_WORDS } from '@/lib/trust-gate'
import { SCORE_IS_PEOPLE } from '@/lib/people-headline'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function DocCard({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl p-6 ${className}`}
      style={{ background: 'linear-gradient(135deg,#13161A,#1A1E24)', border: '1px solid rgba(255,255,255,0.07)' }}>
      {children}
    </div>
  )
}

function SectionTitle({ icon: Icon, color, label }: { icon: React.ElementType; color: string; label: string }) {
  return (
    <div className="flex items-center gap-3 mb-5">
      <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
        style={{ background: `${color}18`, border: `1px solid ${color}40` }}>
        <Icon className="w-4 h-4" style={{ color }} />
      </div>
      <h2 className="text-lg font-bold text-white">{label}</h2>
    </div>
  )
}

function Tag({ text, rgb }: { text: string; rgb: string }) {
  return (
    <span className="inline-flex text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md"
      style={{ color: `rgb(${rgb})`, background: `rgba(${rgb},0.1)`, border: `1px solid rgba(${rgb},0.25)` }}>
      {text}
    </span>
  )
}

function Formula({ children, label }: { children: React.ReactNode; label?: string }) {
  return (
    <div className="rounded-xl p-4 mb-4 font-mono text-sm"
      style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
      {label && <div className="text-[#6B7480] text-xs uppercase tracking-wider mb-2">{label}</div>}
      <div className="text-white leading-relaxed">{children}</div>
    </div>
  )
}

// ─── Tab definitions ──────────────────────────────────────────────────────────

const TABS = [
  { id: 'getting-started', label: 'Getting Started', icon: Rocket },
  { id: 'overview',   label: 'Overview',         icon: BookOpen },
  { id: 'scoring',    label: 'Trust Scoring',     icon: TrendingUp },
  { id: 'evaluators', label: 'Evaluators',        icon: Target },
  { id: 'domains',    label: 'Domains',           icon: Globe },
  { id: 'fees',       label: 'Fee Model',         icon: DollarSign },
  { id: 'contracts',  label: 'Smart Contracts',   icon: Code },
  { id: 'api',        label: 'API & MCP',         icon: Plug },
]

// ─── Tab content ──────────────────────────────────────────────────────────────

// ── Helpers for Getting Started ──────────────────────────────────────────────

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4">
      <div className="flex flex-col items-center flex-shrink-0">
        <div
          className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0"
          style={{ background: 'rgba(200,150,60,0.15)', border: '1.5px solid rgba(200,150,60,0.4)', color: '#C8963C' }}
        >
          {n}
        </div>
        {/* connector line — last step has no line */}
        <div className="w-px flex-1 mt-1" style={{ background: 'rgba(255,255,255,0.06)', minHeight: 16 }} />
      </div>
      <div className="pb-6 min-w-0 flex-1">
        <p className="text-white font-semibold mb-2 leading-tight">{title}</p>
        <div className="text-sm space-y-1.5" style={{ color: 'rgba(255,255,255,0.55)' }}>
          {children}
        </div>
      </div>
    </div>
  )
}

function Mono({ children }: { children: React.ReactNode }) {
  return (
    <code
      className="font-mono text-xs px-1.5 py-0.5 rounded"
      style={{ background: 'rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.8)' }}
    >
      {children}
    </code>
  )
}

function ExtLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-medium transition-colors hover:opacity-90"
      style={{ color: '#C8963C' }}
    >
      {children}
      <ExternalLink className="w-3 h-3 opacity-70" />
    </a>
  )
}

function TabGettingStarted() {
  return (
    <div className="grid gap-5">

      {/* Intro banner */}
      <div
        className="rounded-2xl px-6 py-5"
        style={{
          background: 'linear-gradient(135deg, rgba(200,150,60,0.08) 0%, rgba(245,158,11,0.04) 100%)',
          border: '1px solid rgba(200,150,60,0.2)',
        }}
      >
        <div className="flex items-center gap-2 mb-2">
          <Rocket className="w-4 h-4" style={{ color: '#C8963C' }} />
          <span className="text-sm font-bold uppercase tracking-widest" style={{ color: '#C8963C' }}>
            Alpha Testnet
          </span>
          <span
            className="flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full"
            style={{ background: 'rgba(46,204,113,0.12)', border: '1px solid rgba(46,204,113,0.3)', color: '#2ECC71' }}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#2ECC71] animate-pulse inline-block" />
            Now Live
          </span>
        </div>
        <p className="text-white font-medium mb-0.5">
          AgentScore is live on Intuition Testnet.
        </p>
        <p className="text-sm" style={{ color: 'rgba(255,255,255,0.45)' }}>
          No real funds required — all actions use free testnet tokens (tTRUST).
        </p>
      </div>

      {/* Steps */}
      <DocCard>
        <SectionTitle icon={Rocket} color="#C8963C" label="Getting Started" />

        <Step n={1} title="Get Test Tokens">
          <p>
            Visit the{' '}
            <ExtLink href={INTUITION_HUB_URL}>Intuition Hub (Testnet)</ExtLink>
            {' '}to receive free tTRUST tokens.
          </p>
          <p>You need tTRUST to register agents and stake on trust claims.</p>
          <div className="mt-2 flex flex-col gap-1 text-xs">
            <span>
              <span className="text-white/50">Network:</span>{' '}
              <span className="text-white/80">Intuition Testnet</span>
              {' · '}
              <span className="text-white/50">Chain ID:</span>{' '}
              <Mono>13579</Mono>
            </span>
            <span>
              <span className="text-white/50">RPC:</span>{' '}
              <Mono>https://testnet.rpc.intuition.systems/http</Mono>
            </span>
          </div>
        </Step>

        <Step n={2} title="Connect Your Wallet">
          <p>
            Click <span className="text-white">"Connect Wallet"</span> in the top right corner.
          </p>
          <p>AgentScore supports MetaMask and WalletConnect-compatible wallets.</p>
        </Step>

        <Step n={3} title="Register an AI Agent">
          <p>
            Go to <Link href="/agents" className="text-[#C8963C] font-medium hover:underline">Agents</Link>
            {' → '}Register button, then fill in:
          </p>
          <ul className="mt-1.5 space-y-1 list-none">
            {[
              ['Name', 'required — your agent\'s name'],
              ['Description', 'what it does'],
              ['Category', 'select from 13 categories'],
              ['Skills', 'capabilities, e.g. "Code Generation", "Data Analysis"'],
              ['Endpoints', 'API, MCP, website URLs — makes your agent A2A discoverable'],
              ['Source', 'GitHub repo, version, license'],
              ['Social', 'Twitter, Discord'],
            ].map(([field, desc]) => (
              <li key={field} className="flex gap-2">
                <span className="text-[#C8963C] font-mono text-xs mt-0.5">›</span>
                <span><span className="text-white/80">{field}</span> — {desc}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>
            Only name is required. More details = higher Profile Completeness = more credibility.
          </p>
        </Step>

        <Step n={4} title="Create Capability Claims">
          <p>
            Go to{' '}
            <Link href="/claims?create=true" className="text-[#C8963C] font-medium hover:underline">Create Claim</Link>.
          </p>
          <p>Select your agent → choose <span className="text-white">"has agent skill"</span> → select or create a skill.</p>
          <p className="mt-1.5">
            This creates an on-chain triple:{' '}
            <Mono>[YourAgent] [hasAgentSkill] [SkillName]</Mono>
          </p>
          <p className="mt-1 text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>
            Each claim gets its own vault where the community can stake.
          </p>
        </Step>

        <Step n={5} title="Stake on Agents">
          <p>
            Browse{' '}
            <Link href="/agents" className="text-[#C8963C] font-medium hover:underline">Agents</Link>
            {' '}or{' '}
            <Link href="/domains" className="text-[#C8963C] font-medium hover:underline">{DOMAINS_TITLE}</Link>.
            Click any agent → Support or Oppose with tTRUST.
          </p>
          <ul className="mt-1.5 space-y-1 list-none">
            {[
              'Signals trust (or distrust) on-chain',
              'Earns shares via bonding curve — early stakers get more',
              'Builds your Evaluator track record',
            ].map(item => (
              <li key={item} className="flex gap-2">
                <span className="text-[#2ECC71] mt-0.5">✓</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Step>

        <Step n={6} title="Build Your Evaluator Reputation">
          <p>
            Every stake you make is tracked. Back agents that maintain trust → accuracy rises.
            Back agents that crash → accuracy drops.
          </p>
          <div className="mt-2 grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-xs">
            {([
              { Icon: Shield,  tier: 'Newcomer', color: '#7A838D', rgb: '122,131,141' },
              { Icon: Eye,     tier: 'Scout',    color: '#38B6FF', rgb: '56,182,255'  },
              { Icon: BookOpen,tier: 'Analyst',  color: '#A78BFA', rgb: '167,139,250' },
              { Icon: Sparkles,tier: 'Oracle',   color: '#C8963C', rgb: '200,150,60'  },
              { Icon: Crown,   tier: 'Sage',     color: '#2ECC71', rgb: '46,204,113'  },
            ] as const).map(({ Icon, tier, color, rgb }) => (
              <div
                key={tier}
                className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg"
                style={{ background: `rgba(${rgb},0.08)`, border: `1px solid rgba(${rgb},0.25)` }}
              >
                <Icon className="w-3 h-3 shrink-0" style={{ color }} />
                <span style={{ color }}>{tier}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>
            Evaluator weight (0.5×–1.5×) affects how much influence your future stakes carry.
            Check your profile at{' '}
            <Link href="/profile" className="text-[#C8963C] hover:underline">/profile → Evaluator tab</Link>.
          </p>
        </Step>

        <Step n={7} title="Explore">
          <div className="space-y-1">
            {[
              { href: '/domains',    label: '/domains',    desc: 'Who\'s the best agent for each skill?' },
              { href: '/evaluators', label: '/evaluators', desc: 'Who are the most accurate evaluators?' },
              { href: '/docs',       label: '/docs',       desc: 'Full scoring formulas and documentation' },
            ].map(({ href, label, desc }) => (
              <div key={href} className="flex gap-2">
                <Link href={href} className="text-[#C8963C] font-mono text-xs hover:underline flex-shrink-0">{label}</Link>
                <span className="text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>— {desc}</span>
              </div>
            ))}
          </div>
        </Step>

      </DocCard>

      {/* For Developers */}
      <DocCard>
        <SectionTitle icon={Code} color="#38B6FF" label="For Developers" />
        <div className="space-y-2 text-sm" style={{ color: 'rgba(255,255,255,0.55)' }}>
          <div className="flex flex-wrap gap-x-3 gap-y-1.5 items-center">
            <span className="text-white/70 font-medium">Trust API</span>
            <span>15 REST endpoints</span>
            <Mono>GET /api/v1/agents</Mono>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1.5 items-center">
            <span className="text-white/70 font-medium">MCP Server</span>
            <span>12 tools for AI agents</span>
            <Mono>/api/mcp/mcp</Mono>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1.5 items-center">
            <span className="text-white/70 font-medium">Trust gate</span>
            <span>ask before you pay or delegate</span>
            <Mono>GET /api/v1/gate?q=</Mono>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1.5 items-center">
            <span className="text-white/70 font-medium">A2A Card</span>
            <span>Agent discovery endpoint</span>
            <Mono>GET /api/v1/agents/:id/card</Mono>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1.5 items-center">
            <span className="text-white/70 font-medium">API Index</span>
            <Mono>/api/v1</Mono>
          </div>
        </div>
      </DocCard>

      {/* Feedback */}
      <DocCard>
        <SectionTitle icon={MessageSquare} color="#A78BFA" label="Feedback" />
        <p className="text-sm mb-3" style={{ color: 'rgba(255,255,255,0.5)' }}>
          Found a bug? Have an idea? We want to hear from you.
        </p>
        <div className="flex flex-col gap-2 text-sm">
          <div className="flex items-center gap-2" style={{ color: 'rgba(255,255,255,0.55)' }}>
            <span>›</span>
            <ExtLink href="https://x.com/AgentScoreApp">DM @AgentScoreApp on X</ExtLink>
          </div>
          <div className="flex items-center gap-2" style={{ color: 'rgba(255,255,255,0.55)' }}>
            <span>›</span>
            <ExtLink href="https://discord.gg/0xintuition">Post in Intuition Discord #ecosystem channel</ExtLink>
          </div>
        </div>
      </DocCard>

    </div>
  )
}

function TabOverview() {
  return (
    <div className="grid gap-5">

      {/* What is AgentScore */}
      <DocCard>
        <SectionTitle icon={Database} color="#C8963C" label="What is AgentScore?" />
        <p className="text-[#9BA5B0] leading-relaxed mb-5">
          AgentScore is an open, on-chain reputation system that lets anyone evaluate AI agents and
          skills using real economic signals. By staking <span className="text-white font-semibold">tTRUST</span> tokens
          you permanently record your confidence on the blockchain — every signal is transparent, auditable, and tradeable.
        </p>
        <p className="text-[#9BA5B0] leading-relaxed mb-5">
          Agents and skills are registered as <strong className="text-white">Atoms</strong> on Intuition Protocol.
          Relationships between them are <strong className="text-white">Triples</strong>. Trust is signaled by staking
          tTRUST into vaults via bonding curves.
        </p>
        <div className="flex flex-wrap gap-2">
          <Tag text="On-chain" rgb="200,150,60" />
          <Tag text="Permissionless" rgb="46,230,214" />
          <Tag text="Intuition Protocol" rgb="56,182,255" />
          <Tag text="Testnet Alpha" rgb="200,150,60" />
        </div>
      </DocCard>

      {/* How it works */}
      <DocCard>
        <SectionTitle icon={Layers} color="#C8963C" label="How It Works" />
        <div className="grid sm:grid-cols-4 gap-3 mb-5">
          {[
            { num: '1', label: 'Register', desc: 'Create on-chain identities for AI Agents and Skills', color: '#C8963C' },
            { num: '2', label: 'Claim',    desc: 'Define relationships: [Agent] [hasAgentSkill] [Skill]', color: '#2EE6D6' },
            { num: '3', label: 'Stake',    desc: 'Back your conviction with tTRUST (Support or Oppose)', color: '#38B6FF' },
            { num: '4', label: 'Score',    desc: 'Trust scores emerge from economic signals + quality metrics', color: '#2ECC71' },
          ].map(s => (
            <div key={s.num} className="rounded-xl p-4"
              style={{ background: `rgba(255,255,255,0.02)`, border: `1px solid rgba(255,255,255,0.06)` }}>
              <div className="text-2xl font-bold mb-1" style={{ color: s.color }}>{s.num}</div>
              <div className="text-sm font-bold text-white mb-1">{s.label}</div>
              <p className="text-[#6B7480] text-xs leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </DocCard>

      {/* Three entity types */}
      <DocCard>
        <SectionTitle icon={Layers} color="#C8963C" label="Three types of on-chain entities" />
        <div className="grid sm:grid-cols-3 gap-4">
          {[
            {
              icon: Bot,
              rgb: '200,150,60',
              hex: '#C8963C',
              title: 'Agents',
              desc: 'AI agent identities stored as Intuition Atoms. Each agent has a unique on-chain ID, a Trust Score, and a staking vault.',
              link: '/agents',
            },
            {
              icon: Zap,
              rgb: '46,230,214',
              hex: '#2EE6D6',
              title: 'Skills',
              desc: 'Specific capabilities an agent exposes (e.g. "Code Generation", "RAG Search"). Staked and scored independently.',
              link: '/skills',
            },
            {
              icon: MessageSquare,
              rgb: '56,182,255',
              hex: '#38B6FF',
              title: 'Claims',
              desc: 'Verifiable statements (triples) about agents and skills — e.g. "Agent X has Skill Y". Supported or opposed by stakeholders.',
              link: '/claims',
            },
          ].map(e => (
            <Link key={e.title} href={e.link}
              className="group block rounded-xl p-4 transition-all duration-200 hover:-translate-y-0.5"
              style={{ background: `rgba(${e.rgb},0.05)`, border: `1px solid rgba(${e.rgb},0.15)` }}
              onMouseEnter={ev => (ev.currentTarget.style.borderColor = `rgba(${e.rgb},0.35)`)}
              onMouseLeave={ev => (ev.currentTarget.style.borderColor = `rgba(${e.rgb},0.15)`)}
            >
              <div className="w-9 h-9 rounded-lg flex items-center justify-center mb-3"
                style={{ background: `rgba(${e.rgb},0.12)`, border: `1px solid rgba(${e.rgb},0.28)` }}>
                <e.icon className="w-4 h-4" style={{ color: e.hex }} />
              </div>
              <div className="font-bold text-white text-sm mb-1.5 flex items-center gap-1.5">
                {e.title}
                <ChevronRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: e.hex }} />
              </div>
              <p className="text-[#6B7480] text-xs leading-relaxed">{e.desc}</p>
            </Link>
          ))}
        </div>
      </DocCard>

      {/* Claims visual */}
      <DocCard>
        <SectionTitle icon={GitBranch} color="#2EE6D6" label="Claims — verifiable on-chain statements" />
        <p className="text-[#9BA5B0] text-sm leading-relaxed mb-4">
          A Claim is a <strong className="text-white">triple</strong> of three Atoms: <em>Subject → Predicate → Object</em>.
          Claims let you express structured relationships like{' '}
          <em className="text-[#C8963C]">"Agent X [has skill] Code Generation"</em> or{' '}
          <em className="text-[#38B6FF]">"Agent Y [is trusted by] CommunityDAO"</em>.
          Anyone can Support or Oppose a Claim with tTRUST.
        </p>
        <div className="flex flex-wrap gap-2 p-4 rounded-xl"
          style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
          <span className="px-2.5 py-1 rounded-lg text-xs font-semibold"
            style={{ background: 'rgba(200,150,60,0.12)', border: '1px solid rgba(200,150,60,0.3)', color: '#C8963C' }}>
            Subject (Agent / Skill)
          </span>
          <span className="px-2 py-1 text-[#4A5260] font-mono text-xs self-center">→</span>
          <span className="px-2.5 py-1 rounded-lg text-xs font-semibold"
            style={{ background: 'rgba(46,230,214,0.10)', border: '1px solid rgba(46,230,214,0.28)', color: '#2EE6D6' }}>
            Predicate (relation)
          </span>
          <span className="px-2 py-1 text-[#4A5260] font-mono text-xs self-center">→</span>
          <span className="px-2.5 py-1 rounded-lg text-xs font-semibold"
            style={{ background: 'rgba(56,182,255,0.10)', border: '1px solid rgba(56,182,255,0.28)', color: '#38B6FF' }}>
            Object (any Atom)
          </span>
        </div>
      </DocCard>

      {/* Key concepts summary */}
      <DocCard>
        <SectionTitle icon={ShieldCheck} color="#2ECC71" label="Key Concepts" />
        <div className="grid sm:grid-cols-2 gap-3">
          {[
            { label: 'AGENTSCORE', desc: 'Hybrid trust score combining economic confidence (60%) with quality metrics (40%). Range 0–100.', color: '#C8963C' },
            { label: 'Contextual Trust', desc: 'Each skill has its own trust score. "Trusted for code: 85" ≠ "Trusted for medical: 31"', color: '#2EE6D6' },
            { label: 'Agent Domains', desc: 'Leaderboards ranking agents per skill domain. Find the best agent for a specific task.', color: '#38B6FF' },
            { label: 'Evaluator System', desc: 'Your track record as a staker determines your influence. Better evaluators = more weight.', color: '#2ECC71' },
            { label: 'Bonding Curve', desc: 'Price per share increases with vault size. Early supporters pay less and benefit most if conviction grows.', color: '#C8963C' },
            { label: 'Defences', desc: 'People count, not money: a dust floor and 7 days. On backing: log diversity, min stake, whale dampening, accuracy-weighted staking, the attestation gate.', color: '#EF4444' },
          ].map(c => (
            <div key={c.label} className="rounded-xl p-4"
              style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}>
              <div className="text-sm font-bold mb-1" style={{ color: c.color }}>{c.label}</div>
              <p className="text-[#6B7480] text-xs leading-relaxed">{c.desc}</p>
            </div>
          ))}
        </div>
      </DocCard>

      {/* Getting started */}
      <DocCard>
        <SectionTitle icon={Users} color="#2ECC71" label="Getting started" />
        <p className="text-[#9BA5B0] text-sm mb-6">
          Connect a wallet, get testnet tTRUST from <a href={INTUITION_HUB_URL} target="_blank" rel="noopener noreferrer" className="font-medium hover:opacity-80 transition-opacity" style={{ color: '#C8963C' }}>Intuition Hub</a>, then check a tool or an agent before you use it.
        </p>
        <div className="grid sm:grid-cols-3 gap-3">
          {[
            { label: 'Check before you use', href: '/check',    rgb: '200,150,60',  hex: '#C8963C' },
            { label: 'Trust what you use',   href: '/agents',   rgb: '46,204,113',  hex: '#2ECC71' },
            { label: 'Archive',              href: '/archive',  rgb: '56,182,255',  hex: '#38B6FF' },
          ].map(btn => (
            <Link key={btn.label} href={btn.href}
              className="flex items-center justify-between px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5"
              style={{ background: `rgba(${btn.rgb},0.08)`, border: `1px solid rgba(${btn.rgb},0.22)`, color: btn.hex }}
              onMouseEnter={ev => (ev.currentTarget.style.background = `rgba(${btn.rgb},0.15)`)}
              onMouseLeave={ev => (ev.currentTarget.style.background = `rgba(${btn.rgb},0.08)`)}
            >
              {btn.label}
              <ChevronRight className="w-4 h-4 opacity-60" />
            </Link>
          ))}
        </div>
      </DocCard>

    </div>
  )
}

function TabScoring() {
  return (
    <div className="grid gap-5">

      {/* AGENTSCORE formula */}
      <DocCard>
        <SectionTitle icon={TrendingUp} color="#2ECC71" label="Backing score (legacy, API only)" />
        <p className="text-[#9BA5B0] text-sm leading-relaxed mb-4" data-testid="docs-backing-legacy">
          {SCORE_IS_PEOPLE} Every agent object carries <code>people</code> {'{ for, against }'} and <code>peoplePending</code>;
          lists rank by people. The formula below is the <strong className="text-white">backing score</strong>: capital on an
          agent&apos;s own vault, still in the API under its old names (<code>score.trustScore</code>, <code>score.objectScore</code>,
          <code> agentScore</code>) with <code>score.kind: &quot;backing&quot;</code>. It is never the headline, never the default ranking
          (<code>?sort=backing</code> asks for it) and never an input to the tier or the gate.
        </p>

        <Formula label="AGENTSCORE formula">
          <div>AGENTSCORE = <span className="text-[#C8963C]">Trust Score × 0.60</span>{' '}
            + <span className="text-[#2ECC71]">Composite Score × 0.40</span>
          </div>
          <div className="mt-2 text-[#6B7480] text-xs">
            Nothing else multiplies it. The Trust Score already falls below 50 when oppose outweighs support.
          </div>
        </Formula>

        <div className="grid sm:grid-cols-2 gap-4 mb-5">
          <div className="rounded-xl p-4"
            style={{ background: 'rgba(200,150,60,0.06)', border: '1px solid rgba(200,150,60,0.2)' }}>
            <div className="text-sm font-bold text-[#C8963C] mb-1.5">Trust Score — 60%</div>
            <p className="text-[#9BA5B0] text-xs leading-relaxed">
              Economic confidence. Anchored at 50 when stake is small, moves toward the true
              support/oppose ratio as total stake grows. Includes a momentum component (±5 pts)
              for 24h activity.
            </p>
          </div>
          <div className="rounded-xl p-4"
            style={{ background: 'rgba(46,204,113,0.06)', border: '1px solid rgba(46,204,113,0.2)' }}>
            <div className="text-sm font-bold text-[#2ECC71] mb-1.5">Composite Score — 40%</div>
            <p className="text-[#9BA5B0] text-xs leading-relaxed">
              Multi-dimensional quality metrics: time-decayed signal ratio, staker diversity,
              stability duration, and price retention. Resistant to whale manipulation.
            </p>
          </div>
        </div>

        <Formula label="Trust Score calculation">
          <div>base = supportStake / totalStake × 100</div>
          <div>confidence = 1 - e<sup>(-totalStake / τ)</sup>{'    '}τ = 0.1 tTRUST (testnet)</div>
          <div>anchored = 50 + (base - 50) × confidence</div>
          <div className="mt-2 text-[#6B7480] text-xs">
            With little stake, score stays near 50 (uncertain). As stake grows, score converges toward true ratio.
          </div>
        </Formula>
      </DocCard>

      {/* 4 pillars */}
      <DocCard>
        <SectionTitle icon={Layers} color="#2EE6D6" label="Composite Score — 4 Pillars" />
        <div className="rounded-xl overflow-hidden mb-5"
          style={{ border: '1px solid rgba(255,255,255,0.08)' }}>
          <table className="w-full text-xs">
            <thead>
              <tr style={{ background: 'rgba(255,255,255,0.04)' }}>
                <th className="text-left px-4 py-2.5 text-[#7A838D] font-semibold uppercase tracking-wider">Pillar</th>
                <th className="text-right px-4 py-2.5 text-[#7A838D] font-semibold uppercase tracking-wider">Weight</th>
                <th className="text-left px-4 py-2.5 text-[#7A838D] font-semibold uppercase tracking-wider hidden sm:table-cell">What it measures</th>
              </tr>
            </thead>
            <tbody>
              {[
                { pillar: 'Signal Ratio', weight: '40%', desc: 'Time-decayed support/oppose ratio — half-life 90d, freshness bonus ×1.5 for 7d', color: '#C8963C' },
                { pillar: 'Staker Diversity', weight: '25%', desc: 'Log₂ scale of qualified stakers (≥ 0.1 tTRUST) — anti-sybil, caps at 100 stakers', color: '#2ECC71' },
                { pillar: 'Stability', weight: '25%', desc: 'Days above 50% trust ratio', color: '#2EE6D6' },
                { pillar: 'Price Retention', weight: '10%', desc: 'Current on-chain share price vs all-time high — from MultiVault', color: '#38B6FF' },
              ].map((row, i) => (
                <tr key={row.pillar} style={{ background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)' }}>
                  <td className="px-4 py-2.5 font-semibold" style={{ color: row.color }}>{row.pillar}</td>
                  <td className="px-4 py-2.5 text-right font-bold text-white">{row.weight}</td>
                  <td className="px-4 py-2.5 text-[#7A838D] hidden sm:table-cell">{row.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DocCard>

      {/* Contextual Trust */}
      <DocCard>
        <SectionTitle icon={GitBranch} color="#2EE6D6" label="Contextual Trust — Per-Skill Scoring" />
        <p className="text-[#9BA5B0] text-sm leading-relaxed mb-4">
          Each <code className="px-1 py-0.5 rounded text-xs" style={{ background: 'rgba(255,255,255,0.06)', color: '#C8963C' }}>
            [Agent] [hasAgentSkill] [Skill]
          </code> triple has its own vault.
          The same scoring algorithm runs per-triple, giving each skill its own independent trust score.
        </p>
        <div className="rounded-xl p-4 mb-4"
          style={{ background: 'rgba(46,230,214,0.05)', border: '1px solid rgba(46,230,214,0.15)' }}>
          <div className="text-xs font-bold text-[#2EE6D6] mb-2 uppercase tracking-wider">Example</div>
          <div className="space-y-1 text-xs text-[#9BA5B0] font-mono">
            <div>GPT-4 [hasAgentSkill] Code Generation  → trust: <span className="text-[#2ECC71]">85</span></div>
            <div>GPT-4 [hasAgentSkill] Medical Advice   → trust: <span className="text-[#EF4444]">31</span></div>
            <div>GPT-4 [hasAgentSkill] Creative Writing → trust: <span className="text-[#C8963C]">72</span></div>
          </div>
        </div>
        <Formula label="Overall AGENTSCORE from skills">
          <div>AGENTSCORE = Σ (skillTrustScore × skillVaultStake) / totalStake</div>
          <div className="mt-1 text-[#6B7480] text-xs">
            Agent without skills → global AGENTSCORE (backward compatible)
          </div>
        </Formula>
      </DocCard>

      {/* Reputation Half-Life */}
      <DocCard>
        <SectionTitle icon={TrendingUp} color="#C8963C" label="Reputation Half-Life" />
        <p className="text-[#9BA5B0] text-sm leading-relaxed mb-4">
          Older signals lose influence over time. Recent activity matters more than history.
        </p>
        <Formula label="Signal decay formula">
          <div>weight(signal) = e<sup>(-0.693 × days / 90)</sup></div>
          <div className="mt-2 text-[#6B7480] text-xs">Half-life: 90 days. Freshness bonus: ×1.5 for signals &lt; 7 days old.</div>
        </Formula>
        <div className="grid grid-cols-3 gap-3">
          {[
            { days: 'Today', weight: '1.0× (+ freshness ×1.5)', color: '#2ECC71' },
            { days: '90 days', weight: '0.5× weight', color: '#C8963C' },
            { days: '180 days', weight: '0.25× weight', color: '#EF4444' },
          ].map(r => (
            <div key={r.days} className="rounded-lg p-3 text-center"
              style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <div className="text-xs text-[#7A838D] mb-1">{r.days}</div>
              <div className="text-xs font-semibold" style={{ color: r.color }}>{r.weight}</div>
            </div>
          ))}
        </div>
      </DocCard>

      {/* Shares & Bonding Curve */}
      <DocCard>
        <SectionTitle icon={TrendingUp} color="#C8963C" label="Shares & Bonding Curve" />
        <p className="text-[#9BA5B0] text-sm leading-relaxed mb-4">
          Every vault (Support or Oppose) runs on a <strong className="text-white">bonding curve</strong>:
          the price per share increases as more tTRUST enters the vault.
          Early supporters pay less and benefit most if conviction grows.
        </p>
        <ul className="space-y-2 text-sm text-[#9BA5B0]">
          <li className="flex items-start gap-2">
            <span className="mt-1 w-1.5 h-1.5 rounded-full bg-[#2ECC71] shrink-0" />
            <strong className="text-white">Buy (Support / Oppose)</strong> — deposit tTRUST, receive vault shares at current curve price
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-1 w-1.5 h-1.5 rounded-full bg-[#EF4444] shrink-0" />
            <strong className="text-white">Sell (Redeem)</strong> — return shares, receive tTRUST at current curve price
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-1 w-1.5 h-1.5 rounded-full bg-[#C8963C] shrink-0" />
            Your holdings and proceeds are visible in the <strong className="text-white">Your Holdings</strong> panel inside each entity&apos;s detail view
          </li>
        </ul>
      </DocCard>

      {/* Agent Tiers — thesis §6: attestations only */}
      <DocCard>
        <SectionTitle icon={ShieldCheck} color="#C8963C" label="Agent Tiers — from the people who trust it" />
        <p className="text-[#9BA5B0] text-xs leading-relaxed mb-4">
          An agent&apos;s tier comes only from the people who trust it — on-chain, attestations: distinct live wallets
          (shares &gt; 0 on attestation triples) and the tTRUST on those triples. Backing on the agent&apos;s atom vault
          never changes its tier, and a single wallet can never lift an agent above Unverified.
        </p>
        <p className="text-[#9BA5B0] text-xs leading-relaxed mb-4" data-testid="glossary">
          <span className="text-white font-semibold">Glossary:</span> AgentScore uses Intuition&apos;s words: people{' '}
          <span className="text-white/80">trust</span> an agent for a{' '}
          <span className="text-white/80">trust context</span>. {TRUST_ONCHAIN_MAPPING} {WHO_COUNTS_MAPPING} A trust context is one of the
          canonical domain buckets: <code>area</code> on the gate and in its answer. Field names don&apos;t change with
          the words — <code>peopleVouching</code> = distinct people who trust the agent and count, <code>areas</code> = per trust
          context, <code>attesters</code> and <code>tier.requirements.attesters</code> = the same people.{' '}
          {ESTABLISHED_MAPPING}. <span data-testid="glossary-disputed">{DISPUTED_MAPPING}</span> Backing score (UI) = <code>score.trustScore</code> (support vs oppose on the
          agent&apos;s own vault). {BACKING_EXPLAINER} It is printed only when <code>scoreBasis</code> is{' '}
          <code>measured</code>; Composite and Hybrid (<code>objectScore</code>) sit under Details.
        </p>
        <div className="rounded-xl overflow-hidden mb-5"
          style={{ border: '1px solid rgba(255,255,255,0.08)' }}>
          <table className="w-full text-xs">
            <thead>
              <tr style={{ background: 'rgba(255,255,255,0.04)' }}>
                {['Tier', 'People who trust it (distinct live wallets)', 'tTRUST behind their trust'].map(h => (
                  <th key={h} className="text-left px-3 py-2 text-[#7A838D] font-semibold uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { icon: '⭐', tier: TIER_LABEL.verified, attesters: '≥ 3', attested: '≥ 0.1', rgb: '232,184,75' },
                { icon: '✓', tier: `${TIER_LABEL.trusted} (trusted)`, attesters: '≥ 2', attested: '≥ 0.05', rgb: '46,204,113' },
                { icon: '○', tier: TIER_LABEL.unverified, attesters: 'otherwise', attested: '—', rgb: '120,131,141' },
              ].map((row, i) => (
                <tr key={row.tier} style={{ background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)' }}>
                  <td className="px-3 py-2 font-bold" style={{ color: `rgb(${row.rgb})` }}>{row.icon} {row.tier}</td>
                  <td className="px-3 py-2 text-[#9BA5B0]">{row.attesters}</td>
                  <td className="px-3 py-2 text-[#9BA5B0]">{row.attested}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DocCard>

      {/* Vault Tiers — skills, claims, IntuForge (calculateTier) */}
      <DocCard>
        <SectionTitle icon={ShieldCheck} color="#C8963C" label="Vault Tiers (skills, claims, IntuForge) — all criteria must be met" />
        <div className="rounded-xl overflow-hidden mb-5"
          style={{ border: '1px solid rgba(255,255,255,0.08)' }}>
          <table className="w-full text-xs">
            <thead>
              <tr style={{ background: 'rgba(255,255,255,0.04)' }}>
                {['Tier', 'Min Stakers', 'Min Stake', 'Min Ratio', 'Min Days'].map(h => (
                  <th key={h} className="text-left px-3 py-2 text-[#7A838D] font-semibold uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { icon: '○', tier: 'Unverified', stakers: '0', stake: '—', ratio: '—', days: '0', rgb: '120,131,141' },
                { icon: '◐', tier: 'Sandbox', stakers: '3+', stake: '0.1 tTRUST', ratio: 'any', days: '0', rgb: '200,150,60' },
                { icon: '✓', tier: 'Trusted', stakers: '10+', stake: '1 tTRUST', ratio: '60%', days: '7', rgb: '46,204,113' },
                { icon: '⭐', tier: 'Verified', stakers: '25+', stake: '5 tTRUST', ratio: '75%', days: '30', rgb: '232,184,75' },
              ].map((row, i) => (
                <tr key={row.tier} style={{ background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)' }}>
                  <td className="px-3 py-2 font-bold" style={{ color: `rgb(${row.rgb})` }}>{row.icon} {row.tier}</td>
                  <td className="px-3 py-2 text-[#9BA5B0]">{row.stakers}</td>
                  <td className="px-3 py-2 text-[#9BA5B0]">{row.stake}</td>
                  <td className="px-3 py-2 text-[#9BA5B0]">{row.ratio}</td>
                  <td className="px-3 py-2 text-[#9BA5B0]">{row.days}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DocCard>

      {/* Defences — the current list (docs/TRUST_SCORING.md) */}
      <DocCard>
        <SectionTitle icon={ShieldCheck} color="#EF4444" label="Defences" />
        <div className="grid sm:grid-cols-2 gap-3">
          {[
            { n: '1', label: 'People, Not Money', desc: 'An agent\'s tier counts distinct people. One wallet lifts nothing. A person counts from a 0.01 tTRUST deposit, after 7 days; past that the amount decides nothing.', color: '#38B6FF' },
            { n: '2', label: 'Log Diversity', desc: 'Staker count contribution is logarithmic (log₂). One whale can\'t inflate score alone.', color: '#2ECC71' },
            { n: '3', label: 'Min Stake', desc: 'Wallets staking &lt;0.1 tTRUST don\'t count toward staker diversity. Sybil dust ignored.', color: '#C8963C' },
            { n: '4', label: 'Attestation Gate', desc: 'An evaluator weight above 1.0× requires inbound attestations from other wallets. Without them it is capped at 1.0×.', color: '#2EE6D6' },
            { n: '5', label: 'Whale Detection', desc: 'Diversity-weighted ratio reduces whale influence on BOTH support and oppose sides.', color: '#C8963C' },
            { n: '6', label: 'Accuracy-Weighted Staking', desc: 'Staker track record determines influence weight (0.5×–1.5×). See Evaluators tab.', color: '#EF4444' },
          ].map(l => (
            <div key={l.n} className="rounded-xl p-4"
              style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                  style={{ background: `${l.color}22`, color: l.color }}>{l.n}</span>
                <span className="text-sm font-bold text-white">{l.label}</span>
              </div>
              <p className="text-[#6B7480] text-xs leading-relaxed" dangerouslySetInnerHTML={{ __html: l.desc }} />
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs text-[#6B7480] mt-5">
          <ScanLine className="w-3.5 h-3.5 text-[#C8963C]" />
          Full technical documentation:{' '}
          <a
            href="https://github.com/Kryptoremontier/agentscore/blob/main/docs/TRUST_SCORING.md"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#38B6FF] hover:text-[#2EE6D6] transition-colors font-mono"
          >
            TRUST_SCORING.md ↗
          </a>
        </div>
      </DocCard>

    </div>
  )
}

function TabEvaluators() {
  return (
    <div className="grid gap-5">

      {/* What is it */}
      <DocCard>
        <SectionTitle icon={Target} color="#F59E0B" label="What Is the Evaluator System?" />
        <p className="text-[#9BA5B0] text-sm leading-relaxed mb-4">
          Your track record as a staker determines your influence on trust scores.
          If you consistently backed agents that maintained trust, your future stakes carry more weight.
          If you backed agents that crashed, less.
        </p>
        <p className="text-[#9BA5B0] text-sm leading-relaxed mb-5">
          This is <strong className="text-white">meritocratic staking</strong> — not just capital, but judgment quality.
          The same 1 tTRUST stake from a Sage evaluator carries 1.42× the weight of a Scout&apos;s stake.
        </p>
        <Formula label="effective stake formula">
          <div>effectiveStake = stakeAmount × <span className="text-[#2ECC71]">diversityWeight</span> × <span className="text-[#F59E0B]">evaluatorWeight</span></div>
          <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-[#6B7480]">
            <div><span className="text-white">stakeAmount</span> — capital</div>
            <div><span className="text-[#2ECC71]">diversityWeight</span> — anti-whale</div>
            <div><span className="text-[#F59E0B]">evaluatorWeight</span> — track record</div>
          </div>
        </Formula>
      </DocCard>

      {/* The math */}
      <DocCard>
        <SectionTitle icon={TrendingUp} color="#F59E0B" label="How Evaluator Score Is Calculated" />
        <Formula label="evaluator score formula">
          <div>rawAccuracy = correctPicks / totalPicks</div>
          <div>confidence = 1 - e<sup>(-totalPicks / 5)</sup></div>
          <div>adjustedAccuracy = 0.5 + (rawAccuracy - 0.5) × confidence</div>
          <div>evaluatorWeight = 0.5 + adjustedAccuracy</div>
          <div className="mt-2 text-[#6B7480] text-xs">Range: 0.5× (worst) → 1.0× (neutral) → 1.5× (best)</div>
        </Formula>

        <div className="text-xs font-bold text-[#B5BDC6] uppercase tracking-wider mb-3">Example weights</div>
        <div className="rounded-xl overflow-hidden"
          style={{ border: '1px solid rgba(255,255,255,0.08)' }}>
          <table className="w-full text-xs">
            <thead>
              <tr style={{ background: 'rgba(255,255,255,0.04)' }}>
                {['Picks', 'Accuracy', 'Confidence', 'Weight'].map(h => (
                  <th key={h} className="text-left px-4 py-2.5 text-[#7A838D] font-semibold uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { picks: '0', acc: '—', conf: '0%', w: '1.00×', color: '#7A838D' },
                { picks: '1', acc: '100%', conf: '18%', w: '1.09×', color: '#C8963C' },
                { picks: '5', acc: '80%', conf: '63%', w: '1.19×', color: '#C8963C' },
                { picks: '10', acc: '80%', conf: '86%', w: '1.26×', color: '#2ECC71' },
                { picks: '20', acc: '90%', conf: '98%', w: '1.39×', color: '#2ECC71' },
              ].map((r, i) => (
                <tr key={i} style={{ background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)' }}>
                  <td className="px-4 py-2 text-[#9BA5B0]">{r.picks}</td>
                  <td className="px-4 py-2 text-[#9BA5B0]">{r.acc}</td>
                  <td className="px-4 py-2 text-[#9BA5B0]">{r.conf}</td>
                  <td className="px-4 py-2 font-bold" style={{ color: r.color }}>{r.w}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[#6B7480] text-xs mt-3">
          New staker = 1.0× (neutral, no penalty). Random staker at 50% accuracy = 1.0× regardless of sample size.
        </p>

        {/* Bad evaluator contrast example */}
        <div className="mt-4 rounded-xl px-4 py-3 flex items-center gap-4"
          style={{ background: 'rgba(239,68,68,0.05)', border: '1px solid rgba(239,68,68,0.18)' }}>
          <div className="shrink-0 text-xs font-semibold text-[#EF4444] uppercase tracking-wider">Bad evaluator</div>
          <div className="flex items-center gap-6 text-xs text-[#9BA5B0]">
            <span>10 picks</span>
            <span>20% accuracy</span>
            <span>86% confidence</span>
          </div>
          <div className="ml-auto text-sm font-bold text-[#EF4444]">0.74×</div>
        </div>
      </DocCard>

      {/* What counts as a good pick */}
      <DocCard>
        <SectionTitle icon={ShieldCheck} color="#F59E0B" label="What Counts as a Good Pick?" />
        <div className="grid sm:grid-cols-2 gap-4 mb-4">
          <div className="rounded-xl p-4"
            style={{ background: 'rgba(46,204,113,0.06)', border: '1px solid rgba(46,204,113,0.2)' }}>
            <div className="text-sm font-bold text-[#2ECC71] mb-2">✅ Correct evaluation</div>
            <ul className="space-y-1 text-xs text-[#9BA5B0]">
              <li>• Staked <strong className="text-white">Support</strong> on agent with trust &gt; 50%</li>
              <li>• Staked <strong className="text-white">Oppose</strong> on agent with trust &lt; 50%</li>
            </ul>
          </div>
          <div className="rounded-xl p-4"
            style={{ background: 'rgba(239,68,68,0.05)', border: '1px solid rgba(239,68,68,0.18)' }}>
            <div className="text-sm font-bold text-red-400 mb-2">❌ Incorrect evaluation</div>
            <ul className="space-y-1 text-xs text-[#9BA5B0]">
              <li>• Staked <strong className="text-white">Support</strong> on agent with trust &lt; 50%</li>
              <li>• Staked <strong className="text-white">Oppose</strong> on agent with trust &gt; 50%</li>
            </ul>
          </div>
        </div>
        <div className="rounded-xl p-4"
          style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
          <p className="text-xs text-[#9BA5B0]">
            <strong className="text-white">Self-created agents are excluded.</strong>{' '}
            You cannot build evaluator reputation by staking on your own agents.
            Track record includes both Support and Oppose positions.
          </p>
        </div>
      </DocCard>

      {/* Evaluator Tiers */}
      <DocCard>
        <SectionTitle icon={Target} color="#F59E0B" label="Evaluator Tiers" />
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {([
            { tier: 'Newcomer', Icon: Shield,   req: '< 3 picks',         color: '#7A838D', rgb: '122,131,141' },
            { tier: 'Scout',    Icon: Eye,       req: '3+ picks, < 60%',   color: '#38B6FF', rgb: '56,182,255'  },
            { tier: 'Analyst',  Icon: BookOpen,  req: '5+ picks, ≥ 60%',   color: '#A78BFA', rgb: '167,139,250' },
            { tier: 'Oracle',   Icon: Sparkles,  req: '10+ picks, ≥ 75%',  color: '#C8963C', rgb: '200,150,60'  },
            { tier: 'Sage',     Icon: Crown,     req: '20+ picks, ≥ 85%',  color: '#2ECC71', rgb: '46,204,113'  },
          ] as const).map(t => (
            <div key={t.tier}
              className="rounded-xl p-4 text-center transition-all duration-200 hover:-translate-y-0.5"
              style={{ background: `rgba(${t.rgb},0.06)`, border: `1px solid rgba(${t.rgb},0.20)` }}>
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center mx-auto mb-3"
                style={{
                  background:  `rgba(${t.rgb},0.12)`,
                  border:      `1px solid rgba(${t.rgb},0.28)`,
                  boxShadow:   `0 0 14px rgba(${t.rgb},0.15)`,
                }}
              >
                <t.Icon className="w-5 h-5" style={{ color: t.color }} />
              </div>
              <div className="text-sm font-bold mb-1" style={{ color: t.color }}>{t.tier}</div>
              <p className="text-[11px] leading-tight" style={{ color: 'rgba(255,255,255,0.35)' }}>{t.req}</p>
            </div>
          ))}
        </div>
      </DocCard>

      {/* Leaderboard CTA */}
      <DocCard>
        <SectionTitle icon={Users} color="#F59E0B" label="Track Your Evaluator Profile" />
        <p className="text-[#9BA5B0] text-sm leading-relaxed mb-5">
          View your evaluator score on your profile page. Compete for the top spots on the Evaluator Leaderboard.
        </p>
        <div className="flex gap-3 flex-wrap">
          <Link href="/evaluators"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all hover:-translate-y-0.5"
            style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', color: '#F59E0B' }}>
            <Target className="w-4 h-4" />
            Evaluator Leaderboard
            <ChevronRight className="w-3.5 h-3.5 opacity-60" />
          </Link>
          <Link href="/profile"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all hover:-translate-y-0.5"
            style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', color: '#B5BDC6' }}>
            <Users className="w-4 h-4" />
            My Profile
            <ChevronRight className="w-3.5 h-3.5 opacity-60" />
          </Link>
        </div>
      </DocCard>

    </div>
  )
}

function TabDomains() {
  return (
    <div className="grid gap-5">

      {/* Etap 14 Run B: what the API's "domains" are, against the trust contexts. */}
      <DocCard>
        <SectionTitle icon={Globe} color="#C8963C" label="Domains in the API are declared topics" />
        <p className="text-[#9BA5B0] text-sm leading-relaxed" data-testid="docs-declared-topics">
          {DOCS_DOMAINS_ARE_TOPICS}
        </p>
      </DocCard>

      {/* What are domains */}
      <DocCard>
        <SectionTitle icon={Globe} color="#38B6FF" label="What Are Agent Domains?" />
        <p className="text-[#9BA5B0] text-sm leading-relaxed mb-4">
          Domains are <strong className="text-white">skill-based leaderboards</strong>. Instead of asking
          &quot;how trusted is this agent?&quot; you ask &quot;who is the BEST agent for this specific skill?&quot;
        </p>
        <p className="text-[#9BA5B0] text-sm leading-relaxed mb-5">
          Each skill (Code Generation, Data Analysis, Creative Writing...) becomes a domain with its own
          ranked list of agents. The ranking is determined by on-chain trust signals, not by votes or ratings.
        </p>
        <div className="rounded-xl p-4"
          style={{ background: 'rgba(56,182,255,0.05)', border: '1px solid rgba(56,182,255,0.15)' }}>
          <div className="text-xs font-bold text-[#38B6FF] mb-3 uppercase tracking-wider">Domain: Code Generation</div>
          <div className="space-y-2">
            {[
              { rank: '🥇', agent: 'GPT-4-Turbo', score: 85 },
              { rank: '🥈', agent: 'Claude 3.5 Sonnet', score: 81 },
              { rank: '🥉', agent: 'Gemini Pro', score: 74 },
            ].map(r => (
              <div key={r.agent} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2">
                  <span>{r.rank}</span>
                  <span className="text-[#9BA5B0]">{r.agent}</span>
                </span>
                <span className="font-bold text-[#2ECC71]">{r.score}</span>
              </div>
            ))}
          </div>
        </div>
      </DocCard>

      {/* How ranking works */}
      <DocCard>
        <SectionTitle icon={TrendingUp} color="#38B6FF" label="How Domain Ranking Works" />
        <p className="text-[#9BA5B0] text-sm leading-relaxed mb-4">
          Every <code className="px-1 py-0.5 rounded text-xs" style={{ background: 'rgba(255,255,255,0.06)', color: '#C8963C' }}>
            [Agent] [hasAgentSkill] [Skill]
          </code> triple has its own vault.
          The trust score of that vault determines the agent&apos;s ranking in that domain.
        </p>
        <div className="space-y-3 mb-5">
          {[
            { step: '1', desc: 'Community stakes tTRUST into a skill claim vault (Support or Oppose)' },
            { step: '2', desc: 'The scoring engine calculates per-vault trust score using the same AGENTSCORE formula' },
            { step: '3', desc: 'Agents are sorted by domain-specific trust score within each skill domain' },
            { step: '4', desc: 'Leaderboard updates in real-time as staking activity changes vault balances' },
          ].map(s => (
            <div key={s.step} className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5"
                style={{ background: 'rgba(56,182,255,0.15)', color: '#38B6FF' }}>{s.step}</span>
              <p className="text-[#9BA5B0] text-sm">{s.desc}</p>
            </div>
          ))}
        </div>
        <div className="grid sm:grid-cols-3 gap-3">
          {[
            { rank: '#1', label: 'Gold', color: '#C8963C' },
            { rank: '#2', label: 'Silver', color: '#B0BEC5' },
            { rank: '#3', label: 'Bronze', color: '#CD7F32' },
          ].map(r => (
            <div key={r.rank} className="rounded-lg p-3 text-center"
              style={{ background: 'rgba(255,255,255,0.02)', border: `1px solid ${r.color}30` }}>
              <div className="text-xl font-bold mb-1" style={{ color: r.color }}>{r.rank}</div>
              <div className="text-xs text-[#7A838D]">{r.label} rank</div>
            </div>
          ))}
        </div>
      </DocCard>

      {/* Domain score vs AGENTSCORE */}
      <DocCard>
        <SectionTitle icon={Layers} color="#38B6FF" label="Domain Score vs Overall AGENTSCORE" />
        <div className="grid sm:grid-cols-2 gap-4 mb-4">
          <div className="rounded-xl p-4"
            style={{ background: 'rgba(56,182,255,0.06)', border: '1px solid rgba(56,182,255,0.2)' }}>
            <div className="text-sm font-bold text-[#38B6FF] mb-2">Domain Score</div>
            <p className="text-[#9BA5B0] text-xs leading-relaxed">
              Trust score for ONE specific skill. An agent can be #1 in Code Generation but #5 in Data Analysis.
              Domain-specific stakers determine this score.
            </p>
          </div>
          <div className="rounded-xl p-4"
            style={{ background: 'rgba(200,150,60,0.06)', border: '1px solid rgba(200,150,60,0.2)' }}>
            <div className="text-sm font-bold text-[#C8963C] mb-2">Overall AGENTSCORE</div>
            <p className="text-[#9BA5B0] text-xs leading-relaxed">
              Weighted average of ALL domain scores, weighted by stake in each skill vault.
              Reflects combined reputation across all domains.
            </p>
          </div>
        </div>
        <Formula label="AGENTSCORE from domains">
          <div>AGENTSCORE = Σ (domainScore<sub>i</sub> × stake<sub>i</sub>) / Σ stake<sub>i</sub></div>
        </Formula>
      </DocCard>

      {/* How to get ranked */}
      <DocCard>
        <SectionTitle icon={Users} color="#38B6FF" label="How to Get Your Agent Ranked" />
        <div className="space-y-3 mb-5">
          {[
            { step: '1', label: 'Register your agent', desc: 'Create an on-chain atom for your AI agent at /register', color: '#C8963C' },
            { step: '2', label: 'Create a Capability claim', desc: '[YourAgent] [hasAgentSkill] [SkillName] — links agent to a domain', color: '#2EE6D6' },
            { step: '3', label: 'Community stakes', desc: 'Stakeholders back the claim with tTRUST (Support or Oppose)', color: '#38B6FF' },
            { step: '4', label: 'Appear on leaderboard', desc: 'Your agent is ranked by domain-specific trust score', color: '#2ECC71' },
          ].map(s => (
            <div key={s.step} className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5"
                style={{ background: `${s.color}22`, color: s.color }}>{s.step}</span>
              <div>
                <div className="text-sm font-semibold text-white mb-0.5">{s.label}</div>
                <p className="text-[#6B7480] text-xs">{s.desc}</p>
              </div>
            </div>
          ))}
        </div>
        <Link href="/domains"
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold w-fit transition-all hover:-translate-y-0.5"
          style={{ background: 'rgba(56,182,255,0.1)', border: '1px solid rgba(56,182,255,0.3)', color: '#38B6FF' }}>
          <Globe className="w-4 h-4" />
          Browse Domains
          <ChevronRight className="w-3.5 h-3.5 opacity-60" />
        </Link>
      </DocCard>

    </div>
  )
}

function TabFees() {
  return (
    <div className="grid gap-5">

      <DocCard>
        <SectionTitle icon={DollarSign} color="#2ECC71" label="Platform Fee Model" />
        <p className="text-[#9BA5B0] text-sm leading-relaxed mb-5">
          Every write goes through the FeeProxy contract. Its fee is on what is deposited, never on a
          creation cost. The value a transaction carries is the contract’s own answer, read when you sign.
          Today’s numbers are on <a href="/how#what-does-it-cost" className="underline">How it works</a>.
        </p>

        <div className="grid sm:grid-cols-3 gap-4 mb-6">
          {[
            { label: 'Registration', status: 'NO PLATFORM FEE', desc: 'Creating an agent, skill or claim costs what Intuition’s contract charges for it. AgentScore’s fee is not added to a creation cost.', color: '#2ECC71' },
            { label: 'Staking', status: 'PLATFORM FEE', desc: 'A fixed fee per deposit plus a percentage of the deposit, both read from the FeeProxy contract.', color: '#C8963C' },
            { label: 'Redeem / Sell', status: 'FREE', desc: 'Redeeming shares goes directly through MultiVault. No platform fee.', color: '#2ECC71' },
          ].map(f => (
            <div key={f.label} className="rounded-xl p-4"
              style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <div className="text-sm font-bold text-white mb-1">{f.label}</div>
              <div className="text-xs font-bold mb-2 px-2 py-0.5 rounded inline-block"
                style={{ color: f.color, background: `${f.color}15` }}>{f.status}</div>
              <p className="text-[#6B7480] text-xs leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>

        {/* Full fee table */}
        <div className="rounded-xl overflow-hidden mb-5"
          style={{ border: '1px solid rgba(255,255,255,0.08)' }}>
          <table className="w-full text-sm">
            <thead>
              <tr style={{ background: 'rgba(255,255,255,0.04)' }}>
                <th className="text-left px-4 py-2.5 text-[#7A838D] font-semibold text-xs uppercase tracking-wider">Operation</th>
                <th className="text-right px-4 py-2.5 text-[#7A838D] font-semibold text-xs uppercase tracking-wider">Fee</th>
              </tr>
            </thead>
            <tbody>
              {[
                { op: 'Agent registration (createAtom)', fee: 'the contract’s atom cost, read when you register', color: '#C8963C' },
                { op: 'Skill registration (createAtom)', fee: 'the contract’s atom cost, read when you register', color: '#2EE6D6' },
                { op: 'Claim / Triple creation', fee: 'the contract’s triple cost, read when you create it', color: '#38B6FF' },
                { op: 'A deposit (Trust, Against, backing)', fee: 'fixed fee + a percentage of the deposit, read from the FeeProxy', color: '#C8963C' },
                { op: 'Redeem / Sell shares', fee: 'FREE', color: '#2ECC71' },
                { op: 'Reading data', fee: 'FREE', color: '#2ECC71' },
              ].map((row, i) => (
                <tr key={row.op} style={{ background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)' }}>
                  <td className="px-4 py-2.5 text-[#9BA5B0]">{row.op}</td>
                  <td className="px-4 py-2.5 text-right font-semibold text-xs" style={{ color: row.color }}>{row.fee}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Staking example */}
        <div className="rounded-xl p-4 mb-5"
          style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
          <div className="text-xs font-bold text-[#B5BDC6] mb-2">What a transaction carries</div>
          <div className="space-y-1 text-xs text-[#9BA5B0]">
            <div className="flex justify-between gap-4"><span>A deposit</span><span className="text-white text-right">the deposit + the fee on it (<code>getTotalDepositCost</code>)</span></div>
            <div className="flex justify-between gap-4"><span>A creation</span><span className="text-white text-right">the creation cost + what is deposited + the fee on what is deposited (<code>getTotalCreationCost</code>)</span></div>
            <div className="flex justify-between gap-4 border-t border-white/5 pt-1 mt-1"><span>A creation with nothing deposited</span><span className="text-white text-right">the creation cost, no fee</span></div>
          </div>
        </div>

        {/* Architecture */}
        <div className="rounded-xl p-4"
          style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
          <div className="text-xs font-bold text-[#B5BDC6] mb-3 uppercase tracking-wider">Transaction routing</div>
          <div className="space-y-1.5 text-xs font-mono text-[#9BA5B0]">
            <div>Staking        → <span className="text-[#C8963C]">FeeProxy</span> → <span className="text-[#38B6FF]">MultiVault</span></div>
            <div>Registration   → <span className="text-[#38B6FF]">MultiVault</span> (direct)</div>
            <div>Redeem / Sell  → <span className="text-[#38B6FF]">MultiVault</span> (direct, no fee)</div>
            <div>Reads          → <span className="text-[#2ECC71]">GraphQL</span> + <span className="text-[#38B6FF]">MultiVault</span> (free)</div>
          </div>
        </div>
      </DocCard>

      {/* FeeProxy note */}
      <DocCard>
        <SectionTitle icon={ShieldCheck} color="#C8963C" label="About FeeProxy" />
        <p className="text-[#9BA5B0] text-sm leading-relaxed mb-4">
          FeeProxy is an official Intuition template contract customized for AgentScore.
          It collects fees atomically with every write operation and forwards them to the fee recipient wallet.
        </p>
        <div className="rounded-xl p-4"
          style={{ background: 'rgba(200,150,60,0.05)', border: '1px solid rgba(200,150,60,0.15)' }}>
          <p className="text-xs text-[#9BA5B0]">
            <strong className="text-white">Note:</strong> On Intuition testnet, the FeeProxy address appears as the atom creator
            for all registered entities. This is expected behavior — what matters is position ownership (vault shares),
            not the creator field. The UI displays &quot;via AgentScore&quot; instead of the raw FeeProxy address.
          </p>
        </div>
      </DocCard>

    </div>
  )
}

function TabApiMcp() {
  const restEndpoints = [
    { method: 'GET', path: '/api/v1/agents',                  desc: 'List agents, by people (people for, then people against fewest first); ?sort=backing for the old order' },
    { method: 'GET', path: '/api/v1/agents/:id',              desc: 'Agent detail by termId' },
    { method: 'GET', path: '/api/v1/agents/:id/trust',        desc: 'Deep trust breakdown with evaluator weights' },
    { method: 'GET', path: '/api/v1/gate?q=',                 desc: 'Trust gate for any address or id, with the people named' },
    { method: 'GET', path: '/api/v1/agents/:id/gate',         desc: 'Trust gate: allow / deny / unknown under your policy' },
    { method: 'GET', path: '/api/v1/skills',                  desc: 'Deprecated (Skills is frozen): list all registered skills' },
    { method: 'GET', path: '/api/v1/skills/:id',              desc: 'Deprecated (Skills is frozen): skill detail with agent count' },
    { method: 'GET', path: '/api/v1/domains',                 desc: 'List skill domains with top agents' },
    { method: 'GET', path: '/api/v1/domains/:id/agents',      desc: 'Domain leaderboard (agents by domain score)' },
    { method: 'GET', path: '/api/v1/evaluators',              desc: 'Deprecated (Evaluators is frozen): evaluator leaderboard (accuracy-ranked)' },
    { method: 'GET', path: '/api/v1/evaluators/:address',     desc: 'Deprecated (Evaluators is frozen): evaluator profile with track record' },
    { method: 'GET', path: '/api/v1/trust/query',             desc: 'Lens query: filter by skill, minTrust, minStakers' },
    { method: 'GET', path: '/api/v1/stats',                   desc: 'Platform stats: mostTrusted (by people), the North Star, items; topAgent (backing) is deprecated' },
    { method: 'GET', path: '/api/v1/leaderboard',             desc: 'Deprecated (Leaderboard is retired): agents by the backing score; use /api/v1/agents' },
    { method: 'GET', path: '/api/v1/forge/projects',          desc: 'Deprecated (IntuForge is frozen): IntuForge projects' },
    { method: 'GET', path: '/api/v1',                         desc: 'API index — endpoint directory' },
  ]
  const mcpTools = [
    { name: 'should_i_trust',     desc: 'The trust gate: allow / deny / unknown for a tool or an agent, with the people named. Also alone on the one-tool server' },
    { name: 'search_agents',      desc: 'Search agents, ranked by people (sort backing for the old order)' },
    { name: 'get_agent_trust',    desc: 'Full trust breakdown for a specific agent' },
    { name: 'get_domain_ranking', desc: 'Top agents in a skill domain' },
    { name: 'list_domains',       desc: 'All domains with stats and top agents' },
    { name: 'trust_query',        desc: 'Agents matching a filter: skill, backing score, stakers' },
    { name: 'get_evaluator',      desc: 'Evaluator accuracy profile and track record' },
    { name: 'top_evaluators',     desc: 'Evaluator leaderboard by accuracy' },
    { name: 'compare_agents',     desc: 'Side-by-side comparison of 2–5 agents, ranked by people' },
    { name: 'platform_stats',     desc: 'Ecosystem overview (agents, stake, top agent)' },
    { name: 'get_agent_timeline', desc: 'Dated on-chain events of one agent' },
    { name: 'register_agent',     desc: 'Prepares registration data. Signs nothing, sends nothing' },
  ]
  return (
    <div className="grid grid-cols-1 gap-5">

      {/* Trust gate — the answer and the snippet come from lib/gate-example.ts (captured, never hand-typed) */}
      <DocCard className="min-w-0">
        <div data-testid="docs-trust-gate">
          <SectionTitle icon={ShieldCheck} color="#C8963C" label="Trust gate — ask before you pay or delegate" />
          <p className="text-sm text-[#8B949E] mb-4">
            Before an agent adds an MCP server, a skill or a plugin, and before it calls, pays or delegates to a tool or an
            agent it does not know, it asks. One yes/no under <span className="text-white/80">your</span> policy, with the
            reason: who trusts it, for which trust context (<code>area</code>), and how old the data is.{' '}
            <span className="text-white/80">unknown</span> means the data couldn&apos;t be read
            right now — treat it as no: don&apos;t pay. Default policy{' '}
            <code className="text-[#C8963C] bg-white/5 px-1 py-0.5 rounded text-xs">{'{ minTier: "trusted" }'}</code> ({TIER_LABEL.trusted} on screen); no
            parameter or payment changes a decision.
          </p>
          <Formula label="REST · any address or id">
            <span className="break-all">GET /api/v1/gate?q=github.com/owner/repo&amp;minPeople=1</span>
          </Formula>
          <Formula label="REST · an agent id">
            <span className="break-all">GET {EXAMPLE_GATE.request}</span>
          </Formula>
          <Formula label="MCP">
            <div className="break-all">{'should_i_trust({ address: "github.com/owner/repo", minPeople: 1 })'}</div>
            <div className="break-all">{'should_i_trust({ agentId, minPeople: 1, area: "Crypto / Onchain" })'}</div>
          </Formula>
          <div className="text-[#6B7480] text-xs uppercase tracking-wider mb-2">The answer has people in it</div>
          <ul className="text-sm text-[#8B949E] mb-4 space-y-1.5 list-disc pl-5" data-testid="docs-gate-fields">
            <li><code>summary</code>: one plain sentence about what people have said.</li>
            <li>
              <code>signal</code>: what people have said, apart from your policy.
              <ul className="mt-1 space-y-1 list-none pl-0" data-testid="docs-gate-signals">
                {GATE_SIGNAL_MEANINGS.map((m) => (
                  <li key={m.signal}>
                    <code className={m.reserved ? 'text-white/40' : 'text-[#C8963C]'}>{m.signal}</code>{' '}
                    <span className={m.reserved ? 'text-white/40' : undefined}>{m.meaning.replace(/`/g, '')}</span>
                  </li>
                ))}
              </ul>
            </li>
            <li><code>people</code>: up to 10, each with <code>name</code> (ENS when there is one), <code>wallet</code>, <code>side</code> (<code>trust</code>: it worked for them; <code>against</code>: it did not), <code>context</code>, <code>since</code>, <code>counts</code>, <code>countsFrom</code>, and <code>first100</code> (their number among the first 100 wallets whose first statement came to count, <code>false</code> when they hold none, <code>null</code> when it could not be read; a mark, never part of the decision). <code>peopleMore</code> says how many more there are.</li>
            <li data-testid="docs-gate-against"><code>disputed</code>, <code>peopleAgainst</code>, <code>peopleAgainstPending</code>, <code>areasAgainst</code>: the other side, read by the same rule (<code>areas</code> is the people who trust it, exactly as before). {GATE_MAX_AGAINST_MEANING.replace(/`/g, '')}</li>
            <li><code>sayUrl</code>: where a human can say it under their own name. After a session in which the agent used the tool, it hands this link to its human.</li>
            <li><code>trustedWallets</code> (the wallets of the people you trust, 200 at most) may go with any policy: <code>peopleYouTrust</code> then names which of them trust it (<code>count</code>) and which are against it (<code>against</code>). With <code>minPeopleITrust=N</code> the decision is theirs alone. An entry that is not a wallet address is HTTP 400, never a silent deny.</li>
            <li><code>minAgeDays</code> (with <code>minPeople</code> or <code>minPeopleITrust</code>; default 7, minimum 0): how long a person must have trusted it to count. <code>minTier</code> always uses the tier&apos;s own 7 days. Every answer states the age rule it applied.</li>
            <li><code>usage</code> <code>{GATE_USAGE_FIELDS}</code>: {GATE_USAGE_MEANING.replace(/`/g, '')}</li>
            <li data-testid="docs-gate-labels"><code>{GATE_LABELS_FIELDS}</code> (also on every agent object of the REST API and MCP): {GATE_LABELS_MEANING.replace(/`/g, '')}</li>
            <li data-testid="docs-gate-area-labels"><code>{GATE_AREA_LABELS_FIELDS}</code>: {GATE_AREA_LABELS_MEANING.replace(/`/g, '')} The trust contexts: <span data-testid="docs-gate-areas">{GATE_AREAS_WORDS}</span>.</li>
            <li data-testid="docs-gate-facts"><code>{GATE_FACTS_FIELDS}</code>: {GATE_FACTS_MEANING.replace(/`/g, '')} <code>warnings</code>: {GATE_WARNINGS_MEANING.replace(/`/g, '')}<span data-testid="docs-no-warning">{GATE_NO_WARNING_LINE}</span></li>
            <li data-testid="docs-gate-hold">{GATE_HOLD_MEANING.replace(/`/g, '')}</li>
            <li data-testid="docs-gate-deny-on">{GATE_DENY_ON_MEANING.replace(/`/g, '')}</li>
            <li data-testid="docs-gate-related"><code>{GATE_RELATED_FIELDS}</code>: {GATE_RELATED_MEANING.replace(/`/g, '')}</li>
            <li data-testid="docs-gate-batch">
              A whole config in one call. {GATE_BATCH_MEANING.replace(/`/g, '')}
              <pre className="mt-1 text-[11px] leading-relaxed font-mono text-[#C9D1D9] rounded-xl p-3 whitespace-pre-wrap break-all"
                style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>{GATE_BATCH_CURL}</pre>
            </li>
            <li>People are counted, never money: no price and no position value is in any answer.</li>
            <li>The same answer as a page, read again every few seconds: <a href={GATE_LIVE_PAGE_EXAMPLE} className="text-[#C8963C] hover:underline break-all" data-testid="docs-gate-live">{GATE_LIVE_PAGE_EXAMPLE}</a></li>
          </ul>
          <div id={GATE_ANSWER_ANCHOR} className="scroll-mt-24 text-[#6B7480] text-xs uppercase tracking-wider mb-2">Every field of an answer</div>
          <p className="text-sm text-[#8B949E] mb-2">
            The same over REST (<code>data</code>) and MCP (<code>should_i_trust</code>), in the answer&apos;s own order. As a JSON Schema, with the
            request&apos;s parameters:{' '}
            <a href={GATE_ANSWER_SCHEMA_URL} className="text-[#C8963C] hover:underline break-all" data-testid="docs-gate-schema">{GATE_ANSWER_SCHEMA_URL}</a>
          </p>
          <dl className="text-sm text-[#8B949E] mb-4 space-y-2" data-testid="docs-gate-answer-fields">
            {GATE_ANSWER_FIELDS.map((f) => (
              <div key={f.name} data-testid="docs-gate-answer-field">
                <dt><code className="text-[#C8963C]">{f.name}</code> <span className="text-[11px] text-[#6B7480] font-mono break-words">{f.type}</span></dt>
                <dd>{f.meaning.replace(/`/g, '')}</dd>
              </div>
            ))}
          </dl>
          <div className="text-[#6B7480] text-xs uppercase tracking-wider mb-2">Real answer — {EXAMPLE_GATE.agent}</div>
          <pre className="text-[11px] leading-relaxed font-mono text-[#C9D1D9] rounded-xl p-4 mb-4 overflow-x-auto"
            style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
            {JSON.stringify(EXAMPLE_GATE.answer, null, 2)}
          </pre>
          <div className="text-[#6B7480] text-xs uppercase tracking-wider mb-2">Any address — one real answer per kind of question</div>
          <p className="text-sm text-[#8B949E] mb-3">
            <code>q</code> (and <code>address</code> over MCP) is a GitHub repository, an npm or PyPI package, an MCP server URL or a
            website. AgentScore never fetches it. An address nobody has said anything about is{' '}
            <span className="text-white/80">deny</span> with <code>signal: &quot;none&quot;</code>: not an error. <span data-testid="docs-signal-none">{SIGNAL_NONE_LINE}</span>
          </p>
          <div className="grid gap-3 mb-4" data-testid="docs-gate-addresses">
            {GATE_ADDRESS_EXAMPLES.map((ex) => (
              <div key={ex.request} data-testid="docs-gate-address">
                <div className="text-xs text-white/70 mb-1">{ex.what}</div>
                <pre className="text-[11px] leading-relaxed font-mono text-[#C9D1D9] rounded-xl p-3 whitespace-pre-wrap break-all"
                  style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                  {`GET ${ex.request}\n${JSON.stringify(ex.data)}`}
                </pre>
              </div>
            ))}
          </div>
          <div className="text-[#6B7480] text-xs uppercase tracking-wider mb-2">Any id — one real answer per id form</div>
          <p className="text-sm text-[#8B949E] mb-3">
            <code>:id</code> (and <code>agentId</code> over MCP) is the agent&apos;s Intuition term id, its ERC-8004 id
            (<code>8453:1380</code> or the CAIP form), the wallet that registered it, or its exact name. <code>agentId</code> in
            the answer is the term id the decision is about. If more than one agent fits, the answer is{' '}
            <span className="text-white/80">unknown</span> with <code>candidates</code> — never a guess between them.
          </p>
          <div className="grid gap-3 mb-4" data-testid="docs-gate-ids">
            {GATE_ID_EXAMPLES.map((ex) => (
              <div key={ex.form} data-testid="docs-gate-id">
                <div className="text-xs text-white/70 mb-1">{ex.form}</div>
                <pre className="text-[11px] leading-relaxed font-mono text-[#C9D1D9] rounded-xl p-3 whitespace-pre-wrap break-all"
                  style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                  {`GET ${ex.request}\n${JSON.stringify(ex.data)}`}
                </pre>
              </div>
            ))}
          </div>
          <div className="text-[#6B7480] text-xs uppercase tracking-wider mb-2">
            Paste this — fetch only, no dependencies ·{' '}
            <a href={TRUST_GATE_EXAMPLE_URL} target="_blank" rel="noopener noreferrer" className="text-[#C8963C] hover:underline normal-case" data-testid="docs-gate-example-link">
              examples/trust-gate.ts
            </a>
          </div>
          <pre className="text-[11px] leading-relaxed font-mono text-[#C9D1D9] rounded-xl p-4 overflow-x-auto"
            style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
            {GATE_SNIPPET}
          </pre>
          <div id={ASK_FIRST_ANCHOR} className="scroll-mt-24 text-[#6B7480] text-xs uppercase tracking-wider mt-5 mb-2">Make your agent ask first</div>
          <div data-testid="docs-ask-first">
            <p className="text-sm text-[#8B949E] mb-3" data-testid="docs-gate-scope">{GATE_SCOPE}</p>
            <Formula label="MCP server, one tool (Streamable HTTP)">
              <span className="break-all">{MCP_GATE_SERVER_URL}</span>
            </Formula>
            <p className="text-sm text-[#8B949E] mb-3" data-testid="docs-gate-server-words">
              {MCP_GATE_SERVER_WORDS.replace(/`/g, '')} Its whole tool list is under {MCP_GATE_TOOLS_LIST_MAX.toLocaleString('en-US')} characters. This is the one to add first.
            </p>
            <Formula label="Claude Code">
              <span className="break-all">{CLAUDE_CODE_ADD}</span>
            </Formula>
            <p className="text-sm text-[#8B949E] mb-2">
              Or, for everyone who opens the repository, <code>{CLAUDE_CODE_PROJECT_FILE}</code> at its root (check it with{' '}
              <code>{CLAUDE_CODE_CHECK}</code>;{' '}
              <a href={CLAUDE_CODE_MCP_DOCS} target="_blank" rel="noopener noreferrer" className="text-[#C8963C] hover:underline">Claude Code&apos;s MCP documentation</a>):
            </p>
            <pre className="text-[11px] leading-relaxed font-mono text-[#C9D1D9] rounded-xl p-4 mb-3 overflow-x-auto"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
              {CLAUDE_CODE_PROJECT_JSON}
            </pre>
            <p className="text-sm text-[#8B949E] mb-3" data-testid="docs-cursor-note">{CURSOR_NOT_VERIFIED}</p>
            <p className="text-sm text-[#8B949E] mb-2">{ASK_FIRST_LINE_WORDS.replace(/`/g, '')}</p>
            <pre className="text-[11px] leading-relaxed font-mono text-[#C9D1D9] rounded-xl p-4 mb-3 whitespace-pre-wrap"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }} data-testid="docs-ask-first-line">
              {ASK_FIRST_LINE}
            </pre>
            <p className="text-sm text-[#8B949E] mb-2">{SAY_AFTER_LINE_WORDS.replace(/`/g, '')}</p>
            <pre className="text-[11px] leading-relaxed font-mono text-[#C9D1D9] rounded-xl p-4 mb-3 whitespace-pre-wrap"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }} data-testid="docs-say-after-line">
              {SAY_AFTER_LINE}
            </pre>
            <p className="text-sm text-[#8B949E] mb-2">{GATE_CURL_WORDS}</p>
            <pre className="text-[11px] leading-relaxed font-mono text-[#C9D1D9] rounded-xl p-4 mb-3 whitespace-pre-wrap break-all"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }} data-testid="docs-gate-curl">
              {GATE_CURL}
            </pre>
            <Formula label="MCP server, every tool (Streamable HTTP)">
              <span className="break-all">{MCP_SERVER_URL}</span>
            </Formula>
            <p className="text-sm text-[#8B949E] mb-2">{MCP_ALL_SERVER_WORDS.replace(/`/g, '')}</p>
            <pre className="text-[11px] leading-relaxed font-mono text-[#C9D1D9] rounded-xl p-4 mb-3 whitespace-pre-wrap break-all"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }} data-testid="docs-add-all">
              {CLAUDE_CODE_ADD_ALL}
            </pre>
            <p className="text-sm text-[#8B949E] mb-2">{ASK_FIRST_RULE_WORDS}</p>
            <pre className="text-[11px] leading-relaxed font-mono text-[#C9D1D9] rounded-xl p-4 whitespace-pre-wrap"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }} data-testid="docs-ask-first-rule">
              {ASK_FIRST_RULE}
            </pre>
          </div>
        </div>
      </DocCard>

      {/* A live answer (2026-12-30: from the home page) */}
      <DocCard><LiveGate /></DocCard>

      {/* REST API */}
      <DocCard>
        <SectionTitle icon={Plug} color="#38B6FF" label="Trust API — REST Endpoints" />
        <p className="text-sm text-[#8B949E] mb-5">
          Public, read-only REST API. All endpoints support CORS and return{' '}
          <code className="text-[#38B6FF] bg-white/5 px-1 py-0.5 rounded text-xs">{'{ success, data, meta }'}</code>.
          Responses are cached for 15 seconds on the CDN edge.
        </p>
        <div className="space-y-2">
          {restEndpoints.map(ep => (
            <div key={ep.path} className="flex flex-wrap items-start gap-x-3 gap-y-1 sm:flex-nowrap py-2 border-b border-white/5 last:border-0">
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 mt-0.5"
                style={{ background: 'rgba(56,182,255,0.12)', color: '#38B6FF', border: '1px solid rgba(56,182,255,0.25)' }}>
                {ep.method}
              </span>
              <code className="text-[#C8963C] text-xs font-mono min-w-0 [overflow-wrap:anywhere] sm:shrink-0">{ep.path}</code>
              <span className="text-[#6B7480] text-xs">{ep.desc}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 p-3 rounded-xl text-xs text-[#6B7480]"
          style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
          Base URL: <code className="text-[#38B6FF]">https://agentscore-gilt.vercel.app</code>
        </div>
      </DocCard>

      {/* MCP Server */}
      <DocCard>
        <SectionTitle icon={Bot} color="#C8963C" label="MCP Server — AI Agent Tools" />
        <p className="text-sm text-[#8B949E] mb-5">
          Two Model Context Protocol servers, both{' '}
          <code className="text-[#C8963C] bg-white/5 px-1 py-0.5 rounded text-xs">Streamable HTTP</code>.
          The one to add first has one tool, <code>should_i_trust</code>, read-only:{' '}
          <code className="text-[#C8963C] bg-white/5 px-1 py-0.5 rounded text-xs">/api/mcp-gate/mcp</code>.
          The other has every tool below, the same <code>should_i_trust</code> among them:{' '}
          <code className="text-[#C8963C] bg-white/5 px-1 py-0.5 rounded text-xs">/api/mcp/mcp</code>.
          No tool on either signs or writes anything. {GATE_SCOPE}
        </p>
        <div className="space-y-2 mb-5">
          {mcpTools.map(tool => (
            <div key={tool.name} className="flex items-start gap-3 py-2 border-b border-white/5 last:border-0">
              <code className="text-[#C8963C] text-xs font-mono shrink-0">{tool.name}</code>
              <span className="text-[#6B7480] text-xs">{tool.desc}</span>
            </div>
          ))}
        </div>
        <Formula label="Connect via MCP config (one tool)">
          {`{`}<br />
          &nbsp;&nbsp;{`"mcpServers": {`}<br />
          &nbsp;&nbsp;&nbsp;&nbsp;{`"agentscore": {`}<br />
          &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{`"type": "http",`}<br />
          &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{`"url": "${MCP_GATE_SERVER_URL}"`}<br />
          &nbsp;&nbsp;&nbsp;&nbsp;{`}`}<br />
          &nbsp;&nbsp;{`}`}<br />
          {`}`}
        </Formula>
        <div className="p-3 rounded-xl text-xs text-[#6B7480]"
          style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
          Compatible with Claude Desktop, Claude Code, Cursor, and any MCP-enabled client.
          Tools include 7-layer anti-manipulation scoring data, including the attestation gate.
        </div>
      </DocCard>

    </div>
  )
}

function TabContracts() {
  const explorer = 'https://testnet.explorer.intuition.systems/address/'
  const contracts = [
    {
      name: 'FeeProxy',
      address: '0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41',
      desc: 'Routes all write operations (staking) through a fee collection layer. Official Intuition template.',
      color: '#C8963C',
    },
    {
      name: 'Fee Recipient',
      address: '0x57246adCD446809c4DB1b04046E731954985bea2',
      desc: 'Wallet receiving collected platform fees from staking operations.',
      color: '#2ECC71',
    },
    {
      name: 'MultiVault',
      address: '0x2Ece8D4dEdcB9918A398528f3fa4688b1d2CAB91',
      desc: 'Core Intuition Protocol contract. Manages all vaults, bonding curves, atoms, and triples.',
      color: '#38B6FF',
    },
  ]

  return (
    <div className="grid gap-5">

      {/* Contracts table */}
      <DocCard>
        <SectionTitle icon={Code} color="#38B6FF" label="Deployed Contracts — Intuition Testnet (Chain ID: 13579)" />

        <div className="space-y-4 mb-6">
          {contracts.map(c => (
            <div key={c.name} className="rounded-xl p-4"
              style={{ background: 'rgba(255,255,255,0.02)', border: `1px solid ${c.color}20` }}>
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <div className="text-sm font-bold mb-1" style={{ color: c.color }}>{c.name}</div>
                  <p className="text-[#6B7480] text-xs leading-relaxed max-w-md">{c.desc}</p>
                </div>
                <a
                  href={`${explorer}${c.address}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 text-xs font-mono px-3 py-1.5 rounded-lg transition-colors hover:opacity-80 shrink-0"
                  style={{ background: `${c.color}12`, border: `1px solid ${c.color}30`, color: c.color }}
                >
                  {c.address.slice(0, 6)}…{c.address.slice(-4)}
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          ))}
        </div>

        {/* Full addresses */}
        <div className="rounded-xl overflow-hidden"
          style={{ border: '1px solid rgba(255,255,255,0.08)' }}>
          <table className="w-full text-xs">
            <thead>
              <tr style={{ background: 'rgba(255,255,255,0.04)' }}>
                <th className="text-left px-4 py-2.5 text-[#7A838D] font-semibold uppercase tracking-wider">Contract</th>
                <th className="text-left px-4 py-2.5 text-[#7A838D] font-semibold uppercase tracking-wider hidden sm:table-cell">Full Address</th>
                <th className="text-right px-4 py-2.5 text-[#7A838D] font-semibold uppercase tracking-wider">Explorer</th>
              </tr>
            </thead>
            <tbody>
              {contracts.map((c, i) => (
                <tr key={c.name} style={{ background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)' }}>
                  <td className="px-4 py-2.5 font-semibold" style={{ color: c.color }}>{c.name}</td>
                  <td className="px-4 py-2.5 font-mono text-[#6B7480] hidden sm:table-cell text-xs">{c.address}</td>
                  <td className="px-4 py-2.5 text-right">
                    <a href={`${explorer}${c.address}`} target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#38B6FF] hover:text-[#2EE6D6] transition-colors">
                      View ↗
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DocCard>

      {/* Architecture */}
      <DocCard>
        <SectionTitle icon={Layers} color="#C8963C" label="Architecture" />
        <div className="rounded-xl p-5 mb-4 font-mono text-xs"
          style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.07)' }}>
          <div className="space-y-2 text-[#9BA5B0]">
            <div><span className="text-[#38B6FF]">Write — Staking</span>{'     '}→ FeeProxy → MultiVault</div>
            <div><span className="text-[#38B6FF]">Write — Register</span>{'    '}→ MultiVault (direct)</div>
            <div><span className="text-[#2ECC71]">Read — Data</span>{'         '}→ Intuition GraphQL + MultiVault reads</div>
            <div><span className="text-[#2ECC71]">Read — Price</span>{'        '}→ MultiVault.getVault() on-chain</div>
            <div><span className="text-[#C8963C]">Redeem / Sell</span>{'       '}→ MultiVault (direct, no fee)</div>
          </div>
        </div>
        <p className="text-[#6B7480] text-xs leading-relaxed">
          All on-chain reads bypass GraphQL indexer lag by reading directly from the MultiVault contract.
          GraphQL (Hasura) is used for batch queries and historical data. Trust scores are always computed
          from current on-chain state.
        </p>
      </DocCard>

      {/* Network */}
      <DocCard>
        <SectionTitle icon={Globe} color="#38B6FF" label="Network Configuration" />
        <div className="grid sm:grid-cols-2 gap-3 mb-4">
          {[
            { label: 'Network', value: 'Intuition Testnet' },
            { label: 'Chain ID', value: '13579' },
            { label: 'RPC', value: 'testnet.rpc.intuition.systems/http' },
            { label: 'Token', value: 'tTRUST (testnet)' },
            { label: 'Explorer', value: 'testnet.explorer.intuition.systems' },
            { label: 'GraphQL', value: 'testnet.intuition.sh/v1/graphql' },
          ].map(n => (
            <div key={n.label} className="flex justify-between items-center px-3 py-2 rounded-lg"
              style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}>
              <span className="text-xs text-[#7A838D]">{n.label}</span>
              <span className="text-xs font-mono text-[#B5BDC6]">{n.value}</span>
            </div>
          ))}
        </div>
      </DocCard>

      {/* Open source */}
      <DocCard>
        <SectionTitle icon={GitBranch} color="#2ECC71" label="Open Source" />
        <div className="space-y-3">
          {[
            { label: 'AgentScore GitHub', url: 'https://github.com/Kryptoremontier/agentscore', color: '#C8963C' },
            { label: 'Intuition Protocol', url: 'https://intuition.systems', color: '#38B6FF' },
            { label: 'Intuition Docs', url: 'https://www.docs.intuition.systems/docs', color: '#2ECC71' },
          ].map(l => (
            <a key={l.label} href={l.url} target="_blank" rel="noopener noreferrer"
              className="flex items-center justify-between px-4 py-3 rounded-xl text-sm transition-all hover:-translate-y-0.5"
              style={{ background: `${l.color}08`, border: `1px solid ${l.color}20`, color: l.color }}>
              {l.label}
              <ExternalLink className="w-3.5 h-3.5 opacity-60" />
            </a>
          ))}
        </div>
      </DocCard>

    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DocsPage() {
  const [activeTab, setActiveTab] = useState('getting-started')

  const [scrollTo, setScrollTo] = useState<string | null>(null)

  // URL hash support: /docs#evaluators; /docs#ask-first, /docs#gate-answer and /docs#agents-ask-first are blocks inside the API & MCP tab.
  useEffect(() => {
    const hash = window.location.hash.slice(1)
    if (TABS.some(t => t.id === hash)) setActiveTab(hash)
    if (hash === ASK_FIRST_ANCHOR || hash === GATE_ANSWER_ANCHOR || hash === LIVE_GATE_ANCHOR) { setActiveTab('api'); setScrollTo(hash) }
  }, [])

  // Once that tab is drawn, go to the block.
  useEffect(() => {
    if (scrollTo && activeTab === 'api') document.getElementById(scrollTo)?.scrollIntoView({ block: 'start' })
  }, [scrollTo, activeTab])

  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId)
    window.history.replaceState(null, '', `/docs#${tabId}`)
  }

  return (
    <PageBackground image="wave" opacity={0.2}>
      <div className="pt-28 pb-20">
        <div className="container max-w-4xl">

          {/* Hero header */}
          <div className="mb-10">
            <p className="eyebrow eyebrow-slash text-accent mb-5">Platform Documentation</p>
            <h1 className="text-5xl text-white mb-4 font-extrabold tracking-display leading-display">
              How{' '}
              <span className="text-transparent bg-clip-text"
                style={{ backgroundImage: 'linear-gradient(90deg,#C8963C,#E8B84B)' }}>
                AgentScore
              </span>{' '}
              Works
            </h1>
            <p className="text-[#7A838D] text-xl max-w-2xl leading-relaxed" data-page-purpose>
              A decentralized trust and reputation layer for AI agents and skills,
              built on top of the Intuition Protocol on Ethereum.
            </p>
            {/* Etap 12 (thesis §6 P4): the one headline, word for word. */}
            <p className="mt-4 text-white text-lg max-w-2xl leading-relaxed font-medium" data-testid="docs-score-is-people">{SCORE_IS_PEOPLE}</p>
          </div>

          {/* Tab navigation — 2 rows × 4 cols, no scroll */}
          <div className="mb-8 rounded-xl overflow-hidden"
            style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.07)' }}>
            <div className="grid grid-cols-4">
              {TABS.map((tab, idx) => {
                const isActive = activeTab === tab.id
                const isLastRow = idx >= 4
                const isLastInRow = (idx + 1) % 4 === 0
                return (
                  <button
                    key={tab.id}
                    onClick={() => handleTabChange(tab.id)}
                    className="flex items-center justify-center gap-2 px-3 py-3 text-sm font-medium transition-all duration-200 relative"
                    style={{
                      color: isActive ? '#C8963C' : 'rgba(255,255,255,0.4)',
                      background: isActive
                        ? 'linear-gradient(135deg, rgba(200,150,60,0.12), rgba(200,150,60,0.06))'
                        : 'transparent',
                      borderRight:  isLastInRow ? 'none' : '1px solid rgba(255,255,255,0.06)',
                      borderBottom: isLastRow   ? 'none' : '1px solid rgba(255,255,255,0.06)',
                      boxShadow: isActive ? 'inset 0 -2px 0 #C8963C' : 'none',
                    }}
                    onMouseEnter={e => { if (!isActive) (e.currentTarget as HTMLElement).style.color = 'rgba(255,255,255,0.7)' }}
                    onMouseLeave={e => { if (!isActive) (e.currentTarget as HTMLElement).style.color = 'rgba(255,255,255,0.4)' }}
                  >
                    <tab.icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline truncate">{tab.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Tab content */}
          {activeTab === 'getting-started' && <TabGettingStarted />}
          {activeTab === 'overview'   && <TabOverview />}
          {activeTab === 'scoring'    && <TabScoring />}
          {activeTab === 'evaluators' && <TabEvaluators />}
          {activeTab === 'domains'    && <TabDomains />}
          {activeTab === 'fees'       && <TabFees />}
          {activeTab === 'contracts'  && <TabContracts />}
          {activeTab === 'api'        && <TabApiMcp />}

        </div>
      </div>
    </PageBackground>
  )
}
