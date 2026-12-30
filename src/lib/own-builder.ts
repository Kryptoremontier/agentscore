/**
 * The list's row about AgentScore itself (2026-12-30). When the only person who has spoken about it is the
 * one who builds it, the row says so instead of "1 person says it works". Words only: the person is counted,
 * ordered and gated as before, and no rule imports this (`builder-wallet.test.ts`). Pure.
 */

import { buildsAgentScore } from './builder-wallet'
import type { ItemTile } from './item-tiles'
import { SITE_URL } from './site'

/** AgentScore, by the addresses it has. Letter case is folded. */
const OWN_ADDRESSES = ['github.com/kryptoremontier/agentscore', SITE_URL.replace('https://', '')]

export const onlyItsBuilder = (tile: Pick<ItemTile, 'address' | 'onlyPerson'>): boolean =>
  OWN_ADDRESSES.includes(tile.address.toLowerCase().replace(/\/$/, '')) && buildsAgentScore(tile.onlyPerson)
