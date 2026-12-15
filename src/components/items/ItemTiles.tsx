import Link from 'next/link'
import type { ItemTile } from '@/lib/item-tiles'
import { checkPermalink, itemTrustLink } from '@/components/check/CheckShare'
import { kindOfItem } from '@/lib/shown-kind'
import { SHOWN_KIND_LABEL, ITEM_KIND_LABEL, ITEM_USED_IT, itemTileName, twoSidesLine, DISPUTED_LABEL } from '@/lib/people-copy'
import { categoryIn } from '@/lib/item-category'
import type { LabelsState } from '@/lib/use-labels'
import { CategoryLabel } from './CategoryLabel'

/**
 * The list's item tiles (Etap 10b): a tool or agent named by its address. Name and address only —
 * no logo, no brand asset. A tile is a link to the item's card: its permalink when the atom exists,
 * else the card by address (`/check?q=<address>`, where the first person creates it).
 *
 * An item somebody has spoken about says who ("2 people trust it for AI / Coding"); one nobody has
 * spoken about never says "0 people": it asks "Used it?". Etap 11: the people against are on the
 * same line ("… · 1 person is against it"), and a Disputed item says so.
 */
export function itemHref(tile: Pick<ItemTile, 'id' | 'address' | 'atom'>): string {
  return tile.atom ? checkPermalink(tile.id) : itemTrustLink(tile.address, null)
}

/**
 * Etap 14c: with `labels` (the list's categories) each tile also says what it does, under its kind:
 * undefined while they load, null when they could not be read ("couldn't read its category").
 */
export function ItemTiles({ tiles, testId, labels, withCategory = false }: { tiles: readonly ItemTile[]; testId: string; labels?: LabelsState; withCategory?: boolean }) {
  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3" data-testid={testId} data-count={tiles.length}>
      {tiles.map((tile) => (
        <li key={tile.id}>
          <Link
            href={itemHref(tile)}
            className="flex h-full min-h-[92px] flex-col justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 transition-colors hover:border-accent/50"
            data-testid="item-tile"
            data-address={tile.address}
            data-atom={tile.atom ? 'yes' : 'no'}
            data-people={tile.people}
            data-against={tile.against}
            data-disputed={String(tile.disputed)}
            title={tile.address}
          >
            <span className="min-w-0">
              <span className="flex items-center justify-between gap-2 text-[11px] text-[#7A838D]">
                <span>
                  <span className="font-medium text-[#B5BDC6]" data-testid="kind-label" data-kind={kindOfItem(tile)}>{SHOWN_KIND_LABEL[kindOfItem(tile)]}</span>
                  {' · '}{ITEM_KIND_LABEL[tile.kind]}
                </span>
                {tile.disputed && <span className="rounded-full border border-[#EF6B6B]/40 px-1.5 py-px font-medium text-[#EF6B6B]" data-testid="item-tile-disputed">{DISPUTED_LABEL}</span>}
              </span>
              <span className="mt-0.5 block break-words font-mono text-sm font-medium text-white">{itemTileName(tile.address)}</span>
              {withCategory && <CategoryLabel view={labels === undefined ? undefined : categoryIn(labels, tile.id)} className="mt-0.5 text-[11px]" />}
            </span>
            {tile.people > 0 || tile.against > 0
              ? <span className="text-xs text-[#B5BDC6]" data-testid="item-tile-people">{twoSidesLine(tile.people, tile.contexts, tile.against)}</span>
              : <span className="text-xs font-medium text-[#C8963C]" data-testid="item-tile-invite">{ITEM_USED_IT}</span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}
