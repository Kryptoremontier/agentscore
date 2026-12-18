import Link from 'next/link'
import { ShieldAlert, ChevronRight } from 'lucide-react'
import { PageBackground } from '@/components/shared/PageBackground'
import { PredicateWorkshop } from '@/components/admin/PredicateWorkshop'
import { WORKSHOP_COPY } from '@/lib/predicate-workshop'

/**
 * /admin/predicates (Etap 14k) — the predicate workshop, behind AdminGuard (app/admin/layout.tsx).
 * What it lists and why: lib/predicate-workshop.ts.
 */
export default function PredicatesAdminPage() {
  return (
    <PageBackground image="diagonal" opacity={0.3}>
      <div className="pt-24 pb-28 md:pb-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">

          <div className="flex items-center gap-2 text-xs text-[#7A838D] mb-6">
            <Link href="/" className="hover:text-[#C8963C] transition-colors">Home</Link>
            <ChevronRight className="w-3 h-3" />
            <span>Admin</span>
            <ChevronRight className="w-3 h-3" />
            <span className="text-[#C8963C]">Predicates</span>
          </div>

          <div className="mb-8">
            <h1 className="text-3xl mb-2 flex items-center gap-3 font-extrabold tracking-display leading-display">
              <ShieldAlert className="w-7 h-7 text-[#C8963C]" />
              {WORKSHOP_COPY.title}
            </h1>
            <p className="text-[#B5BDC6] text-sm max-w-2xl" data-page-purpose>{WORKSHOP_COPY.lead}</p>
          </div>

          <PredicateWorkshop />

        </div>
      </div>
    </PageBackground>
  )
}
