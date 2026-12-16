/**
 * Etap 14h: who would hold the "First 100" mark today, and who is on the way. Read-only.
 *
 *   npm run first-100
 *
 * It runs the app's own read and rule (lib/first-100-data.ts, lib/first-100.ts) against the live
 * indexer. Nothing is signed or sent.
 */
import { it } from 'vitest'
import { readFirstRows } from '../../src/lib/first-100-data'
import { firstHundredOf, FIRST_HUNDRED } from '../../src/lib/first-100'

it('the First 100 today (read-only)', async () => {
  const rows = await readFirstRows()
  const now = Date.now()
  const first = firstHundredOf(rows.deposits, rows.redemptions, now, new Set(['0x2f76ef07df7b3904c1350e24ad192e507fd4ec41']))
  console.log(`\nRead ${new Date(now).toISOString()}: ${rows.deposits.length} deposits and ${rows.redemptions.length} redemptions on the trust contexts' statements.`)
  console.log(`\nFirst ${FIRST_HUNDRED}: ${first.holders.length} given, ${FIRST_HUNDRED - first.holders.length} left.`)
  for (const h of first.holders) console.log(`  #${h.number}  ${h.wallet}  came to count ${new Date(h.countedAt).toISOString()}`)
  console.log(`\nOn the way: ${first.pending.length}`)
  for (const p of first.pending) console.log(`  ${p.wallet}  counts from ${new Date(p.countsFrom).toISOString()}`)
}, 120_000)
