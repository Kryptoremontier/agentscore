/** Etap 17: the folders a repo itself says its packages are in. Pure. */
import { describe, it, expect } from 'vitest'
import { PATTERNS_MAX, declaredIn, languagesOf, patternOf, patternsOf } from '../map-workspaces'

describe('one declared pattern', () => {
  it('`src/*` is the folders directly in src', () => {
    expect(patternOf('src/*')).toEqual({ parent: 'src', child: null, exact: null, deeper: false })
    expect(patternOf('./src/*/')).toEqual({ parent: 'src', child: null, exact: null, deeper: false })
  })
  it('a named folder is that one folder, and needs no listing', () => {
    expect(patternOf('apps/web')).toMatchObject({ parent: 'apps', exact: 'web', deeper: false })
    expect(patternOf('ui')).toMatchObject({ parent: '', exact: 'ui', deeper: false })
    expect(patternOf('tools/solid-lint')).toMatchObject({ parent: 'tools', exact: 'solid-lint' })
  })
  it('a star in a name matches the folders of that level only', () => {
    const p = patternOf('packages/plugin-*')!
    expect(p.parent).toBe('packages')
    expect(p.child!.test('plugin-a')).toBe(true)
    expect(p.child!.test('core')).toBe(false)
    expect(p.child!.test('plugin-a/deep')).toBe(false)
    // A dot in a name is a dot, never "any letter".
    expect(patternOf('libs/a.b*')!.child!.test('aXb1')).toBe(false)
  })
  it('one level of each pattern: what asks for more is followed one level, and marked', () => {
    expect(patternOf('packages/**')).toMatchObject({ parent: 'packages', child: null, deeper: true })
    expect(patternOf('packages/*/plugins/*')).toMatchObject({ parent: 'packages', child: null, deeper: true })
    expect(patternOf('ui-tui/packages/*')).toMatchObject({ parent: 'ui-tui/packages', child: null, deeper: false })
  })
  it('an exclusion, the main folder itself, a way out of the repo and anything odd are not patterns', () => {
    for (const raw of ['!apps/docs', '.', './', '', '   ', '../other/*', 'a/../../b', '/etc/*', 'C:\\x\\*', 'a/b/c/d/e/*', 'pa ck/*', 'x?/*', `${'a'.repeat(201)}/*`]) expect(patternOf(raw), raw).toBeNull()
  })
})

describe('what a main file declares', () => {
  it('package.json: a list, or `{ packages }`', () => {
    expect(declaredIn('package.json', JSON.stringify({ workspaces: ['src/*', 'tools/x'] }))).toEqual(['src/*', 'tools/x'])
    expect(declaredIn('package.json', JSON.stringify({ workspaces: { packages: ['packages/*'], nohoist: ['**/react'] } }))).toEqual(['packages/*'])
    expect(declaredIn('package.json', JSON.stringify({ workspaces: 'src/*' }))).toEqual([])
    expect(declaredIn('package.json', JSON.stringify({ name: 'x' }))).toEqual([])
    expect(declaredIn('package.json', '{ not json')).toEqual([])
  })
  it('pnpm-workspace.yaml: the items of `packages:` and nothing else of the file', () => {
    // openclaw's and hermes-agent's, as they were on 2026-12-29.
    const openclaw = 'packages:\n  - .\n  - ui\n  - packages/*\n  - extensions/*\n  - examples/*\n  - tools/solid-lint\n\nminimumReleaseAge: 10080\n\nminimumReleaseAgeExclude:\n  - "@openclaw/*"\n  - "acpx"\n'
    expect(declaredIn('pnpm-workspace.yaml', openclaw)).toEqual(['.', 'ui', 'packages/*', 'extensions/*', 'examples/*', 'tools/solid-lint'])
    const hermes = "packages:\n  - apps/*\n  # The docs app keeps its own lockfile.\n  - '!apps/docs'\n  - ui-tui\n  - ui-tui/packages/*   # nested\n  - web\n\nengineStrict: true\n"
    expect(declaredIn('pnpm-workspace.yaml', hermes)).toEqual(['apps/*', '!apps/docs', 'ui-tui', 'ui-tui/packages/*', 'web'])
    expect(declaredIn('pnpm-workspace.yaml', 'packages: ["a/*", \'b\']\nonlyBuiltDependencies:\n  - esbuild\n')).toEqual(['a/*', 'b'])
    expect(declaredIn('pnpm-workspace.yaml', 'onlyBuiltDependencies:\n  - unrs-resolver\nminimumReleaseAge: 2880\n')).toEqual([])
  })
  it('pyproject.toml: uv\'s workspace members, and Poetry\'s dependencies with a path', () => {
    const uv = '[project]\nname = "crewai-workspace"\n\n[tool.uv.workspace]\nmembers = [\n    "lib/crewai",\n    "lib/crewai-tools",\n]\n\n[tool.uv.sources]\ncrewai = { workspace = true }\n'
    expect(declaredIn('pyproject.toml', uv)).toEqual(['lib/crewai', 'lib/crewai-tools'])
    const poetry = '[tool.poetry.dependencies]\npython = "^3.11"\ncore = { path = "libs/core", develop = true }\nrequests = "^2"\nother = {path="../outside"}\n'
    expect(declaredIn('pyproject.toml', poetry)).toEqual(['libs/core', '../outside'])
    expect(declaredIn('pyproject.toml', '[project]\ndependencies = ["requests"]\n')).toEqual([])
  })
  it('any other file declares nothing', () => {
    expect(declaredIn('requirements.txt', 'packages:\n  - a/*\n')).toEqual([])
    expect(declaredIn('.mcp.json', JSON.stringify({ workspaces: ['a/*'] }))).toEqual([])
  })
})

describe('the patterns of a repo', () => {
  it('each once, in the order declared, across its files; what is not a pattern is dropped', () => {
    const { patterns, more } = patternsOf([
      { path: 'package.json', text: JSON.stringify({ workspaces: ['apps/*', 'packages/*', '../out'] }) },
      { path: 'pnpm-workspace.yaml', text: "packages:\n  - packages/*\n  - '!apps/docs'\n  - web\n" },
    ])
    expect(patterns.map((p) => `${p.parent}|${p.exact ?? '*'}`)).toEqual(['apps|*', 'packages|*', '|web'])
    expect(more).toBe(0)
  })
  it('at most PATTERNS_MAX are followed, and the rest are counted', () => {
    const many = Array.from({ length: PATTERNS_MAX + 5 }, (_, i) => `dir${i}/*`)
    const { patterns, more } = patternsOf([{ path: 'package.json', text: JSON.stringify({ workspaces: many }) }])
    expect(patterns).toHaveLength(PATTERNS_MAX)
    expect(more).toBe(5)
  })
})

describe('languages the map does not read', () => {
  it('by the project file in the main folder, each once', () => {
    expect(languagesOf(['README.md', 'Cargo.toml', 'go.mod', 'package.json'])).toEqual(['Rust', 'Go'])
    expect(languagesOf(['pom.xml', 'build.gradle.kts', 'App.sln', 'Gemfile'])).toEqual(['Java', 'Ruby', '.NET'])
    expect(languagesOf(['package.json', 'pyproject.toml', 'cargo.toml.bak'])).toEqual([])
  })
})
