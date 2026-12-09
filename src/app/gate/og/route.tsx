import { ImageResponse } from 'next/og'
import { readGateForPage } from '@/lib/gate-page-data'
import { gateViewDecision, type PageSearchParams } from '@/lib/gate-page'
import { updatedAgoLabel } from '@/lib/agents-page-types'
import { GATE_PAGE_TITLE, GATE_PAGE_DECISION, GATE_PAGE_FAILED, GATE_PAGE_REFUSED, GATE_PAGE_SUB, gateImageAge, gatePolicyWords } from '@/lib/people-copy'

/**
 * GET /gate/og?q=…&<policy> — the /gate link preview (Etap 13, run B): the decision, the thing
 * asked about, the policy in plain words and the age of the data, drawn from the same read as the
 * page (lib/gate-page-data.ts). Rendered per request and sent no-store, like /check/[id]/og: a
 * picture a platform keeps still says how old its decision is. A failed read draws UNKNOWN and no
 * numbers.
 */
export const dynamic = 'force-dynamic'
const size = { width: 1200, height: 630 }
const headers = { 'cache-control': 'no-store' } // lowercase: replaces next/og's own "immutable" key

const BG = '#0A0A0F'
const ACCENT = '#F5A524'
const MUTED = '#7A838D'
const TONE = { allow: '#2ECC71', deny: '#E6EDF3', unknown: ACCENT } as const

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: BG, padding: 64, color: 'white', fontFamily: 'sans-serif' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 28 }}>
        <div style={{ display: 'flex' }}>
          <span style={{ color: 'white', fontWeight: 700 }}>Agent</span>
          <span style={{ color: ACCENT, fontWeight: 700 }}>Score</span>
        </div>
        <span style={{ color: MUTED, fontSize: 24 }}>{GATE_PAGE_TITLE}</span>
      </div>
      {children}
    </div>
  )
}

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

export async function GET(request: Request) {
  const url = new URL(request.url)
  const sp: PageSearchParams = {}
  for (const name of new Set(url.searchParams.keys())) sp[name] = url.searchParams.getAll(name)
  const read = await readGateForPage(sp)

  if (read.status !== 'asked') {
    return new ImageResponse(
      <Frame><div style={{ display: 'flex', marginTop: 180, fontSize: 40, color: '#B5BDC6' }}>{read.status === 'refused' ? GATE_PAGE_REFUSED : GATE_PAGE_SUB}</div></Frame>,
      { ...size, headers },
    )
  }

  const decision = gateViewDecision(read.view)
  const answer = read.view.status === 'answer' ? read.view.answer : null
  const name = answer?.subject?.name ?? read.q
  return new ImageResponse(
    <Frame>
      <div style={{ display: 'flex', flexDirection: 'column', marginTop: 36 }}>
        <div style={{ display: 'flex', fontSize: name.length > 34 ? 38 : 52, fontWeight: 700, color: 'white' }}>{cut(name, 64)}</div>
        <div style={{ display: 'flex', fontSize: 148, fontWeight: 800, lineHeight: 1, marginTop: 26, color: TONE[decision] }}>{GATE_PAGE_DECISION[decision]}</div>
        <div style={{ display: 'flex', fontSize: 30, color: '#B5BDC6', marginTop: 26 }}>
          {cut(answer ? answer.summary : GATE_PAGE_FAILED, 120)}
        </div>
      </div>
      <div style={{ display: 'flex', flexGrow: 1 }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', fontSize: 22 }}>
        <span style={{ display: 'flex', color: MUTED, maxWidth: 720 }}>{cut(gatePolicyWords(read.policy), 110)}</span>
        {answer && <span style={{ color: MUTED, fontSize: 20 }}>{gateImageAge(answer.meta.dataReadAt, updatedAgoLabel(answer.meta.dataAgeSeconds))}</span>}
      </div>
    </Frame>,
    { ...size, headers },
  )
}
