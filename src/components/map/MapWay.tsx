'use client'

/** The way to the open map, above its picture (2026-12-30): "openclaw › @modelcontextprotocol/sdk › hono", each a button that goes back to it. */

import { ChevronRight } from 'lucide-react'
import { MAP_OPEN } from '@/lib/people-copy'

export function MapWay({ steps, open, onStep }: { steps: readonly string[]; open: string; onStep: (at: number) => void }) {
  return (
    <nav aria-label={MAP_OPEN.way} data-testid="map-way" className="mb-1 mt-3">
      <ol className="flex flex-wrap items-center gap-x-1 text-sm">
        {steps.map((name, i) => (
          <li key={`${i} ${name}`} className="inline-flex max-w-full items-center gap-x-1">
            <button type="button" onClick={() => onStep(i)} className="min-h-[44px] py-1 text-left font-medium text-[#C8963C] [overflow-wrap:anywhere] hover:underline" data-testid="map-way-step">{name}</button>
            <ChevronRight aria-hidden className="h-4 w-4 flex-shrink-0 text-[#7A838D]" />
          </li>
        ))}
        <li aria-current="page" className="inline-flex min-h-[44px] items-center py-1 font-semibold text-white [overflow-wrap:anywhere]" data-testid="map-way-open">{open}</li>
      </ol>
    </nav>
  )
}
