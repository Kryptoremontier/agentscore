/**
 * The seed list (Etap 10b, docs/NEW_CORE_PLAN.md §5.7): 45 addresses of tools and agents people
 * actually use, so the list is not empty before anybody has spoken.
 *
 * It is a file, not transactions: nothing here creates an atom. An address whose atom already
 * exists (ARP made it) is read like any other; one without an atom gets its atom from the first
 * person who trusts it (lib/attest-service.ts).
 *
 * Rules:
 * - the letter case is the canonical repository address's: the atom id depends on it;
 * - name and address only, no logo and no brand asset of the tool;
 * - AgentScore is not affiliated with any of them, and every item page says so (people-copy.ts
 *   ITEM_NOT_AFFILIATED);
 * - nothing of the owner's is put on top: the order inside a section is the list's own.
 *
 * Browser-safe: no I/O.
 */

import { parseItemAddress, type ItemAddress } from './item-address'

export type SeedGroup = 'mcp' | 'skills' | 'coding-agents' | 'frameworks' | 'intuition'

export const SEED_GROUPS: readonly SeedGroup[] = ['mcp', 'skills', 'coding-agents', 'frameworks', 'intuition']

export interface SeedItem {
  /** The address as listed: `host/path`, no scheme, canonical letter case. */
  address: string
  group: SeedGroup
}

const group = (g: SeedGroup, addresses: readonly string[]): SeedItem[] => addresses.map((address) => ({ address, group: g }))

export const SEED_ITEMS: readonly SeedItem[] = [
  ...group('mcp', [
    'github.com/makenotion/notion-mcp-server',
    'github.com/stripe/agent-toolkit',
    'github.com/supabase/mcp',
    'github.com/cloudflare/mcp-server-cloudflare',
    'github.com/atlassian/atlassian-mcp-server',
    'github.com/neondatabase/mcp-server-neon',
    'github.com/hashicorp/terraform-mcp-server',
    'github.com/grafana/mcp-grafana',
    'github.com/browserbase/mcp-server-browserbase',
    'github.com/apify/apify-mcp-server',
    'github.com/postmanlabs/postman-mcp-server',
    'github.com/SonarSource/sonarqube-mcp-server',
    'github.com/alchemyplatform/alchemy-mcp-server',
    'github.com/paypal/paypal-mcp-server',
    'github.com/zapier/zapier-mcp',
    'github.com/webflow/mcp-server',
    'github.com/prisma/mcp',
    'github.com/microsoft/mcp',
    'github.com/mondaycom/mcp',
    'github.com/figma/mcp-server-guide',
    'github.com/modelcontextprotocol/servers',
    'github.com/github/github-mcp-server',
    'github.com/microsoft/playwright-mcp',
    'github.com/upstash/context7',
    'github.com/getsentry/sentry-mcp',
    'github.com/0xIntuition/intuition-mcp-server',
  ]),
  ...group('skills', [
    'github.com/anthropics/skills',
    'github.com/obra/superpowers',
    'github.com/vercel-labs/agent-skills',
    'github.com/vercel-labs/agent-browser',
    'github.com/mattpocock/skills',
  ]),
  ...group('coding-agents', [
    'github.com/anthropics/claude-code',
    'github.com/openai/codex',
    'github.com/google-gemini/gemini-cli',
    'cursor.com',
    'github.com/cline/cline',
    'github.com/Aider-AI/aider',
    'github.com/sst/opencode',
  ]),
  ...group('frameworks', [
    'github.com/elizaOS/eliza',
    'github.com/coinbase/agentkit',
    'github.com/coinbase/x402',
    'github.com/langchain-ai/langgraph',
    'github.com/crewAIInc/crewAI',
    'github.com/vercel/ai',
  ]),
  ...group('intuition', [
    'github.com/intuition-box/ARP',
  ]),
]

/** A seed with the atom derived from its address (ARP's recipe, lib/item-address.ts). */
export interface SeedEntry extends SeedItem {
  item: ItemAddress
}

/**
 * Every seed with its derived atom. An address the parser would not read back as itself is a
 * mistake in the list, and throws when the module loads: a wrong spelling here would be a second
 * atom for one tool.
 */
export const SEED_ENTRIES: readonly SeedEntry[] = SEED_ITEMS.map((seed) => {
  const parsed = parseItemAddress(seed.address)
  if (parsed.status !== 'item' || parsed.item.address !== seed.address) {
    throw new Error(`seed-items: "${seed.address}" is not a canonical item address`)
  }
  return { ...seed, item: parsed.item }
})

/** Lowercased address → the listed spelling. An address on the list is known to exist: no host is asked. */
export const SEED_BY_LOWER: ReadonlyMap<string, string> = new Map(SEED_ITEMS.map((s) => [s.address.toLowerCase(), s.address]))

/** Atom id (lowercase) → the seed. */
export const SEED_BY_ATOM_ID: ReadonlyMap<string, SeedEntry> = new Map(SEED_ENTRIES.map((s) => [s.item.atomId.toLowerCase(), s]))

export function seedOfAddress(address: string): SeedEntry | null {
  const listed = SEED_BY_LOWER.get(address.toLowerCase())
  return listed ? SEED_ENTRIES.find((s) => s.address === listed) ?? null : null
}
