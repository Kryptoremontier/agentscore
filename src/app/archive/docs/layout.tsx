import type { Metadata } from 'next'

/** The documentation from before Etap 19 A (the builder's page is /docs). Part of the archive: the routes work, robots are asked to leave it. */
export const metadata: Metadata = {
  title: 'Older documentation · AgentScore',
  description: 'Registering agents, claims, evaluators, the backing score, fees and contracts.',
}

export default function ArchiveDocsLayout({ children }: { children: React.ReactNode }) {
  return children
}
