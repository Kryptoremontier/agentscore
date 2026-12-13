'use client'

import React, { Component, ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { crashReportOf } from '@/lib/crash-report'
import { CrashScreen } from '@/components/shared/CrashScreen'
import { Tripwire } from '@/components/shared/BlockBoundary'

interface Props {
  children: ReactNode
  fallback?: ReactNode
}

interface BoundaryProps extends Props {
  pathname: string | null
}

interface State {
  caught: boolean
  error: unknown
  componentStack: string | null
  at: Date | null
  /** The page the error was caught on: a crash on one page is not shown on the next. */
  path: string | null
}

const CLEAR: State = { caught: false, error: null, componentStack: null, at: null, path: null }

/** Next's own control-flow throws (redirect, notFound, bail-outs): not crashes, and not ours to draw. */
function isNextSignal(error: unknown): boolean {
  const digest = error !== null && typeof error === 'object' ? (error as { digest?: unknown }).digest : undefined
  return typeof digest === 'string' && (digest.startsWith('NEXT_') || digest === 'BAILOUT_TO_CLIENT_SIDE_RENDERING' || digest === 'DYNAMIC_SERVER_USAGE')
}

/**
 * The app's one error boundary, around every page (app/layout.tsx). Etap 12e: there is no
 * app/error.tsx any more. Next's own boundary gives an error page the error but not React's
 * component stack; a class boundary gets both. So this one catches, logs the message, the stack and
 * the component stack with `console.error` (kept in production: next.config.js), and draws the
 * friendly screen with the same facts small under its buttons (components/shared/CrashScreen.tsx).
 * Going to another page clears it, as Next's boundary did.
 */
class Boundary extends Component<BoundaryProps, State> {
  override state: State = CLEAR

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { caught: true, error, at: new Date() }
  }

  static getDerivedStateFromProps(props: BoundaryProps, state: State): Partial<State> | null {
    if (!state.caught) return null
    if (state.path === null) return { path: props.pathname ?? '' }
    return (props.pathname ?? '') === state.path ? null : CLEAR
  }

  override componentDidCatch(error: unknown, errorInfo: React.ErrorInfo) {
    const componentStack = errorInfo?.componentStack ?? null
    this.setState({ componentStack })
    if (isNextSignal(error)) return
    // Text first: a console that prints an Error object as "{}" (a phone's remote log) still shows it.
    console.error(crashReportOf({ error, componentStack, path: this.props.pathname, at: this.state.at, build: process.env.NEXT_PUBLIC_BUILD_SHA }).logText)
    console.error(error)
  }

  handleReset = () => {
    this.setState(CLEAR)
  }

  override render() {
    if (!this.state.caught) return <><Tripwire name="page" />{this.props.children}</>
    if (isNextSignal(this.state.error)) throw this.state.error
    if (this.props.fallback) return this.props.fallback
    const report = crashReportOf({
      error: this.state.error,
      componentStack: this.state.componentStack,
      path: this.state.path ?? this.props.pathname,
      at: this.state.at,
      build: process.env.NEXT_PUBLIC_BUILD_SHA,
    })
    return <CrashScreen report={report} onReset={this.handleReset} />
  }
}

export function ErrorBoundary({ children, fallback }: Props) {
  const pathname = usePathname()
  return <Boundary pathname={pathname} fallback={fallback}>{children}</Boundary>
}
