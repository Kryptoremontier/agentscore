/**
 * Etap 16: reads every line of lib/package-seeds.ts again. Read-only.
 *
 *   npm run check:package-seeds
 *
 * npm and PyPI entries come from the registries, the rest from the listed repositories' READMEs
 * (raw.githubusercontent.com). A line whose source no longer says so is printed, and the run fails.
 */
import { it, expect } from 'vitest'
import { PACKAGE_SEEDS, type PackageSeed } from '../../src/lib/package-seeds'

/** GitHub's new names for listed repositories, seen as one HEAD commit under both (2026-12-26). */
const RENAMED: Record<string, string> = { 'github.com/stripe/agent-toolkit': 'github.com/stripe/ai' }

const kept = new Map<string, Promise<string>>()
const text = (url: string) => {
  let p = kept.get(url)
  if (!p) kept.set(url, (p = fetch(url, { signal: AbortSignal.timeout(20_000) }).then((r) => (r.ok ? r.text() : ''))))
  return p
}

async function says([host, name, seed, source]: PackageSeed): Promise<boolean> {
  const names = [seed, RENAMED[seed]].filter(Boolean).map((s) => s.toLowerCase())
  const has = (hay: unknown) => { const h = JSON.stringify(hay ?? '').toLowerCase(); return names.some((n) => new RegExp(`${n.replace(/[.]/g, '\\.')}(?![\\w-])`).test(h)) }
  if (source === 'readme') {
    const readme = (await text(`https://raw.githubusercontent.com/${seed.slice('github.com/'.length)}/HEAD/README.md`)).toLowerCase()
    return readme.includes(name.replace(/^\*/, ''))
  }
  const entry = JSON.parse(await text(host === 'npm' ? `https://registry.npmjs.org/${name.replace('/', '%2f')}/latest` : `https://pypi.org/pypi/${name}/json`) || '{}')
  if (host === 'npm') return source === 'repository' ? has(entry.repository) : has([entry.homepage, entry.bugs])
  return source === 'repository' ? has(entry.info?.project_urls) : has(entry.info?.description)
}

it('every line still says so', async () => {
  const wrong: string[] = []
  const todo = [...PACKAGE_SEEDS]
  await Promise.all(Array.from({ length: 10 }, async () => {
    for (let line = todo.shift(); line; line = todo.shift()) if (!(await says(line).catch(() => false))) wrong.push(line.join('  '))
  }))
  console.log(`${PACKAGE_SEEDS.length} lines read, ${wrong.length} no longer say so`)
  for (const w of wrong) console.log(`  ${w}`)
  expect(wrong).toEqual([])
})
