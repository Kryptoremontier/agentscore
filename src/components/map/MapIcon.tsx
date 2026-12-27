import { MAP_ICONS, type MapIconId } from '@/lib/map-icons'

/** One of the map's line icons (lib/map-icons.ts), as the canvas draws it. */
export function MapIcon({ id, className = 'h-4 w-4' }: { id: MapIconId; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      {MAP_ICONS[id].map((d) => <path key={d} d={d} />)}
    </svg>
  )
}
