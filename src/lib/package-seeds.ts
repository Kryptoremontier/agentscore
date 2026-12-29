/**
 * A package, a hosted server or an image that belongs to a tool on our list (Etap 16).
 *
 * A repo names `@playwright/mcp`; people speak about `github.com/microsoft/playwright-mcp`. They are
 * one tool, so the map reads the package as the listed address. This file is that table, as data:
 * one line per name, with where the link between the two was read. Nothing is guessed from a name.
 *
 * ── A line is added only when one of these says so ───────────────────────────────────────────────
 *  - `repository`: the package's own registry entry names the listed repository as its source
 *    (npm `repository`, PyPI `project_urls`);
 *  - `homepage`: the registry entry has no source field and its homepage or issue tracker is that repository;
 *  - `description`: PyPI only, the project's own description links that repository;
 *  - `readme`: the listed repository's README names the package, the server's host or the image.
 * Every line was read on 2026-12-26. `npm run check:package-seeds` reads them all again.
 *
 * Left out on purpose, because the source says otherwise:
 *  - `x402`, `x402-fetch`, `@x402/*`: their repository is x402-foundation/x402, not the listed coinbase/x402;
 *  - `@langchain/langgraph`: its repository is langgraphjs, another project than the listed langgraph;
 *  - `opencode-ai`: the registry names no repository, and the listed README does not name the package;
 *  - `mcp.notion.com`, `mcp.paypal.com`: not named in the listed repositories' READMEs.
 *
 * Browser-safe: no I/O.
 */

import { itemOfAddress } from './item-address'
import { SEED_BY_LOWER } from './seed-items'

export type PackageHost = 'npm' | 'pypi' | 'server' | 'image'
export type PackageSource = 'repository' | 'homepage' | 'description' | 'readme'

/** [where the name lives, the name, the listed address it belongs to, what says so]. A `server` name may start with `*.` (any host under it). */
export type PackageSeed = readonly [host: PackageHost, name: string, seed: string, source: PackageSource]

const AI = 'github.com/vercel/ai'
const SERVERS = 'github.com/modelcontextprotocol/servers'
const STRIPE = 'github.com/stripe/agent-toolkit' // GitHub's stripe/ai is this repository renamed: one HEAD commit, read 2026-12-26.
const AGENTKIT = 'github.com/coinbase/agentkit'
const LANGGRAPH = 'github.com/langchain-ai/langgraph'
const CONTEXT7 = 'github.com/upstash/context7'

export const PACKAGE_SEEDS: readonly PackageSeed[] = [
  // npm
  ['npm', '@modelcontextprotocol/server-everything', SERVERS, 'repository'],
  ['npm', '@modelcontextprotocol/server-filesystem', SERVERS, 'repository'],
  ['npm', '@modelcontextprotocol/server-memory', SERVERS, 'repository'],
  ['npm', '@modelcontextprotocol/server-sequential-thinking', SERVERS, 'repository'],
  ['npm', '@notionhq/notion-mcp-server', 'github.com/makenotion/notion-mcp-server', 'repository'],
  ['npm', '@stripe/agent-toolkit', STRIPE, 'repository'],
  ['npm', '@stripe/ai-sdk', STRIPE, 'repository'],
  ['npm', '@stripe/mcp', STRIPE, 'repository'],
  ['npm', '@supabase/mcp-server-postgrest', 'github.com/supabase/mcp', 'repository'],
  ['npm', '@supabase/mcp-server-supabase', 'github.com/supabase/mcp', 'repository'],
  ['npm', '@supabase/mcp-utils', 'github.com/supabase/mcp', 'repository'],
  ['npm', '@cloudflare/mcp-server-cloudflare', 'github.com/cloudflare/mcp-server-cloudflare', 'homepage'],
  ['npm', '@neondatabase/mcp-server-neon', 'github.com/neondatabase/mcp-server-neon', 'homepage'],
  ['npm', '@browserbasehq/mcp', 'github.com/browserbase/mcp-server-browserbase', 'repository'],
  ['npm', '@apify/actors-mcp-server', 'github.com/apify/apify-mcp-server', 'repository'],
  ['npm', '@postman/postman-mcp-server', 'github.com/postmanlabs/postman-mcp-server', 'repository'],
  ['npm', '@alchemy/mcp-server', 'github.com/alchemyplatform/alchemy-mcp-server', 'repository'],
  ['npm', '@paypal/mcp', 'github.com/paypal/paypal-mcp-server', 'readme'],
  ['npm', 'webflow-mcp-server', 'github.com/webflow/mcp-server', 'readme'],
  ['npm', '@azure/mcp', 'github.com/microsoft/mcp', 'repository'],
  ['npm', '@playwright/mcp', 'github.com/microsoft/playwright-mcp', 'repository'],
  ['npm', '@mondaydotcomorg/agent-toolkit', 'github.com/mondaycom/mcp', 'repository'],
  ['npm', '@mondaydotcomorg/monday-api-mcp', 'github.com/mondaycom/mcp', 'repository'],
  ['npm', '@upstash/context7-mcp', CONTEXT7, 'repository'],
  ['npm', '@upstash/context7-sdk', CONTEXT7, 'repository'],
  ['npm', '@upstash/context7-tools-ai-sdk', CONTEXT7, 'repository'],
  ['npm', 'ctx7', CONTEXT7, 'repository'],
  ['npm', '@sentry/mcp-server', 'github.com/getsentry/sentry-mcp', 'readme'],
  ['npm', 'agent-browser', 'github.com/vercel-labs/agent-browser', 'repository'],
  ['npm', '@anthropic-ai/claude-code', 'github.com/anthropics/claude-code', 'homepage'],
  ['npm', '@openai/codex', 'github.com/openai/codex', 'repository'],
  ['npm', '@openai/codex-sdk', 'github.com/openai/codex', 'repository'],
  ['npm', '@google/gemini-cli', 'github.com/google-gemini/gemini-cli', 'repository'],
  ['npm', '@google/gemini-cli-core', 'github.com/google-gemini/gemini-cli', 'repository'],
  ['npm', '@cline/core', 'github.com/cline/cline', 'repository'],
  ['npm', 'cline', 'github.com/cline/cline', 'repository'],
  ['npm', '@elizaos/cli', 'github.com/elizaOS/eliza', 'repository'],
  ['npm', '@elizaos/core', 'github.com/elizaOS/eliza', 'repository'],
  ['npm', 'elizaos', 'github.com/elizaOS/eliza', 'repository'],
  ['npm', '@coinbase/agentkit', AGENTKIT, 'repository'],
  ['npm', '@coinbase/agentkit-langchain', AGENTKIT, 'repository'],
  ['npm', '@coinbase/agentkit-model-context-protocol', AGENTKIT, 'repository'],
  ['npm', '@coinbase/agentkit-vercel-ai-sdk', AGENTKIT, 'repository'],
  ['npm', 'create-onchain-agent', AGENTKIT, 'repository'],
  ['npm', '@coinbase/x402', 'github.com/coinbase/x402', 'repository'],
  ['npm', 'ai', AI, 'repository'],
  ['npm', '@ai-sdk/amazon-bedrock', AI, 'repository'],
  ['npm', '@ai-sdk/anthropic', AI, 'repository'],
  ['npm', '@ai-sdk/azure', AI, 'repository'],
  ['npm', '@ai-sdk/cohere', AI, 'repository'],
  ['npm', '@ai-sdk/deepseek', AI, 'repository'],
  ['npm', '@ai-sdk/fireworks', AI, 'repository'],
  ['npm', '@ai-sdk/gateway', AI, 'repository'],
  ['npm', '@ai-sdk/google', AI, 'repository'],
  ['npm', '@ai-sdk/google-vertex', AI, 'repository'],
  ['npm', '@ai-sdk/groq', AI, 'repository'],
  ['npm', '@ai-sdk/langchain', AI, 'repository'],
  ['npm', '@ai-sdk/mcp', AI, 'repository'],
  ['npm', '@ai-sdk/mistral', AI, 'repository'],
  ['npm', '@ai-sdk/openai', AI, 'repository'],
  ['npm', '@ai-sdk/openai-compatible', AI, 'repository'],
  ['npm', '@ai-sdk/perplexity', AI, 'repository'],
  ['npm', '@ai-sdk/provider', AI, 'repository'],
  ['npm', '@ai-sdk/provider-utils', AI, 'repository'],
  ['npm', '@ai-sdk/react', AI, 'repository'],
  ['npm', '@ai-sdk/rsc', AI, 'repository'],
  ['npm', '@ai-sdk/svelte', AI, 'repository'],
  ['npm', '@ai-sdk/togetherai', AI, 'repository'],
  ['npm', '@ai-sdk/vue', AI, 'repository'],
  ['npm', '@ai-sdk/xai', AI, 'repository'],
  // PyPI
  ['pypi', 'mcp-server-fetch', SERVERS, 'repository'],
  ['pypi', 'mcp-server-git', SERVERS, 'repository'],
  ['pypi', 'mcp-server-time', SERVERS, 'repository'],
  ['pypi', 'stripe-agent-toolkit', STRIPE, 'repository'],
  ['pypi', 'mcp-grafana', 'github.com/grafana/mcp-grafana', 'repository'],
  ['pypi', 'msmcp-azure', 'github.com/microsoft/mcp', 'repository'],
  ['pypi', 'langgraph', LANGGRAPH, 'repository'],
  ['pypi', 'langgraph-checkpoint', LANGGRAPH, 'repository'],
  ['pypi', 'langgraph-checkpoint-postgres', LANGGRAPH, 'repository'],
  ['pypi', 'langgraph-checkpoint-sqlite', LANGGRAPH, 'repository'],
  ['pypi', 'langgraph-cli', LANGGRAPH, 'repository'],
  ['pypi', 'langgraph-prebuilt', LANGGRAPH, 'repository'],
  ['pypi', 'langgraph-sdk', LANGGRAPH, 'repository'],
  ['pypi', 'crewai', 'github.com/crewAIInc/crewAI', 'repository'],
  ['pypi', 'crewai-cli', 'github.com/crewAIInc/crewAI', 'repository'],
  ['pypi', 'crewai-tools', 'github.com/crewAIInc/crewAI', 'repository'],
  ['pypi', 'aider-chat', 'github.com/Aider-AI/aider', 'repository'],
  ['pypi', 'openai-codex', 'github.com/openai/codex', 'repository'],
  ['pypi', 'coinbase-agentkit', AGENTKIT, 'description'],
  ['pypi', 'coinbase-agentkit-langchain', AGENTKIT, 'description'],
  // Hosted MCP servers, by host
  ['server', 'mcp.stripe.com', STRIPE, 'readme'],
  ['server', 'mcp.supabase.com', 'github.com/supabase/mcp', 'readme'],
  ['server', 'mcp.cloudflare.com', 'github.com/cloudflare/mcp-server-cloudflare', 'readme'],
  ['server', '*.mcp.cloudflare.com', 'github.com/cloudflare/mcp-server-cloudflare', 'readme'],
  ['server', 'mcp.atlassian.com', 'github.com/atlassian/atlassian-mcp-server', 'readme'],
  ['server', 'mcp.neon.tech', 'github.com/neondatabase/mcp-server-neon', 'readme'],
  ['server', 'mcp.terraform.io', 'github.com/hashicorp/terraform-mcp-server', 'readme'],
  ['server', 'mcp.browserbase.com', 'github.com/browserbase/mcp-server-browserbase', 'readme'],
  ['server', 'mcp.apify.com', 'github.com/apify/apify-mcp-server', 'readme'],
  ['server', 'mcp.postman.com', 'github.com/postmanlabs/postman-mcp-server', 'readme'],
  ['server', 'mcp.eu.postman.com', 'github.com/postmanlabs/postman-mcp-server', 'readme'],
  ['server', 'mcp.alchemy.com', 'github.com/alchemyplatform/alchemy-mcp-server', 'readme'],
  ['server', 'mcp.zapier.com', 'github.com/zapier/zapier-mcp', 'readme'],
  ['server', 'mcp.webflow.com', 'github.com/webflow/mcp-server', 'readme'],
  ['server', 'mcp.monday.com', 'github.com/mondaycom/mcp', 'readme'],
  ['server', 'mcp.figma.com', 'github.com/figma/mcp-server-guide', 'readme'],
  ['server', 'api.githubcopilot.com', 'github.com/github/github-mcp-server', 'readme'],
  ['server', 'mcp.context7.com', CONTEXT7, 'readme'],
  ['server', 'mcp.sentry.dev', 'github.com/getsentry/sentry-mcp', 'readme'],
  ['server', 'mcp.arp.intuition.box', 'github.com/intuition-box/ARP', 'readme'],
  // Container images
  ['image', 'ghcr.io/github/github-mcp-server', 'github.com/github/github-mcp-server', 'readme'],
  ['image', 'mcp/notion', 'github.com/makenotion/notion-mcp-server', 'readme'],
  ['image', 'hashicorp/terraform-mcp-server', 'github.com/hashicorp/terraform-mcp-server', 'readme'],
  ['image', 'grafana/mcp-grafana', 'github.com/grafana/mcp-grafana', 'readme'],
  ['image', 'sonarsource/sonarqube-mcp', 'github.com/SonarSource/sonarqube-mcp-server', 'readme'],
  ['image', 'mcr.microsoft.com/playwright/mcp', 'github.com/microsoft/playwright-mcp', 'readme'],
]

const TABLE: ReadonlyMap<string, string> = new Map(PACKAGE_SEEDS.map(([host, name, seed]) => {
  if (SEED_BY_LOWER.get(seed.toLowerCase()) !== seed) throw new Error(`package-seeds: "${seed}" is not on the list`)
  return [`${host}:${name}`, seed]
}))

/** The listed address a name belongs to; null = it belongs to none, so it stands for itself. */
export function seedOfPackage(host: PackageHost, name: string): string | null {
  const key = name.toLowerCase()
  const exact = TABLE.get(`${host}:${key}`)
  if (exact || host !== 'server') return exact ?? null
  // `docs.mcp.cloudflare.com` → `*.mcp.cloudflare.com`, one label at a time.
  for (let rest = key; rest.includes('.');) {
    rest = rest.slice(rest.indexOf('.') + 1)
    const under = TABLE.get(`server:*.${rest}`)
    if (under) return under
  }
  return null
}

/** The package's own page on its registry, whatever tool it belongs to; null = not a name one can have. */
export function pageOfPackage(host: 'npm' | 'pypi', name: string): string | null {
  const spelled = host === 'pypi' ? name.toLowerCase().replace(/[-_.]+/g, '-') : name
  try {
    const item = itemOfAddress(host === 'npm' ? `npmjs.com/package/${spelled}` : `pypi.org/project/${spelled}`)
    return item.kind === host ? item.address : null
  } catch {
    return null
  }
}

/** The address of an npm package or a PyPI project: the listed tool it belongs to, or its own page. null = not a name one can have. */
export function addressOfPackage(host: 'npm' | 'pypi', name: string): string | null {
  // PyPI folds `-`, `_`, `.` and letter case (PEP 503); npm names are as written.
  const spelled = host === 'pypi' ? name.toLowerCase().replace(/[-_.]+/g, '-') : name
  const listed = seedOfPackage(host, spelled)
  if (listed) return listed
  try {
    const item = itemOfAddress(host === 'npm' ? `npmjs.com/package/${spelled}` : `pypi.org/project/${spelled}`)
    return item.kind === host ? item.address : null
  } catch {
    return null
  }
}
