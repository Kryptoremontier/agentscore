/** Etap 20 A2, b: a version written in part. npm's own ranges are compared with npm's own reader, which comes with our tools. */
import { describe, it, expect } from 'vitest'
import { createRequire } from 'node:module'
import { notTheLatest, versionsTogether } from '../version-written'

const semver = createRequire(import.meta.url)('semver') as { satisfies(v: string, r: string): boolean }
const npm = (written: string, latest: string) => notTheLatest('npmjs.com/package/x', written, latest) === null
const py = (written: string, latest: string) => notTheLatest('pypi.org/project/x', written, latest) === null

describe('npm', () => {
  const RANGES = ['1', '1.0', '1.x', '1.0.x', 'x', '1.32', '1.32.3', 'v1.32.3', '=1.32.3', '1.32.3+b', '^1.0.0', '^1', '^1.33', '^0.1', '^0.1.2', '^0.0.3', '^0', '^0.0', '~1.32.0', '~1.32', '~1', '~>1.32', '~0.1.0', '>1', '>1.32', '>1.32.3', '>=1.32.3',
    '>= 1.0.0', '<1.5', '<2', '<=1', '<=1.32', '<=1.31', '<1', '>=1 <2', '>=1.0.0 <1.5.0', '1.0.0 - 1.40.0', '1.0 - 1.31', '1 - 2', '^0.9 || ^1.2', '0.1 || 0.2', '>=2', '^1.32.3-rc.1', '>=1.32.3-rc.1', '1.0.0-beta.1', '^2.0.0-beta.1', '2.0.0-beta.3', '>=2.0.0-alpha <3', '<2.0.0', '>*', '<*']
  const LATEST = ['1.32.3', '1.0.0', '1.0.9', '0.1.2', '0.1.9', '0.0.3', '0.2.0', '2.0.0', '2.0.0-beta.3', '1.32.3-rc.2', '10.0.0']
  it.each(LATEST)('every range says what npm says about %s', (latest) => {
    for (const r of RANGES) expect(npm(r, latest), `${r} and ${latest}`).toBe(semver.satisfies(latest, r))
  })
  it('a tag is never the latest, but for "latest" itself; what cannot be read is not checked', () => {
    for (const w of ['latest', 'LATEST', '*', '']) expect(npm(w, '1.2.3'), w).toBe(true)
    for (const w of ['next', 'beta', 'latest-1', '1.2.3.4', '>>1', '^', 'catalog:', '1 && 2', '(1)', '^1 junk']) expect(npm(w, '1.2.3'), w).toBe(false)
    expect(npm('^1', 'not-a-version')).toBe(false)
    expect(notTheLatest('npmjs.com/package/x', '^1', null)).toBe('^1')
    expect(notTheLatest('github.com/o/r', 'v1', null)).toBe('v1')
  })
})

describe('PyPI', () => {
  it.each([
    ['1.2', '1.2.0', true], ['==1.2', '1.2', true], ['1.2', '1.2.1', false], ['1.*', '1.9', true], ['==1.2.*', '1.3', false], ['!=1.2.*', '1.3', true], ['<1.2', '1.30.0', false], ['<2', '1.30.0', true], ['<=1.30', '1.30.0', true],
    ['>=1.2', '1.30.0', true], ['>=1,<2', '1.30.0', true], ['>=1,<1.5', '1.30.0', false], ['~=1.2', '1.30', true], ['~=1.2.0', '1.3', false], ['~=1', '1.3', false], ['!=1.30.0', '1.30', false], ['>1.0', '1.0.post1', false], ['>=1.0', '1.0.post1', true],
    ['1.0rc1', '1.0rc1', true], ['>=1.0rc1', '1.1', false], ['<1.0', '1.0rc1', false], ['latest', '1.0', true], ['===1.0', '1.0', true], ['1!1.0', '1.0', false], ['>=1,junk here', '1.5', false],
  ])('%s and %s: %s', (written, latest, ok) => expect(py(written, latest)).toBe(ok))
})

it('two versions of one package are both kept, and only those the latest does not satisfy are named', () => {
  const both = versionsTogether('^1.0.0', versionsTogether('1.0', '^1.0.0'))
  expect(both).toBe('^1.0.0 and 1.0')
  expect(notTheLatest('npmjs.com/package/x', both, '1.32.3')).toBe('1.0')
})
