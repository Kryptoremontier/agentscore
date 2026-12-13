/**
 * Etap 12e — the error screen says what crashed, so the next crash can be diagnosed from a
 * screenshot: the friendly text stays, and under the buttons, small, the error's message, the page,
 * the components, where in the scripts, and a reference. The error and the component stack are
 * logged with console.error. A block that fails to draw is replaced by a "couldn't read" line.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { crashReportOf, componentsOf, framesOf, crashRef, CRASH_MESSAGE_MAX, CRASH_NO_MESSAGE } from '../crash-report'
import { CrashScreen, CRASH_TITLE, CRASH_TEXT } from '../../components/shared/CrashScreen'
import { BlockBoundary, BlockUnread, DrawInside, Tripwire } from '../../components/shared/BlockBoundary'
import * as copy from '../people-copy'

const SRC = path.join(__dirname, '..', '..')
const read = (f: string) => readFileSync(path.join(SRC, f), 'utf8')
const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()

/** A production stack as Chromium writes it (minified names, the deployment's query on each file). */
const CHROMIUM_STACK = `TypeError: Cannot read properties of undefined (reading 'shares')
    at a (https://agentscore-gilt.vercel.app/_next/static/chunks/app/agents/page-1a2b3c4d5e6f.js?dpl=dpl_3ELaPSea:1:5567)
    at rE (https://agentscore-gilt.vercel.app/_next/static/chunks/fd9d1056-2ccd830e3125b8d7.js?dpl=dpl_3ELaPSea:1:40344)
    at iZ (https://agentscore-gilt.vercel.app/_next/static/chunks/fd9d1056-2ccd830e3125b8d7.js?dpl=dpl_3ELaPSea:1:117027)
    at ia (https://agentscore-gilt.vercel.app/_next/static/chunks/fd9d1056-2ccd830e3125b8d7.js?dpl=dpl_3ELaPSea:1:95165)`
const CHROMIUM_COMPONENTS = `
    at BackingLinesBlock (https://agentscore-gilt.vercel.app/_next/static/chunks/app/agents/page-1a2b3c4d5e6f.js?dpl=dpl_3ELaPSea:1:5000)
    at BlockBoundary (https://agentscore-gilt.vercel.app/_next/static/chunks/2117-aa.js:1:1)
    at div
    at AgentsPageContent (https://agentscore-gilt.vercel.app/_next/static/chunks/app/agents/page-1a2b3c4d5e6f.js:1:900)
    at Suspense
    at AgentsClient (https://agentscore-gilt.vercel.app/_next/static/chunks/app/agents/page-1a2b3c4d5e6f.js:1:100)
    at ErrorBoundary (https://agentscore-gilt.vercel.app/_next/static/chunks/app/layout-9f.js:1:1)`
/** The same crash as iPhone Safari writes it. */
const SAFARI_STACK = `a@https://agentscore-gilt.vercel.app/_next/static/chunks/app/agents/page-1a2b3c4d5e6f.js?dpl=dpl_3ELaPSea:1:5567
rE@https://agentscore-gilt.vercel.app/_next/static/chunks/fd9d1056-2ccd830e3125b8d7.js?dpl=dpl_3ELaPSea:1:40344
iZ@https://agentscore-gilt.vercel.app/_next/static/chunks/fd9d1056-2ccd830e3125b8d7.js?dpl=dpl_3ELaPSea:1:117027`
const SAFARI_COMPONENTS = `
BackingLinesBlock@https://agentscore-gilt.vercel.app/_next/static/chunks/app/agents/page-1a2b3c4d5e6f.js?dpl=dpl_3ELaPSea:1:5000
BlockBoundary@https://agentscore-gilt.vercel.app/_next/static/chunks/2117-aa.js:1:1
div
AgentsPageContent@https://agentscore-gilt.vercel.app/_next/static/chunks/app/agents/page-1a2b3c4d5e6f.js:1:900
Suspense
AgentsClient@https://agentscore-gilt.vercel.app/_next/static/chunks/app/agents/page-1a2b3c4d5e6f.js:1:100`

const crash = (stack: string) => Object.assign(new TypeError("Cannot read properties of undefined (reading 'shares')"), { stack })

describe('what the screen prints (crashReportOf)', () => {
  const report = crashReportOf({ error: crash(CHROMIUM_STACK), componentStack: CHROMIUM_COMPONENTS, path: '/agents?open=0xabc#x', at: new Date('2026-12-13T16:32:10Z'), build: 'b15f1ef0123456789' })
  it('the message, the page without its query, the time, the build, the components, the script positions, a reference', () => {
    expect(report.lines).toEqual([
      "TypeError: Cannot read properties of undefined (reading 'shares')",
      'at /agents · 2026-12-13 16:32 UTC · build b15f1ef',
      'in BackingLinesBlock < BlockBoundary < AgentsPageContent < Suspense < AgentsClient',
      'stack page-1a2b3c4d5e6f.js:1:5567 < fd9d1056-2ccd830e3125b8d7.js:1:40344 < fd9d1056-2ccd830e3125b8d7.js:1:117027',
      `ref ${report.ref}`,
    ])
    expect(report.ref).toMatch(/^[0-9a-f]{8}$/)
  })
  it('Safari\'s stack formats give the same lines and the same reference', () => {
    const safari = crashReportOf({ error: crash(SAFARI_STACK), componentStack: SAFARI_COMPONENTS, path: '/agents', at: new Date('2026-12-13T16:32:10Z'), build: 'b15f1ef' })
    expect(safari.lines).toEqual(report.lines)
  })
  it('the same crash has the same reference; another message or place has another', () => {
    const again = crashReportOf({ error: crash(CHROMIUM_STACK), componentStack: CHROMIUM_COMPONENTS, path: '/check', at: new Date() })
    expect(again.ref).toBe(report.ref)
    expect(crashReportOf({ error: new Error('other'), componentStack: CHROMIUM_COMPONENTS }).ref).not.toBe(report.ref)
    expect(crashRef('a')).not.toBe(crashRef('b'))
  })
  it('an error thrown on the server keeps Next\'s digest as the reference', () => {
    const r = crashReportOf({ error: Object.assign(new Error('An error occurred in the Server Components render.'), { digest: '2841099517' }) })
    expect(r.ref).toBe('2841099517')
    expect(r.lines[r.lines.length - 1]).toBe('ref 2841099517')
  })
  it('the log has everything: the full message, the stack and the component stack', () => {
    expect(report.logText).toContain(`[crash ${report.ref}] TypeError: Cannot read properties of undefined (reading 'shares')`)
    expect(report.logText).toContain(CHROMIUM_STACK)
    expect(report.logText).toContain(`component stack:${CHROMIUM_COMPONENTS}`)
  })
  it('a long message is cut on the screen and whole in the log', () => {
    const long = 'x'.repeat(900)
    const r = crashReportOf({ error: new Error(long) })
    expect(r.message).toHaveLength(CRASH_MESSAGE_MAX)
    expect(r.message.endsWith('…')).toBe(true)
    expect(r.logText).toContain(long)
  })
  it('never throws, whatever was thrown', () => {
    const hostile = { get message() { throw new Error('getter') }, get stack() { throw new Error('getter') } }
    const circular: Record<string, unknown> = {}
    circular.self = circular
    for (const thrown of [null, undefined, 0, '', 'a string', 42, {}, [], hostile, circular, Symbol('s'), () => 1, 10n, new Error('')]) {
      const r = crashReportOf({ error: thrown, componentStack: null, path: null, at: new Date(NaN), build: null })
      expect(r.lines.length).toBeGreaterThanOrEqual(2)
      expect(r.lines[r.lines.length - 1]).toMatch(/^ref [0-9a-f]{8}$/)
      expect(typeof r.logText).toBe('string')
    }
    expect(crashReportOf({ error: null }).message).toBe(CRASH_NO_MESSAGE)
    expect(crashReportOf({ error: 'a string' }).message).toBe('a string')
    expect(crashReportOf({ error: new RangeError('Invalid time value') }).message).toBe('RangeError: Invalid time value')
  })
  it('the component stack: components only (no host element), innermost first, capped; a development stack too', () => {
    expect(componentsOf(CHROMIUM_COMPONENTS, 2)).toEqual(['BackingLinesBlock', 'BlockBoundary'])
    expect(componentsOf('\n    in YourTrustBlock (created by YourTrust)\n    in div\n    in YourTrust (at page.tsx:79)')).toEqual(['YourTrustBlock', 'YourTrust'])
    expect(componentsOf('\n    at Motion.div (webpack-internal:///x.js:1:1)\n    at https://x/y.js:1:1')).toEqual(['Motion.div'])
    expect(componentsOf(null)).toEqual([])
    expect(framesOf(undefined)).toEqual([])
    expect(framesOf('at x (webpack-internal:///(app-pages-browser)/./src/components/trust/YourTrust.tsx:507:88)')).toEqual(['YourTrust.tsx:507:88'])
  })
})

describe('the error screen', () => {
  const report = crashReportOf({ error: crash(CHROMIUM_STACK), componentStack: CHROMIUM_COMPONENTS, path: '/agents', at: new Date('2026-12-13T16:32:10Z'), build: 'b15f1ef' })
  const html = renderToStaticMarkup(createElement(CrashScreen, { report }))
  it('keeps the friendly text and the two buttons', () => {
    expect(text(html)).toContain(`${CRASH_TITLE} ${CRASH_TEXT} Try again Go Home`)
    expect(CRASH_TITLE).toBe('Something went wrong')
    expect(CRASH_TEXT).toBe('An unexpected error occurred. Please try refreshing the page.')
  })
  it('prints the lines small, under the buttons, in production too', () => {
    const digest = html.slice(html.indexOf('data-testid="crash-digest"'))
    expect(html.indexOf('data-testid="crash-digest"')).toBeGreaterThan(html.indexOf('data-testid="crash-home"'))
    for (const line of report.lines) expect(text(digest)).toContain(line)
    expect(digest).toContain('text-[10px]')
    expect(read('components/shared/CrashScreen.tsx')).not.toMatch(/NODE_ENV/)
  })
  it('one boundary catches the pages\' errors, with the component stack: there is no app/error.tsx to catch them first without it', () => {
    expect(existsSync(path.join(SRC, 'app/error.tsx'))).toBe(false)
    const boundary = read('components/shared/ErrorBoundary.tsx')
    expect(boundary).toMatch(/componentDidCatch\(error: unknown, errorInfo: React\.ErrorInfo\)/)
    expect(boundary).toMatch(/console\.error\(crashReportOf\(\{ error, componentStack, [^)]*\)\.logText\)/)
    expect(boundary).toContain('<CrashScreen report={report} onReset={this.handleReset} />')
    expect(read('app/layout.tsx')).toMatch(/<ErrorBoundary>\s*\{children\}\s*<\/ErrorBoundary>/)
    // console.error survives the production build's console removal.
    expect(readFileSync(path.join(SRC, '..', 'next.config.js'), 'utf8')).toMatch(/removeConsole: [^\n]*exclude: \['error', 'warn'\]/)
  })
  it('the root layout\'s own error page prints the lines too', () => {
    const page = read('app/global-error.tsx')
    expect(page).toContain("report.lines.join('\\n')")
    expect(page).toContain('console.error(report.logText)')
    expect(page).not.toMatch(/NODE_ENV/)
  })
})

describe('one block that fails to draw (BlockBoundary)', () => {
  const report = crashReportOf({ error: new TypeError('x is undefined'), componentStack: '\n    at YourTrustBlock (a.js:1:1)' })
  it('its place says "couldn\'t read", that it is not an empty record, and offers Try again with the reference', () => {
    const html = renderToStaticMarkup(createElement(BlockUnread, { name: 'your-trust', line: copy.YOUR_TRUST_BLOCK_UNREAD, report }))
    expect(text(html)).toBe(`${copy.YOUR_TRUST_BLOCK_UNREAD} ${copy.BLOCK_UNREAD_NOTE} ${copy.BLOCK_UNREAD_RETRY} TypeError: x is undefined · ref ${report.ref}`)
    expect(html).toContain('data-block="your-trust"')
    expect(copy.BLOCK_UNREAD_NOTE).toContain('not an empty record')
    // No number, no amount, no "0" stands in for what was not drawn.
    for (const line of [copy.YOUR_TRUST_BLOCK_UNREAD, copy.BACKING_BLOCK_UNREAD, copy.TRUST_BUTTONS_UNREAD, copy.AGENT_MODAL_UNREAD, copy.BLOCK_UNREAD_NOTE]) expect(line).not.toMatch(/\d/)
  })
  it('catching an error keeps it in the block; another agent clears it', () => {
    const error = new Error('boom')
    expect(BlockBoundary.getDerivedStateFromError(error)).toEqual({ caught: true, error })
    const state = { caught: true, error, componentStack: null, key: '0xaaa' }
    const props = { name: 'backing', line: copy.BACKING_BLOCK_UNREAD, children: null }
    expect(BlockBoundary.getDerivedStateFromProps({ ...props, resetKey: '0xaaa' }, state)).toBeNull()
    expect(BlockBoundary.getDerivedStateFromProps({ ...props, resetKey: '0xbbb' }, state)).toEqual({ caught: false, error: null, componentStack: null, key: '0xbbb' })
  })
  it('JSX handed over as a function is drawn inside the boundary', () => {
    expect(renderToStaticMarkup(createElement(DrawInside, { children: () => createElement('p', null, 'inside') }))).toBe('<p>inside</p>')
  })
  it('the wallet\'s blocks, the Trust buttons and the agent modal each sit in one', () => {
    expect(read('components/trust/YourTrust.tsx')).toMatch(/export function YourTrust\(props: [^\n]*\) \{[\s\S]{0,300}<BlockBoundary name="your-trust" line=\{YOUR_TRUST_BLOCK_UNREAD\}[^>]*>\s*<YourTrustBlock \{\.\.\.props\} \/>/)
    expect(read('components/agents/BackingLines.tsx')).toMatch(/export function BackingLines\(props: BackingLinesProps\) \{[\s\S]{0,300}<BlockBoundary name="backing" line=\{BACKING_BLOCK_UNREAD\}[^>]*>\s*<BackingLinesBlock \{\.\.\.props\} \/>/)
    expect(read('components/attest/AttestButton.tsx')).toMatch(/export function AttestButton\(props: AttestButtonProps\) \{[\s\S]{0,300}<BlockBoundary name="trust-buttons" line=\{TRUST_BUTTONS_UNREAD\}[^>]*>\s*<AttestButtonBlock \{\.\.\.props\} \/>/)
    const page = read('app/agents/agents-client.tsx')
    expect(page).toMatch(/<BlockBoundary\s+name="agent-modal"\s+line=\{AGENT_MODAL_UNREAD\}\s+resetKey=\{selectedAgent\.term_id\}/)
    expect(page).toMatch(/<DrawInside>\{\(\) => \(<>/)
    // The modal's fallback can be closed: the page under it is never left locked.
    expect(page).toMatch(/data-testid="agent-modal-unread-close"/)
  })
  it('the harness\'s tripwire is nothing in a production build', () => {
    expect(read('components/shared/BlockBoundary.tsx')).toMatch(/export const Tripwire[^\n]* = process\.env\.NODE_ENV === 'production' \? \(\) => null : DevTripwire/)
    expect(renderToStaticMarkup(createElement(Tripwire, { name: 'page' }))).toBe('')
  })
})
