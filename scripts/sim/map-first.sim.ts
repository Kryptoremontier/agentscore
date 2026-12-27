/**
 * Etap 16, run 1d: reads every line of lib/map-first.ts again. Read-only.
 *
 *   npm run check:map-first
 *
 * npm and PyPI lines are compared with the registry's own entry (the description, or the repository
 * it names), a `list` line with the seed's `described`. A line whose source no longer says so is
 * printed, and the run fails.
 */
import { it, expect } from 'vitest'
import { FIRST_TOOLS, type FirstTool } from '../../src/lib/map-first'
import { seedOfAddress } from '../../src/lib/seed-items'

/** The package a scope's line is read from. */
const SCOPE_READ_FROM: Record<string, string> = { '@modelcontextprotocol/*': '@modelcontextprotocol/client', '@langchain/*': '@langchain/core' }

async function says([host, name, , said]: FirstTool): Promise<boolean> {
  if (host === 'list') return !!seedOfAddress(name)?.described.includes(said)
  const url = host === 'npm' ? `https://registry.npmjs.org/${(SCOPE_READ_FROM[name] ?? name).replace('/', '%2f')}/latest` : `https://pypi.org/pypi/${name}/json`
  const entry = (await fetch(url, { signal: AbortSignal.timeout(20_000) }).then((r) => (r.ok ? r.json() : {}))) as { description?: string; repository?: { url?: string } | string; info?: { summary?: string; project_urls?: Record<string, string> } }
  const words = host === 'npm' ? [entry.description, typeof entry.repository === 'string' ? entry.repository : entry.repository?.url] : [entry.info?.summary, ...Object.values(entry.info?.project_urls ?? {})]
  return words.some((w) => typeof w === 'string' && w.includes(said))
}

it('every line still says so', async () => {
  const wrong: string[] = []
  const todo = [...FIRST_TOOLS]
  await Promise.all(Array.from({ length: 10 }, async () => {
    for (let line = todo.shift(); line; line = todo.shift()) if (!(await says(line).catch(() => false))) wrong.push(line.join('  '))
  }))
  console.log(`${FIRST_TOOLS.length} lines read, ${wrong.length} no longer say so`)
  for (const w of wrong) console.log(`  ${w}`)
  expect(wrong).toEqual([])
})
