/** Playwright globalTeardown: what the run asked of the indexer, minute by minute (indexer-pacer.cjs). */
import { pacerStats } from './indexer-pace'

export default async function pacerReport() {
  const s = await pacerStats()
  if (!s) return console.log('[indexer-pacer] not running: indexer requests were not paced')
  const busiest = Math.max(0, ...Object.values(s.perMinute))
  console.log(
    `[indexer-pacer] ${s.tickets} indexer requests (${Object.entries(s.byWho).map(([who, n]) => `${who} ${n}`).join(', ')}); ` +
    `busiest minute ${busiest} of ${s.perMinuteLimit} allowed; ${s.waited} waited their turn, the longest ${(s.maxWaitMs / 1000).toFixed(1)} s${s.refunded ? `; ${s.refunded} gave up in the queue` : ''}`)
  if (s.memoHits != null) console.log(`[indexer-pacer] the pages' reads: ${s.memoMisses ?? 0} went to the indexer, ${s.memoHits} were the same read again and shared its answer`)
  if (s.serverMemoHits != null) console.log(`[indexer-pacer] the server's reads: ${s.serverMemoMisses ?? 0} went to the indexer, ${s.serverMemoHits} were the same read again and shared its answer`)
  // Minute by minute: how near the run came to its own limit, and for how long.
  const minutes = Object.entries(s.perMinute).sort(([a], [b]) => a.localeCompare(b))
  if (minutes.length) console.log(`[indexer-pacer] minute by minute: ${minutes.map(([, n]) => n).join(' ')}`)
  // The server's reads by name, the most frequent first: where a spent minute comes from.
  const top = Object.entries(s.byRead ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 6)
  if (top.length) console.log(`[indexer-pacer] the server's most frequent reads: ${top.map(([read, n]) => `${read} ${n}`).join(', ')}`)
}
