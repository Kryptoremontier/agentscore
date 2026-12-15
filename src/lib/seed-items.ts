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
import type { CategoryId } from './category-ids'

export type SeedGroup = 'mcp' | 'skills' | 'coding-agents' | 'frameworks' | 'intuition'

export const SEED_GROUPS: readonly SeedGroup[] = ['mcp', 'skills', 'coding-agents', 'frameworks', 'intuition']

export interface SeedItem {
  /** The address as listed: `host/path`, no scheme, canonical letter case. */
  address: string
  group: SeedGroup
  /**
   * Our own label for what it does (Etap 14d): one of the twelve, chosen from its own description
   * line (`described`). Shown only when the thing itself declares nothing that maps, and then as
   * "from AgentScore's list". A label, not a rating: nothing that counts reads it (a test).
   */
  ourCategory: CategoryId
  /**
   * The line the label was chosen from, as read on 2026-12-15: the repository's GitHub description
   * (a long one cut at 120 characters, marked …); for a repository with no description, its
   * README's first line, marked "README:"; for a website, its own page description.
   */
  described: string
}

type Seed = readonly [address: string, ourCategory: CategoryId, described: string]

const group = (g: SeedGroup, seeds: readonly Seed[]): SeedItem[] =>
  seeds.map(([address, ourCategory, described]) => ({ address, group: g, ourCategory, described }))

export const SEED_ITEMS: readonly SeedItem[] = [
  ...group('mcp', [
    ['github.com/makenotion/notion-mcp-server', 'productivity', 'Official Notion MCP Server'],
    ['github.com/stripe/agent-toolkit', 'payments', 'One-stop shop for building AI-powered products and businesses with Stripe.'],
    ['github.com/supabase/mcp', 'data', 'Connect Supabase to your AI assistants'],
    ['github.com/cloudflare/mcp-server-cloudflare', 'cloud', 'Product specific Cloudflare MCP servers'],
    ['github.com/atlassian/atlassian-mcp-server', 'productivity', 'Official remote MCP server for Atlassian. Securely connect Jira, Confluence, Jira Service Management, Bitbucket, and Com…'],
    ['github.com/neondatabase/mcp-server-neon', 'data', 'MCP server for interacting with Neon Management API and databases'],
    ['github.com/hashicorp/terraform-mcp-server', 'cloud', 'The Terraform MCP Server provides seamless integration with Terraform ecosystem, enabling advanced automation and intera…'],
    ['github.com/grafana/mcp-grafana', 'cloud', 'MCP server for Grafana'],
    ['github.com/browserbase/mcp-server-browserbase', 'web', 'Allow LLMs to control a browser with Browserbase and Stagehand'],
    ['github.com/apify/apify-mcp-server', 'web', 'The Apify MCP server enables your AI agents to extract data from social media, search engines, maps, e-commerce sites,…'],
    ['github.com/postmanlabs/postman-mcp-server', 'coding', 'Postman MCP Server — connect AI agents (Claude Code, Cursor, VS Code Copilot, Gemini CLI) to your Postman collections, O…'],
    ['github.com/SonarSource/sonarqube-mcp-server', 'coding', 'Official SonarQube MCP Server for code quality and security in AI agents'],
    ['github.com/alchemyplatform/alchemy-mcp-server', 'crypto', "Alchemy's official MCP Server. Allow AI agents to interact with Alchemy's blockchain APIs."],
    ['github.com/paypal/paypal-mcp-server', 'payments', 'README: The PayPal Model Context Protocol server allows you to integrate with PayPal APIs through function calling.'],
    ['github.com/zapier/zapier-mcp', 'productivity', 'Official plugin distribution for the hosted Zapier MCP server. Install it in your AI client and connect to thousands of apps.'],
    ['github.com/webflow/mcp-server', 'web', 'Model Context Protocol (MCP) server for the Webflow Data API.'],
    ['github.com/prisma/mcp', 'data', 'README: Prisma MCP server (archived). This repository is archived and no longer maintained.'],
    ['github.com/microsoft/mcp', 'data', 'Catalog of official Microsoft MCP (Model Context Protocol) server implementations for AI-powered data access and tool in…'],
    ['github.com/mondaycom/mcp', 'productivity', 'Enable AI agents to work reliably - giving them secure access to structured data, tools to take action, and the context…'],
    ['github.com/figma/mcp-server-guide', 'media', 'A guide on how to use the Figma MCP server'],
    ['github.com/modelcontextprotocol/servers', 'coding', 'Model Context Protocol Reference Servers'],
    ['github.com/github/github-mcp-server', 'coding', "GitHub's official MCP Server"],
    ['github.com/microsoft/playwright-mcp', 'web', 'Playwright MCP server'],
    ['github.com/upstash/context7', 'search', 'Context7 Platform -- Up-to-date docs for AI agents'],
    ['github.com/getsentry/sentry-mcp', 'cloud', 'Agentic tooling for Sentry'],
    ['github.com/0xIntuition/intuition-mcp-server', 'crypto', 'README: The Intuition MCP Server is an HTTP stream server designed to interact with the Intuition knowledge graph,…'],
  ]),
  ...group('skills', [
    ['github.com/anthropics/skills', 'files', 'Public repository for Agent Skills'],
    ['github.com/obra/superpowers', 'coding', 'An agentic skills framework & software development methodology that works.'],
    ['github.com/vercel-labs/agent-skills', 'coding', "Vercel's official collection of agent skills"],
    ['github.com/vercel-labs/agent-browser', 'web', 'Browser automation CLI for AI agents'],
    ['github.com/mattpocock/skills', 'coding', 'Skills for Real Engineers. Straight from my .agents directory.'],
  ]),
  ...group('coding-agents', [
    ['github.com/anthropics/claude-code', 'coding', 'Claude Code is an agentic coding tool that lives in your terminal, understands your codebase, and helps you code faster…'],
    ['github.com/openai/codex', 'coding', 'Lightweight coding agent that runs in your terminal'],
    ['github.com/google-gemini/gemini-cli', 'coding', 'An open-source AI agent that brings the power of Gemini directly into your terminal.'],
    ['cursor.com', 'coding', 'Built to make you extraordinarily productive, agents turn ideas into code. Accelerate development by handing off tasks to Cursor.'],
    ['github.com/cline/cline', 'coding', 'Autonomous coding agent as an SDK, IDE extension, or CLI assistant.'],
    ['github.com/Aider-AI/aider', 'coding', 'aider is AI pair programming in your terminal'],
    ['github.com/sst/opencode', 'coding', 'The open source coding agent.'],
  ]),
  ...group('frameworks', [
    ['github.com/elizaOS/eliza', 'coding', 'Open source agentic operating system'],
    ['github.com/coinbase/agentkit', 'crypto', 'Every AI Agent deserves a wallet.'],
    ['github.com/coinbase/x402', 'payments', 'A payments protocol for the internet. Built on HTTP.'],
    ['github.com/langchain-ai/langgraph', 'coding', 'Build resilient agents.'],
    ['github.com/crewAIInc/crewAI', 'coding', 'Framework for orchestrating role-playing, autonomous AI agents. By fostering collaborative intelligence, CrewAI empowers…'],
    ['github.com/vercel/ai', 'coding', 'The AI Toolkit for TypeScript. From the creators of Next.js, the AI SDK is a free open-source library for building AI-po…'],
  ]),
  ...group('intuition', [
    ['github.com/intuition-box/ARP', 'crypto', "ARP (Agent Reputation Protocol) — Monorepo bridging ERC-8004 agent identity with Intuition's semantic graph to deliver d…"],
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

/** Our label for an address: only a seed has one (Etap 14d); anything else, null. */
export const ourCategoryOf = (address: string): CategoryId | null => seedOfAddress(address)?.ourCategory ?? null
