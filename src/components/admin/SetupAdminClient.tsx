'use client'

/**
 * /admin/setup (Etap 12c): what is configured on this deployment, read when the page opens. The
 * page asks GET /api/admin/setup and prints states and variable NAMES; no value of any variable is
 * in that answer (lib/admin-setup-data.ts). An answer that did not arrive makes every line
 * "couldn't check", never "ok". "Test pinning" sends no transaction and creates no atom.
 */

import { useEffect, useState } from 'react'
import { useSignMessage } from 'wagmi'
import { Loader2, RefreshCw, Check, AlertTriangle, HelpCircle } from 'lucide-react'
import {
  SETUP_COPY, PINGER_URLS, PINGER_INTERVAL,
  pingerLine, upstashLine, pinningLine, walletConnectLine, githubLine, pinTestLine, setupAnswerOf, mapAsksLine, configChecksLine,
  contractLine, contractSeenOf, contractSeenMessage, CONTRACT_SEEN_KEY, type ContractSeen,
  type PinTestAnswer, type SetupAnswer, type SetupLine, type SetupTone,
} from '@/lib/admin-setup'
import { SeedAtomsCard } from '@/components/admin/SeedAtomsCard'

type Read = { status: 'reading' } | { status: 'done'; answer: SetupAnswer | null }

const TONE: Record<SetupTone, { color: string; Icon: typeof Check }> = {
  ok: { color: '#2ECC71', Icon: Check },
  warn: { color: '#F59E0B', Icon: AlertTriangle },
  unknown: { color: '#B5BDC6', Icon: HelpCircle },
}

function State({ line, reading, testId }: { line: SetupLine; reading: boolean; testId: string }) {
  if (reading) return <p className="mt-2 text-sm text-[#7A838D] flex items-center gap-2" data-testid={testId} data-tone="reading"><Loader2 className="w-4 h-4 animate-spin" /> {SETUP_COPY.checking}</p>
  const { color, Icon } = TONE[line.tone]
  return (
    <div className="mt-2" data-testid={testId} data-tone={line.tone}>
      <p className="text-sm font-semibold flex items-start gap-2 break-words" style={{ color }}><Icon className="w-4 h-4 mt-0.5 shrink-0" /> <span className="min-w-0">{line.state}</span></p>
      {line.detail && <p className="mt-1 text-xs text-[#B5BDC6] break-words">{line.detail}</p>}
    </div>
  )
}

const Card = ({ title, testId, children }: { title: string; testId: string; children: React.ReactNode }) => (
  <section className="rounded-2xl border border-white/[0.08] bg-[#111318]/90 p-5" data-testid={testId}>
    <p className="eyebrow text-[#7A838D]">{title}</p>
    {children}
  </section>
)

export function SetupAdminClient() {
  const [read, setRead] = useState<Read>({ status: 'reading' })
  const [mapAsks, setMapAsks] = useState<unknown>(null)
  const [configChecks, setConfigChecks] = useState<unknown>(null)
  const [nonce, setNonce] = useState(0)
  const [pinTest, setPinTest] = useState<PinTestAnswer | null>(null)
  const [testing, setTesting] = useState(false)
  // The contract's values this browser saw last (localStorage); undefined = not looked up yet.
  const [seen, setSeen] = useState<ContractSeen | null | undefined>(undefined)
  const [marking, setMarking] = useState(false)
  const [markFailed, setMarkFailed] = useState(false)
  const { signMessageAsync } = useSignMessage()

  useEffect(() => {
    let cancelled = false
    setRead({ status: 'reading' })
    fetch('/api/admin/setup', { cache: 'no-store' })
      .then((res) => res.json())
      .then((body) => { if (!cancelled) setRead({ status: 'done', answer: setupAnswerOf(body) }) })
      .catch(() => { if (!cancelled) setRead({ status: 'done', answer: null }) })
    fetch('/api/admin/setup/map-asks', { cache: 'no-store' }).then((res) => res.json()).catch(() => null).then((body) => { if (!cancelled) setMapAsks(body) })
    fetch('/api/admin/setup/config-checks', { cache: 'no-store' }).then((res) => res.json()).catch(() => null).then((body) => { if (!cancelled) setConfigChecks(body) })
    return () => { cancelled = true }
  }, [nonce])

  const contractAnswer = read.status === 'done' ? read.answer : null
  // Etap 14h: the store holds the last values seen when it answers; otherwise this browser does.
  const stored = contractAnswer?.contractSeen?.status === 'read' ? contractAnswer.contractSeen : null
  const where: 'store' | 'browser' = stored ? 'store' : 'browser'
  const contract = contractLine(contractAnswer, stored ? stored.seen : seen ?? null, where)
  const seenNowKey = contract.seenNow ? `${contract.seenNow.minDepositWei}:${contract.seenNow.atomCostWei}:${contract.seenNow.tripleCostWei}` : null
  /**
   * Mark the values read now as seen. In the store: the admin wallet signs a plain message naming
   * them (no transaction) and the server stores what the contract answers. In the browser: stored here.
   */
  async function markSeen() {
    if (!contract.seenNow || marking) return
    setMarkFailed(false)
    if (where === 'browser') {
      const next: ContractSeen = { ...contract.seenNow, seenAt: new Date().toISOString() }
      try { window.localStorage.setItem(CONTRACT_SEEN_KEY, JSON.stringify(next)) } catch { /* private mode: the page still shows what was read */ }
      setSeen(next)
      return
    }
    setMarking(true)
    try {
      const issuedAt = new Date().toISOString()
      const signature = await signMessageAsync({ message: contractSeenMessage(contract.seenNow, issuedAt) })
      const res = await fetch('/api/admin/setup/contract-seen', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ signature, issuedAt }) })
      if (!res.ok) throw new Error('refused')
      setNonce((n) => n + 1) // read the page again: the store now holds these values
    } catch {
      setMarkFailed(true)
    }
    setMarking(false)
  }
  // The browser's fallback. When an answer arrives: what did this browser see last? Nothing yet →
  // these are the first seen. Different values stay until the owner marks them.
  useEffect(() => {
    if (!seenNowKey || where === 'store') return
    let stored: ContractSeen | null = null
    try { stored = contractSeenOf(window.localStorage.getItem(CONTRACT_SEEN_KEY)) } catch { /* no storage */ }
    if (stored) { setSeen(stored); return }
    setSeen(null)
    const [minDepositWei, atomCostWei, tripleCostWei] = seenNowKey.split(':')
    try { window.localStorage.setItem(CONTRACT_SEEN_KEY, JSON.stringify({ minDepositWei, atomCostWei, tripleCostWei, seenAt: new Date().toISOString() })) } catch { /* no storage */ }
  }, [seenNowKey, nonce, where])

  async function testPin() {
    if (testing) return
    setTesting(true)
    setPinTest(null)
    let answer: PinTestAnswer = { status: 'error', error: 'request-failed' }
    try {
      const res = await fetch('/api/admin/setup/test-pin', { method: 'POST', cache: 'no-store' })
      const body = await res.json() as { data?: PinTestAnswer }
      if (body?.data && typeof body.data.status === 'string') answer = body.data
    } catch {
      // the request-failed answer above
    }
    setPinTest(answer)
    setTesting(false)
  }

  const reading = read.status === 'reading'
  const answer = read.status === 'done' ? read.answer : null
  const pinger = pingerLine(answer)
  const upstash = upstashLine(answer)
  const pinning = pinningLine(answer)
  const walletConnect = walletConnectLine(answer)
  const tested = pinTest ? pinTestLine(pinTest) : null

  return (
    <div className="space-y-4" data-testid="setup-admin" data-read={read.status}>
      <Card title={SETUP_COPY.pingerTitle} testId="setup-pinger">
        <State line={pinger} reading={reading} testId="setup-pinger-state" />
        {!reading && pinger.showPingerSetup && (
          <div className="mt-3 text-xs text-[#B5BDC6] space-y-1.5" data-testid="setup-pinger-how">
            <p>{SETUP_COPY.pingerHow}</p>
            <ul className="space-y-1">
              {PINGER_URLS.map((url) => <li key={url} className="font-mono break-all text-white/80">GET {url}</li>)}
            </ul>
            <p>{PINGER_INTERVAL}.</p>
          </div>
        )}
      </Card>

      <Card title={SETUP_COPY.upstashTitle} testId="setup-upstash">
        <State line={upstash} reading={reading} testId="setup-upstash-state" />
        {!reading && upstash.showSteps && (
          <ol className="mt-3 text-xs text-[#B5BDC6] space-y-1 list-decimal list-inside break-words" data-testid="setup-upstash-steps">
            {SETUP_COPY.upstashSteps.map((step) => <li key={step}>{step}</li>)}
          </ol>
        )}
      </Card>

      <Card title={SETUP_COPY.pinningTitle} testId="setup-pinning">
        <State line={pinning} reading={reading} testId="setup-pinning-state" />
        {!reading && pinning.tone === 'warn' && <p className="mt-1 text-xs text-[#7A838D] break-words">{SETUP_COPY.pinningHow}</p>}
        <div className="mt-4 pt-4 border-t border-white/[0.07]">
          <button type="button" className="btn-secondary" onClick={testPin} disabled={testing} data-testid="setup-test-pin">
            {testing ? <><Loader2 className="w-4 h-4 animate-spin" /> {SETUP_COPY.testing}</> : SETUP_COPY.testPinning}
          </button>
          <p className="mt-2 text-xs text-[#7A838D]">{SETUP_COPY.testPinningNote}</p>
          {tested && <State line={tested} reading={false} testId="setup-test-pin-result" />}
        </div>
      </Card>

      <Card title={SETUP_COPY.walletConnectTitle} testId="setup-walletconnect">
        <State line={walletConnect} reading={reading} testId="setup-walletconnect-state" />
      </Card>

      <Card title={SETUP_COPY.githubTitle} testId="setup-github">
        <State line={githubLine(answer)} reading={reading} testId="setup-github-state" />
      </Card>

      <Card title={SETUP_COPY.mapTitle} testId="setup-map">
        <State line={mapAsksLine(mapAsks)} reading={reading} testId="setup-map-state" />
      </Card>

      <Card title={SETUP_COPY.configTitle} testId="setup-config-checks">
        <State line={configChecksLine(configChecks)} reading={reading} testId="setup-config-checks-state" />
      </Card>

      <Card title={SETUP_COPY.contractTitle} testId="setup-contract">
        <State line={contract} reading={reading || (where === 'browser' && contract.seenNow !== null && seen === undefined)} testId="setup-contract-state" />
        {!reading && contract.values.length > 0 && (
          <dl className="mt-3 text-sm space-y-1" data-testid="setup-contract-values">
            {contract.values.map((v) => (
              <div key={v.label} className="flex flex-wrap justify-between gap-x-4">
                <dt className="text-[#B5BDC6]">{v.label}</dt>
                <dd className="font-mono text-white break-all">{v.amount}</dd>
              </div>
            ))}
          </dl>
        )}
        {!reading && contract.changes.length > 0 && (
          <div className="mt-3" data-testid="setup-contract-changes">
            <ul className="text-xs space-y-1 break-words" style={{ color: '#F59E0B' }}>
              {contract.changes.map((line) => <li key={line}>{line}</li>)}
            </ul>
            <button type="button" className="btn-secondary mt-3" onClick={markSeen} disabled={marking} data-testid="setup-contract-mark-seen">{SETUP_COPY.contractMarkSeen}</button>
            {where === 'store' && <p className="mt-2 text-xs text-[#7A838D] break-words">{SETUP_COPY.contractSignToMark}</p>}
            {markFailed && <p className="mt-2 text-xs break-words" style={{ color: '#F59E0B' }} data-testid="setup-contract-mark-failed">{SETUP_COPY.contractMarkFailed}</p>}
          </div>
        )}
        {!reading && contract.seenNow !== null && (
          <p className="mt-3 text-xs text-[#7A838D] break-words" data-testid="setup-contract-where" data-where={where}>
            {where === 'store' ? SETUP_COPY.contractInStore : SETUP_COPY.contractBrowserOnly}
          </p>
        )}
        <p className="mt-3 text-xs text-[#7A838D] break-words">{SETUP_COPY.contractWhy}</p>
      </Card>

      <SeedAtomsCard />

      <div className="flex items-center justify-between gap-3 text-xs text-[#7A838D]">
        <span data-testid="setup-checked-at">{answer ? `Checked ${answer.checkedAt}` : reading ? '' : SETUP_COPY.couldNotCheck}</span>
        <button type="button" className="inline-flex items-center gap-1.5 underline hover:text-white min-h-[44px]" onClick={() => setNonce((n) => n + 1)} disabled={reading} data-testid="setup-refresh">
          <RefreshCw className="w-3.5 h-3.5" /> {SETUP_COPY.refresh}
        </button>
      </div>
    </div>
  )
}
