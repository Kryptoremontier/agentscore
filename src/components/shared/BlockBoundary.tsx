'use client'

import React, { Component, useEffect, useState, type ReactNode } from 'react'
import { crashReportOf, type CrashReport } from '@/lib/crash-report'
import { BLOCK_UNREAD_NOTE, BLOCK_UNREAD_RETRY } from '@/lib/people-copy'

interface Props {
  /** A short name for the log and the test id ("your-trust", "backing", "agent-modal"). */
  name: string
  /** The line shown in the block's place ("Couldn’t read your trust right now."). */
  line: string
  children: ReactNode
  /** A change of this value clears a caught error (another agent, another wallet). */
  resetKey?: string | null
  /** Draw something else than the default line (the agent modal: a dialog with Close). */
  fallback?: (args: { report: CrashReport; retry: () => void }) => ReactNode
  className?: string
}

interface State {
  caught: boolean
  error: unknown
  componentStack: string | null
  key: string | null
}

/**
 * One block's own error boundary (Etap 12e): an error thrown while one block renders (an odd
 * position shape, a read that answered something the block did not expect) stays in that block.
 * The block's place shows a "couldn't read" line with "Try again" and the crash reference; every
 * other part of the page renders. The error, its stack and the component stack go to
 * `console.error` (lib/crash-report.ts), like the page's boundary.
 *
 * It says "couldn't read", never an empty record: a block that failed to draw holds nothing true.
 */
export class BlockBoundary extends Component<Props, State> {
  override state: State = { caught: false, error: null, componentStack: null, key: this.props.resetKey ?? null }

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { caught: true, error }
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    const key = props.resetKey ?? null
    return key === state.key ? null : { caught: false, error: null, componentStack: null, key }
  }

  override componentDidCatch(error: unknown, errorInfo: React.ErrorInfo) {
    const componentStack = errorInfo?.componentStack ?? null
    this.setState({ componentStack })
    const path = typeof window !== 'undefined' ? window.location.pathname : null
    console.error(`[block ${this.props.name}] ${crashReportOf({ error, componentStack, path, at: new Date(), build: process.env.NEXT_PUBLIC_BUILD_SHA }).logText}`)
    console.error(error)
  }

  retry = () => {
    this.setState({ caught: false, error: null, componentStack: null })
  }

  override render() {
    if (!this.state.caught) return <><Tripwire name={this.props.name} />{this.props.children}</>
    const report = crashReportOf({ error: this.state.error, componentStack: this.state.componentStack })
    if (this.props.fallback) return this.props.fallback({ report, retry: this.retry })
    return <BlockUnread name={this.props.name} line={this.props.line} report={report} onRetry={this.retry} className={this.props.className} />
  }
}

/** What a block that could not be drawn shows in its place. No hook: a test renders it to a string. */
export function BlockUnread({ name, line, report, onRetry, className }: { name: string; line: string; report: CrashReport; onRetry?: () => void; className?: string }) {
  return (
    <div className={`rounded-2xl border border-[#F59E0B]/30 bg-[#F59E0B]/[0.06] p-4 text-left ${className ?? ''}`} role="alert" data-testid="block-unread" data-block={name}>
      <p className="text-sm text-white">{line}</p>
      <p className="text-xs text-[#B5BDC6] mt-1">{BLOCK_UNREAD_NOTE}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" onClick={(e) => { e.stopPropagation(); onRetry?.() }} className="btn-secondary !min-h-[40px] !px-4 !py-2 text-sm" data-testid="block-unread-retry">
          {BLOCK_UNREAD_RETRY}
        </button>
        <span className="text-[10px] font-mono text-[#7A838D] break-all select-all" data-testid="block-unread-ref" title={report.lines.join('\n')}>
          {report.message} · ref {report.ref}
        </span>
      </div>
    </div>
  )
}

/**
 * Draws JSX that a parent wrote inline, but inside a boundary: `<BlockBoundary><DrawInside>{() => <…/>}</DrawInside></BlockBoundary>`.
 * JSX written in a component's own `return` is evaluated while that component renders, so an error
 * in one of its expressions is the component's error, outside any boundary placed in that JSX. As
 * a function it is evaluated here, under the boundary. No hook may be called inside the function.
 */
export function DrawInside({ children }: { children: () => ReactNode }) {
  return <>{children()}</>
}

/** The harness's switch: `window.__agentscoreTripwire = '<boundary name>'`, then the event below (tests/e2e). */
export const TRIPWIRE_KEY = '__agentscoreTripwire'
export const TRIPWIRE_EVENT = 'agentscore:tripwire'

/** Draws nothing; throws while it renders when the harness has named this boundary. */
function DevTripwire({ name }: { name: string }) {
  const [, again] = useState(0)
  useEffect(() => {
    const f = () => again((n) => n + 1)
    window.addEventListener(TRIPWIRE_EVENT, f)
    return () => window.removeEventListener(TRIPWIRE_EVENT, f)
  }, [])
  if (typeof window !== 'undefined' && (window as unknown as Record<string, unknown>)[TRIPWIRE_KEY] === name) {
    throw new Error(`harness tripwire: ${name}`)
  }
  return null
}

/**
 * Throws inside a boundary when the screenshot harness asks for it, so the harness can check what
 * a real render error leaves on the page: the block's line, and everything around it. The harness
 * trips it on a page that is already interactive (an error while React is still attaching to the
 * server's HTML is another case: React itself gives up on the whole page there). Development builds
 * only (the harness runs `next dev`): in a production build this is a component that draws nothing.
 */
export const Tripwire: (props: { name: string }) => null = process.env.NODE_ENV === 'production' ? () => null : DevTripwire
