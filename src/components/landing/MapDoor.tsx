'use client'

/**
 * The landing's main action (Etap 16; run 1d): one field that opens the map. What was typed is reduced to its address in the
 * browser (`askedOf`) before it is in any link, as on /map; without JavaScript the form only opens /map.
 */

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { MAP_HREF, askedOf, mapHref } from '@/lib/map-links'
import { HOME_MAP, ITEM_UNUSABLE, MAP_FIELD_PLACEHOLDER, TYPE_AN_ADDRESS } from '@/lib/people-copy'
import type { ItemUnusableReason } from '@/lib/item-address'

export function MapDoor() {
  const router = useRouter()
  const [typed, setTyped] = useState('')
  const [refused, setRefused] = useState<ItemUnusableReason | 'empty' | null>(null)
  return (
    <form
      action={MAP_HREF} className="mt-3 max-w-xl sm:mt-5" role="search" data-testid="story-map"
      onSubmit={(e) => {
        e.preventDefault()
        const asked = askedOf(typed)
        setRefused(asked.status === 'refused' ? asked.reason : asked.status === 'empty' ? 'empty' : null)
        if (asked.status !== 'refused' && asked.status !== 'empty') router.push(asked.status === 'ask' ? mapHref(asked.q) : MAP_HREF)
      }}
    >
      <label htmlFor="story-map-q" className="block text-sm font-medium text-white">{HOME_MAP.field}</label>
      <div className="mt-1.5 flex gap-2">
        <input
          id="story-map-q" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={MAP_FIELD_PLACEHOLDER}
          autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="go"
          className="h-12 min-w-0 flex-1 rounded-sm border border-white/20 bg-[#0D0F13]/90 px-4 text-base text-white placeholder:text-[#7A838D] focus:border-accent/70 focus:outline-none"
        />
        <button type="submit" className="btn-primary h-12 flex-shrink-0 px-5"><span className="sm:hidden">{HOME_MAP.buttonShort}</span><span className="hidden sm:inline">{HOME_MAP.button}</span></button>
      </div>
      {refused && <p className="mt-1.5 text-sm text-slate-300" role="alert" data-testid="story-map-refused">{refused === 'empty' ? TYPE_AN_ADDRESS : ITEM_UNUSABLE[refused]}</p>}
    </form>
  )
}
