'use client'

/**
 * The landing's door to the map (Etap 16): one field. What was typed is reduced to its address in the
 * browser (`askedOf`) before it is in any link, as on /map; without JavaScript the form only opens /map.
 */

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { MAP_HREF, askedOf, mapHref } from '@/lib/map-links'
import { ITEM_UNUSABLE, LANDING_MAP, MAP_FIELD_BUTTON, MAP_FIELD_PLACEHOLDER } from '@/lib/people-copy'
import type { ItemUnusableReason } from '@/lib/item-address'

export function MapDoor() {
  const router = useRouter()
  const [typed, setTyped] = useState('')
  const [refused, setRefused] = useState<ItemUnusableReason | null>(null)
  return (
    <form
      action={MAP_HREF} className="mt-6 max-w-xl" role="search" data-testid="story-map"
      onSubmit={(e) => {
        e.preventDefault()
        const asked = askedOf(typed)
        setRefused(asked.status === 'refused' ? asked.reason : null)
        if (asked.status !== 'refused') router.push(asked.status === 'ask' ? mapHref(asked.q) : MAP_HREF)
      }}
    >
      <label htmlFor="story-map-q" className="block text-sm font-medium text-white">{LANDING_MAP.label}</label>
      <div className="mt-1.5 flex gap-2">
        <input
          id="story-map-q" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={MAP_FIELD_PLACEHOLDER}
          autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="go"
          className="h-12 min-w-0 flex-1 rounded-sm border border-white/20 bg-[#0D0F13]/90 px-4 text-base text-white placeholder:text-[#7A838D] focus:border-accent/70 focus:outline-none"
        />
        <button type="submit" className="btn-secondary h-12 flex-shrink-0 px-5">{MAP_FIELD_BUTTON}</button>
      </div>
      {refused && <p className="mt-1.5 text-sm text-slate-300" role="alert">{ITEM_UNUSABLE[refused]}</p>}
    </form>
  )
}
