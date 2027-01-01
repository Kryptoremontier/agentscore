/** The few Redis commands the app's own stores use, over a clock the test moves. An unknown command or option throws. */
import type { UpstashCommand } from '../snapshot-store'

export function tinyRedis(start: number) {
  const clock = { now: start }
  const values = new Map<string, { v: string | Set<string> | Map<string, number>; until: number | null }>()
  const sent: string[][] = []
  const at = (key: string) => {
    const had = values.get(key)
    if (had && had.until !== null && had.until <= clock.now) { values.delete(key); return undefined }
    return had
  }
  const zset = (key: string) => {
    const had = at(key)
    if (had) return had.v as Map<string, number>
    const v = new Map<string, number>()
    values.set(key, { v, until: null })
    return v
  }
  const call: UpstashCommand = async (command) => {
    const [name, key, ...rest] = command.map(String)
    sent.push([name, key, ...rest])
    switch (name) {
      case 'GET': return (at(key)?.v as string | undefined) ?? null
      case 'MGET': return [key, ...rest].map((k) => (at(k)?.v as string | undefined) ?? null)
      case 'SET': {
        const [v, ...options] = rest
        const had = at(key)
        if (options.includes('XX') && !had) return null
        const ex = options.indexOf('EX')
        if (options.some((o, i) => !['XX', 'KEEPTTL', 'EX'].includes(o) && options[i - 1] !== 'EX')) throw new Error(`SET ${options}`)
        values.set(key, { v, until: ex >= 0 ? clock.now + Number(options[ex + 1]) * 1000 : options.includes('KEEPTTL') ? had?.until ?? null : null })
        return 'OK'
      }
      case 'SADD': { const had = at(key); const s = (had?.v as Set<string>) ?? new Set<string>(); rest.forEach((m) => s.add(m)); values.set(key, { v: s, until: had?.until ?? null }); return rest.length }
      case 'SMEMBERS': return [...((at(key)?.v as Set<string>) ?? [])]
      case 'TTL': { const had = at(key); return had ? (had.until === null ? -1 : Math.ceil((had.until - clock.now) / 1000)) : -2 }
      case 'EXPIRE': { const had = at(key); if (had) had.until = clock.now + Number(rest[0]) * 1000; return had ? 1 : 0 }
      case 'ZADD': {
        const nx = rest[0] === 'NX'
        const pairs = nx ? rest.slice(1) : rest
        const z = zset(key)
        for (let i = 0; i < pairs.length; i += 2) if (!nx || !z.has(pairs[i + 1])) z.set(pairs[i + 1], Number(pairs[i]))
        return pairs.length / 2
      }
      case 'ZCARD': return ((at(key)?.v as Map<string, number>) ?? new Map()).size
      case 'ZREMRANGEBYSCORE': { const z = at(key)?.v as Map<string, number> | undefined; for (const [m, s] of z ?? []) if (s <= Number(rest[1])) z!.delete(m); return 0 }
      case 'ZRANGE': {
        if (rest.join(' ') !== '0 -1 REV') throw new Error(`ZRANGE ${rest}`)
        return [...((at(key)?.v as Map<string, number>) ?? [])].sort((a, b) => b[1] - a[1]).map(([m]) => m)
      }
      default: throw new Error(`no such command here: ${name}`)
    }
  }
  return { call, clock, sent, keys: () => [...values.keys()].filter((k) => at(k)) }
}
