/**
 * Which tools of the home page's three maps get the warning that their repository names another
 * package (lib/registry-facts-read.ts), with what was read for each. Reads the registries live and
 * sends nothing else. `npm run check:repository-warnings`; the tools come from files written with
 * `curl -H 'X-AgentScore-Internal: 1' <site>/api/map/address?q=<repo>` (MAPS=a.json,b.json).
 */
import { it } from 'vitest'
import { readFileSync } from 'node:fs'
import { factsOfAddress, loadNpmMaintainers } from '../../src/lib/registry-facts-read'
import { inLanes } from '../../src/lib/registry-queue'

it('lists them', async () => {
  for (const file of (process.env.MAPS ?? '').split(',').filter(Boolean)) {
    const { data } = JSON.parse(readFileSync(file, 'utf8')) as { data: { tools: Array<{ address: string; via?: string[] }> } }
    const pages = Array.from(new Set(data.tools.flatMap((t) => [t.address, ...(t.via ?? [])]))).filter((a) => /^(npmjs|pypi)/.test(a))
    const read = await inLanes(pages, 8, async (a) => ({ a, ...(await factsOfAddress(a)) }))
    const tally = { true: 0, false: 0, null: 0, none: 0 }
    for (const r of read) tally[r.facts.repository ? String(r.facts.repository.confirmed) as 'true' : 'none']++
    console.log(`\n${file}: ${pages.length} package pages; repository confirmed`, JSON.stringify(tally), 'unread', read.filter((r) => r.facts.unread.length).map((r) => `${r.a}:${r.facts.unread}`).join(' '))
    for (const r of read) {
      const repo = r.parts?.repository
      if (repo?.confirmed !== false) continue
      const list = async (n: string) => JSON.stringify(await loadNpmMaintainers(n).catch(() => 'unread'))
      const npm = r.a.startsWith('npmjs')
      console.log(`${r.warnings.some((w) => w.kind === 'repository') ? 'WARNS ' : 'quiet '} ${r.a} → ${repo.address} names ${repo.names} · same hands: ${repo.sameHands}`, npm && repo.names ? `${await list(r.a.slice('npmjs.com/package/'.length))} / ${await list(repo.names)}` : '')
    }
  }
}, 600_000)
