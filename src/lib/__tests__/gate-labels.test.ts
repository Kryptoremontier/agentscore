/**
 * Etap 14c — the labels for agents that ask: kind and the declared category after every older key,
 * read after the decision. A failed read is "unread", never "none" and never a guess.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

const cohort = vi.hoisted(() => ({ fail: false, agents: [] as Array<{ termId: string; declaredSkills: string[] | null; declaredDomains: string[] | null }> }))
vi.mock('../api-data', () => ({
  loadErc8004Cohort: vi.fn(async () => {
    if (cohort.fail) throw new Error('indexer down')
    return { agents: cohort.agents }
  }),
}))
const words = vi.hoisted(() => ({ fail: false, words: ['postgres', 'mcp'] }))
vi.mock('../item-category-read', async (orig) => {
  const real = await orig<typeof import('../item-category-read')>()
  const { categoryOf } = await import('../item-category')
  const { ourCategoryOf } = await import('../seed-items')
  return {
    ...real,
    // The read is stubbed; our label still comes from the seed file by the address, as in the real one.
    categoryOfAddress: vi.fn(async (address: string) =>
      words.fail ? categoryOf(null, ourCategoryOf(address)) : categoryOf({ source: 'github', words: words.words }, ourCategoryOf(address))),
  }
})

import { gateLabelsOf, withGateLabels, NATIVE_AGENT_LABELS, cohortAgentLabels, agentLabels } from '../gate-labels'

const AGENT = '0x' + 'a'.repeat(64)
beforeEach(() => { cohort.fail = false; cohort.agents = []; words.fail = false; words.words = ['postgres', 'mcp'] })

describe('the gate answer', () => {
  it('a tool by its address: tool, its declared category with the source and the words', async () => {
    const a = { decision: 'deny' as const, agentId: null, subject: { kind: 'item' as const, name: 'github.com/acme/db', address: 'github.com/acme/db', atom: false } }
    expect(await gateLabelsOf(a)).toEqual({ kind: 'tool', category: { id: 'data', name: 'Data & databases', source: 'github', words: ['postgres'] }, categoryStatus: 'declared' })
  })
  it('the labels come after every older key', async () => {
    const a = { decision: 'allow' as const, reason: 'r', agentId: null, usage: null, subject: { kind: 'item' as const, name: 'x', address: 'github.com/acme/db', atom: true } }
    // Etap 14e: `areaLabels` after them (an answer that names no context: an empty list).
    const labelled = await withGateLabels(a)
    expect(Object.keys(labelled)).toEqual(['decision', 'reason', 'agentId', 'usage', 'subject', 'kind', 'category', 'categoryStatus', 'areaLabels'])
    expect(labelled.areaLabels).toEqual([])
  })
  it('a skill by ARP\'s form, and a listed coding agent by our label for it', async () => {
    words.words = []
    const skill = await gateLabelsOf({ decision: 'deny', agentId: null, subject: { kind: 'item', name: 'x', address: 'github.com/anthropics/skills?skill=pdf', atom: true } })
    expect(skill.kind).toBe('skill')
    const cursor = await gateLabelsOf({ decision: 'deny', agentId: null, subject: { kind: 'item', name: 'cursor.com', address: 'cursor.com', atom: true } })
    expect(cursor).toMatchObject({ kind: 'agent', category: { id: 'coding', source: 'list' }, categoryStatus: 'declared' })
  })
  it('the read failed: unread outside the seed list, never none; a seed keeps our label, which is not a read', async () => {
    words.fail = true
    expect(await gateLabelsOf({ decision: 'allow', agentId: null, subject: { kind: 'item', name: 'github.com/acme/db', address: 'github.com/acme/db', atom: true } }))
      .toEqual({ kind: 'tool', category: null, categoryStatus: 'unread' })
    expect(await gateLabelsOf({ decision: 'allow', agentId: null, subject: { kind: 'item', name: 'cursor.com', address: 'cursor.com', atom: true } }))
      .toEqual({ kind: 'agent', category: { id: 'coding', name: 'Coding & dev tools', source: 'list', words: [] }, categoryStatus: 'declared' })
  })
  it('an agent: its OASF data when it is an ERC-8004 agent, none when registered here, unread when the cohort was not read', async () => {
    cohort.agents = [{ termId: AGENT.toUpperCase().replace('0X', '0x'), declaredSkills: ['security_privacy/vulnerability_analysis'], declaredDomains: [] }]
    const subject = { kind: 'agent' as const, name: 'A', address: null, atom: true }
    expect(await gateLabelsOf({ decision: 'allow', agentId: AGENT, subject })).toMatchObject({ kind: 'agent', category: { id: 'security', source: 'oasf' } })
    expect(await gateLabelsOf({ decision: 'allow', agentId: '0x' + 'b'.repeat(64), subject })).toEqual({ kind: 'agent', category: null, categoryStatus: 'none' })
    cohort.fail = true
    expect(await gateLabelsOf({ decision: 'allow', agentId: AGENT, subject })).toEqual({ kind: 'agent', category: null, categoryStatus: 'unread' })
  })
  it('nothing named: not found is none, a failed lookup is unread', async () => {
    expect(await gateLabelsOf({ decision: 'deny', agentId: null, subject: null })).toEqual({ kind: null, category: null, categoryStatus: 'none' })
    expect(await gateLabelsOf({ decision: 'unknown', agentId: null, subject: null })).toEqual({ kind: null, category: null, categoryStatus: 'unread' })
  })
})

describe('agent objects', () => {
  it('registered here: an agent, no category, without a read', () => {
    expect(NATIVE_AGENT_LABELS).toEqual({ kind: 'agent', category: null, categoryStatus: 'none' })
  })
  it('ERC-8004: from the OASF data the object carries; a failed classification read is unread', () => {
    expect(cohortAgentLabels({ declaredSkills: null, declaredDomains: [] })).toEqual({ kind: 'agent', category: null, categoryStatus: 'unread' })
    expect(cohortAgentLabels({ declaredSkills: ['images_computer_vision/image_generation'], declaredDomains: [] })).toMatchObject({ category: { id: 'media' } })
  })
  it('by id, case folded', async () => {
    cohort.agents = [{ termId: AGENT, declaredSkills: [], declaredDomains: [] }]
    expect((await agentLabels([AGENT.toUpperCase().replace('0X', '0x')])).get(AGENT)).toEqual({ kind: 'agent', category: null, categoryStatus: 'none' })
  })
})
