'use client'

/**
 * "Get a link to this list" (Etap 16, run 2), after a paste. A link is made only by the person's own
 * click, after they were shown exactly which addresses go into it; it holds those and nothing else
 * (lib/map-list.ts). A config never gets one. Nothing is sent or stored here: the link is the page's
 * own address.
 */

import { useState } from 'react'
import { LIST_MAX, type ListOffer } from '@/lib/map-list'
import { MAP_LIST, mapListTooMany } from '@/lib/people-copy'

export function MapListOffer({ offer, onMake }: { offer: ListOffer; onMake: (addresses: string[]) => void }) {
  const [open, setOpen] = useState(false)
  // A config, or a command: no button and no line. It was never a list.
  if (offer.status === 'no' && offer.why === 'config') return null
  if (offer.status === 'no') return <p className="mt-2 max-w-2xl text-sm text-[#B5BDC6]" data-testid="map-list-no-link" data-why={offer.why}>{offer.why === 'many' ? mapListTooMany(offer.count, LIST_MAX) : MAP_LIST.noOther}</p>
  if (!open) return <p className="mt-3"><button type="button" onClick={() => setOpen(true)} className="btn-secondary h-11 px-5" data-testid="map-list-offer">{MAP_LIST.offer}</button></p>
  return (
    <div className="mt-3 max-w-2xl rounded-2xl border border-white/10 bg-[#111318]/85 p-4" data-testid="map-list-confirm">
      <p className="text-sm text-white">{MAP_LIST.goes}</p>
      <ol className="mt-2 list-decimal pl-5 font-mono text-xs leading-6 text-[#D7DBE0]" data-testid="map-list-goes">
        {offer.addresses.map((a) => <li key={a} className="break-all">{a}</li>)}
      </ol>
      <p className="mt-2 text-sm text-[#B5BDC6]">{MAP_LIST.anyone}</p>
      <p className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => onMake(offer.addresses)} className="btn-primary h-11 px-5" data-testid="map-list-make">{MAP_LIST.make}</button>
        <button type="button" onClick={() => setOpen(false)} className="btn-secondary h-11 px-5">{MAP_LIST.cancel}</button>
      </p>
    </div>
  )
}
