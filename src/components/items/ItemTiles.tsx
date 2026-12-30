import Link from 'next/link'
import type { ItemTile } from '@/lib/item-tiles'
import { checkPermalink, itemTrustLink } from '@/components/check/CheckShare'
import { kindOfItem } from '@/lib/shown-kind'
import { LIST_ROW, LIST_ROWS, ListRow } from '@/components/agents/ListRow'
import { ITEM_KIND_LABEL, itemTileName } from '@/lib/people-copy'
import { onlyItsBuilder } from '@/lib/own-builder'
import { categoryIn } from '@/lib/item-category'
import type { LabelsState } from '@/lib/use-labels'
import { CategoryLabel } from './CategoryLabel'

/**
 * The list's item tiles (Etap 10b): a tool or agent named by its address. Name and address only —
 * no logo, no brand asset. A tile is a link to the item's card: its permalink when the atom exists,
 * else the card by address (`/check?q=<address>`, where the first person creates it).
 *
 * Drawn as the list's one kind of row (Etap 18, components/agents/ListRow.tsx): an item somebody has
 * spoken about says "2 people say it works for AI / Coding", the people against and "Disputed" in the same
 * sentence; one nobody has spoken about never says "0 people": it asks "Used it?".
 */
export function itemHref(tile: Pick<ItemTile, 'id' | 'address' | 'atom'>): string {
  return tile.atom ? checkPermalink(tile.id) : itemTrustLink(tile.address, null)
}

/**
 * Etap 14c: with `labels` (the list's categories) each tile also says what it does, under its kind:
 * undefined while they load, null when they could not be read ("couldn't read its category").
 */
export function ItemTiles({ tiles, testId, labels, withCategory = false, columns = true }: { tiles: readonly ItemTile[]; testId: string; labels?: LabelsState; withCategory?: boolean; columns?: boolean }) {
  return (
    <ul className={LIST_ROWS(columns)} data-testid={testId} data-count={tiles.length}>
      {tiles.map((tile) => (
        <li key={tile.id}>
          <Link
            href={itemHref(tile)}
            className={LIST_ROW}
            data-testid="item-tile"
            data-address={tile.address}
            data-atom={tile.atom ? 'yes' : 'no'}
            data-people={tile.people}
            data-against={tile.against}
            data-disputed={String(tile.disputed)}
            title={tile.address}
          >
            <ListRow
              name={itemTileName(tile.address)} kind={kindOfItem(tile)} where={ITEM_KIND_LABEL[tile.kind]} invite
              category={withCategory ? <CategoryLabel view={labels === undefined ? undefined : categoryIn(labels, tile.id)} inRow /> : null}
              people={{ for: tile.people, against: tile.against, contexts: tile.contexts, disputed: tile.disputed, onlyItsBuilder: onlyItsBuilder(tile) }}
            />
          </Link>
        </li>
      ))}
    </ul>
  )
}
