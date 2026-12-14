import Link from 'next/link'
import { Settings, ChevronRight } from 'lucide-react'
import { PageBackground } from '@/components/shared/PageBackground'
import { SetupAdminClient } from '@/components/admin/SetupAdminClient'
import { SETUP_COPY } from '@/lib/admin-setup'

/** /admin/setup (Etap 12c) — behind AdminGuard (app/admin/layout.tsx). What each line means: docs/OPS.md, .env.example. */
export default function SetupAdminPage() {
  return (
    <PageBackground>
      <div className="pt-24 pb-28 md:pb-16">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">

          <div className="flex items-center gap-2 text-xs text-white/30 mb-6">
            <Link href="/" className="hover:text-[#C8963C] transition-colors">Home</Link>
            <ChevronRight className="w-3 h-3" />
            <span>Admin</span>
            <ChevronRight className="w-3 h-3" />
            <span style={{ color: '#C8963C' }}>{SETUP_COPY.title}</span>
          </div>

          <div className="mb-6">
            <h1 className="text-3xl mb-2 flex items-center gap-3 font-extrabold tracking-display leading-display">
              <Settings className="w-7 h-7" style={{ color: '#C8963C' }} />
              {SETUP_COPY.title}
            </h1>
            <p className="text-white/40 text-sm" data-page-purpose>{SETUP_COPY.lead}</p>
          </div>

          <SetupAdminClient />

        </div>
      </div>
    </PageBackground>
  )
}
