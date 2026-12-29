/**
 * The home page's config door (Etap 17, run B), right under the hero: "Check your agent's config
 * before you turn it on." The box is the one on /check (components/check/ConfigCheck.tsx): the text
 * is read in the browser and nothing is sent before the second button. Without JavaScript the link
 * under it leads to /check, where a single address can be asked with a plain form.
 */

import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { ConfigCheck } from '@/components/check/ConfigCheck'
import { CONFIG_CHECK } from '@/lib/config-check'


export function ConfigDoor() {
  return (
    <section id="config-door" data-section="config-door" className="relative scroll-mt-20 bg-[#0D0F11]/80 py-10 sm:py-14">
      <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <ConfigCheck id="home-config" />
        <p className="mt-2">
          <Link href="/check" className="group inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-accent hover:text-[#ffc35a]" data-testid="config-door-link">
            {CONFIG_CHECK.onCheck}
            <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </p>
      </div>
    </section>
  )
}
