import { GateExample } from '@/components/landing/GateExample'
import { LiveGateProvider } from '@/components/docs/LiveGateSlot'
import { getLandingGate } from '@/lib/landing-data'

/**
 * /docs: reads the live gate example on the server and hands it to the page (components/docs/LiveGateSlot.tsx).
 * Rendered and regenerated as the home page was when the example stood there: the read has its own
 * age on the page, and a failed one is said.
 */
export const dynamic = 'force-static'
export const revalidate = 120
export const fetchCache = 'default-no-store'

export default async function DocsLayout({ children }: { children: React.ReactNode }) {
  return <LiveGateProvider example={<GateExample gate={await getLandingGate()} />}>{children}</LiveGateProvider>
}
