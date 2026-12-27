/**
 * Which tools the picture draws first (Etap 16, run 1d). A repo can name a hundred packages and the
 * picture has sixteen places: an agent's own parts go before its log library. After the tools people
 * spoke about come, in this order:
 *
 *  1. `sdk`: a model's or an agent's SDK or framework;
 *  2. `mcp`: an MCP package. The MCP servers a config names and the ones on our list stand here too;
 *  3. `browser`: what drives a browser.
 *
 * ── A line is added only when its own source says so ─────────────────────────────────────────────
 * One line per name, in the order they are drawn, each with the words that say it, as its registry
 * entry has them (its description, or the repository it names), or for a tool on our list the line we
 * keep about it (`described`, lib/seed-items.ts). Every line was read on 2026-12-27;
 * `npm run check:map-first` reads them all again. A name alone says nothing: what is not here is "the rest".
 *
 * `@scope/*` is any package of that npm scope. The order is only an order: no count, tier, decision
 * or people order reads this file (map-never-counts.test.ts). Browser-safe: no I/O.
 */

export type FirstKind = 'sdk' | 'mcp' | 'browser'
export const FIRST_KINDS: readonly FirstKind[] = ['sdk', 'mcp', 'browser']

/** [where the name lives, the name, what it is, the words that say so]. `list`: an address on our list. */
export type FirstTool = readonly [host: 'npm' | 'pypi' | 'list', name: string, kind: FirstKind, said: string]

export const FIRST_TOOLS: readonly FirstTool[] = [
  // ── A model's SDK ──
  ['npm', 'openai', 'sdk', 'The official TypeScript library for the OpenAI API'],
  ['pypi', 'openai', 'sdk', 'The official Python library for the openai API'],
  ['npm', '@anthropic-ai/sdk', 'sdk', 'The official TypeScript library for the Anthropic API'],
  ['pypi', 'anthropic', 'sdk', 'The official Python library for the anthropic API'],
  ['npm', '@google/genai', 'sdk', 'googleapis/js-genai'],
  ['npm', '@google/generative-ai', 'sdk', 'Google AI JavaScript SDK'],
  ['pypi', 'google-genai', 'sdk', 'GenAI Python SDK'],
  ['pypi', 'google-generativeai', 'sdk', 'Google Generative AI High level API client library and tools.'],
  ['pypi', 'xai-sdk', 'sdk', 'The official Python SDK for the xAI API'],
  ['npm', '@mistralai/mistralai', 'sdk', 'TypeScript client library for the Mistral AI API'],
  ['pypi', 'mistralai', 'sdk', 'Python Client SDK for the Mistral AI API.'],
  ['npm', 'cohere-ai', 'sdk', 'cohere-ai/cohere-typescript'],
  ['pypi', 'cohere', 'sdk', 'cohere-ai/cohere-python'],
  ['npm', 'groq-sdk', 'sdk', 'The official TypeScript library for the Groq API'],
  ['pypi', 'groq', 'sdk', 'The official Python library for the groq API'],
  ['npm', 'ollama', 'sdk', 'Ollama Javascript library'],
  ['pypi', 'ollama', 'sdk', 'The official Python client for Ollama.'],
  ['npm', 'together-ai', 'sdk', 'The official TypeScript library for the Together API'],
  ['pypi', 'together', 'sdk', 'The official Python library for the together API'],
  ['npm', '@openrouter/sdk', 'sdk', 'The OpenRouter TypeScript SDK is a type-safe toolkit for building AI applications'],
  ['npm', '@openrouter/ai-sdk-provider', 'sdk', 'OpenRouterTeam/ai-sdk-provider'],
  ['npm', '@azure/openai', 'sdk', 'A companion library to openai for Azure OpenAI.'],
  ['npm', '@aws-sdk/client-bedrock-runtime', 'sdk', 'AWS SDK for JavaScript Bedrock Runtime Client'],
  ['npm', '@huggingface/inference', 'sdk', 'Typescript client for the Hugging Face Inference Providers'],
  ['pypi', 'transformers', 'sdk', 'the model-definition framework for state-of-the-art machine learning models'],
  ['pypi', 'litellm', 'sdk', 'Library to easily interface with LLM API providers'],
  // ── An agent's SDK or framework ──
  ['npm', '@anthropic-ai/claude-agent-sdk', 'sdk', "SDK for building AI agents with Claude Code's capabilities."],
  ['pypi', 'claude-agent-sdk', 'sdk', 'Python SDK for Claude Code'],
  ['npm', '@openai/agents', 'sdk', 'The OpenAI Agents SDK'],
  ['npm', '@openai/agents-core', 'sdk', 'The OpenAI Agents SDK'],
  ['pypi', 'openai-agents', 'sdk', 'OpenAI Agents SDK'],
  ['npm', '@google/adk', 'sdk', 'Google ADK JS'],
  ['pypi', 'google-adk', 'sdk', 'Agent Development Kit'],
  ['list', 'github.com/vercel/ai', 'sdk', 'The AI Toolkit for TypeScript.'],
  ['list', 'github.com/langchain-ai/langgraph', 'sdk', 'Build resilient agents.'],
  ['list', 'github.com/crewAIInc/crewAI', 'sdk', 'Framework for orchestrating role-playing, autonomous AI agents.'],
  ['list', 'github.com/elizaOS/eliza', 'sdk', 'Open source agentic operating system'],
  ['list', 'github.com/coinbase/agentkit', 'sdk', 'Every AI Agent deserves a wallet.'],
  ['npm', 'langchain', 'sdk', 'Typescript bindings for langchain'],
  ['npm', '@langchain/*', 'sdk', 'Core LangChain.js abstractions and schemas'],
  ['pypi', 'langchain', 'sdk', 'Building applications with LLMs through composability'],
  ['pypi', 'langchain-core', 'sdk', 'Building applications with LLMs through composability'],
  ['npm', 'llamaindex', 'sdk', 'run-llama/LlamaIndexTS'],
  ['pypi', 'llama-index', 'sdk', 'Interface between LLMs and your data'],
  ['pypi', 'llama-index-core', 'sdk', 'Interface between LLMs and your data'],
  ['pypi', 'pydantic-ai', 'sdk', 'AI Agent Framework, the Pydantic way'],
  ['pypi', 'pydantic-ai-slim', 'sdk', 'AI Agent Framework, the Pydantic way, slim package'],
  ['npm', '@mastra/core', 'sdk', 'mastra-ai/mastra'],
  ['npm', '@voltagent/core', 'sdk', 'AI agent framework for JavaScript'],
  ['npm', '@livekit/agents', 'sdk', 'LiveKit Agents - Node.js'],
  ['npm', '@strands-agents/sdk', 'sdk', 'TypeScript SDK for Strands Agents framework'],
  ['pypi', 'strands-agents', 'sdk', 'A model-driven approach to building AI agents'],
  ['npm', '@github/copilot-sdk', 'sdk', 'TypeScript SDK for programmatic control of GitHub Copilot CLI'],
  ['pypi', 'autogen-agentchat', 'sdk', 'AutoGen agents and teams library'],
  ['pypi', 'autogen-core', 'sdk', 'agent runtime implementation for AutoGen'],
  ['pypi', 'smolagents', 'sdk', 'a barebones library for agents'],
  ['pypi', 'semantic-kernel', 'sdk', 'Semantic Kernel Python SDK'],
  ['pypi', 'agno', 'sdk', 'agentic software'],
  ['pypi', 'haystack-ai', 'sdk', 'LLM framework'],
  ['pypi', 'dspy', 'sdk', 'The framework for programming'],
  ['npm', '@a2a-js/sdk', 'sdk', 'Server & Client SDK for Agent2Agent protocol'],
  ['pypi', 'a2a-sdk', 'sdk', 'A2A Python SDK'],
  ['npm', '@agentclientprotocol/sdk', 'sdk', 'The Agent Client Protocol (ACP)'],
  // ── MCP ──
  ['npm', '@modelcontextprotocol/sdk', 'mcp', 'Model Context Protocol implementation for TypeScript'],
  ['npm', '@modelcontextprotocol/*', 'mcp', 'Model Context Protocol implementation for TypeScript - Client package'],
  ['pypi', 'mcp', 'mcp', 'Model Context Protocol SDK'],
  ['npm', 'fastmcp', 'mcp', 'A TypeScript framework for building MCP servers.'],
  ['pypi', 'fastmcp', 'mcp', 'way to build MCP servers and clients.'],
  ['npm', 'chrome-devtools-mcp', 'mcp', 'MCP server for Chrome DevTools'],
  ['npm', 'mcp-remote', 'mcp', 'Remote proxy for Model Context Protocol'],
  ['npm', 'mcp-handler', 'mcp', 'HTTP adapter for Model Context Protocol servers'],
  ['npm', '@mcp-ui/server', 'mcp', 'mcp-ui Server SDK'],
  // ── A browser ──
  ['npm', 'playwright-core', 'browser', 'A high-level API to automate web browsers'],
  ['npm', 'playwright', 'browser', 'A high-level API to automate web browsers'],
  ['npm', '@playwright/test', 'browser', 'A high-level API to automate web browsers'],
  ['pypi', 'playwright', 'browser', 'A high-level API to automate web browsers'],
  ['npm', 'puppeteer', 'browser', 'A high-level API to control headless Chrome'],
  ['npm', 'puppeteer-core', 'browser', 'A high-level API to control headless Chrome'],
  ['pypi', 'browser-use', 'browser', 'Stealth browser infrastructure for AI agents'],
  ['pypi', 'browser-harness', 'browser', 'harness to control your real browser with your agent.'],
  ['npm', '@browserbasehq/stagehand', 'browser', "Browserbase's SDK for building browser agents"],
  ['pypi', 'stagehand', 'browser', "Browserbase's SDK for building browser agents"],
  ['npm', '@browserbasehq/sdk', 'browser', 'The official TypeScript library for the Browserbase API'],
  ['pypi', 'browserbase', 'browser', 'The official Python library for the Browserbase API'],
  ['list', 'github.com/vercel-labs/agent-browser', 'browser', 'Browser automation CLI for AI agents'],
  ['npm', 'selenium-webdriver', 'browser', 'The official WebDriver JavaScript bindings from the Selenium project'],
  ['pypi', 'selenium', 'browser', 'Official Python bindings for Selenium WebDriver'],
  ['npm', 'webdriverio', 'browser', 'Next-gen browser and mobile automation test framework'],
]

const PREFIX = { npm: 'npmjs.com/package/', pypi: 'pypi.org/project/', list: '' } as const
const EXACT = new Map<string, number>()
const SCOPES = new Map<string, number>()
FIRST_TOOLS.forEach(([host, name], i) => {
  const address = `${PREFIX[host]}${name}`.toLowerCase()
  if (address.endsWith('/*')) SCOPES.set(address.slice(0, -1), i)
  else EXACT.set(address, i)
})

/** The npm scope an address is in (`npmjs.com/package/@babel/`), or null: PyPI has none. One scope has one maker. */
export const scopeOf = (address: string): string | null => /^npmjs\.com\/package\/@[^/]+\//i.exec(address)?.[0].toLowerCase() ?? null

/** Its line in the table: what it is, and how early it stands. An exact name goes before its scope. null = the rest. */
export function firstOf(address: string): { kind: FirstKind; line: number } | null {
  const scope = scopeOf(address)
  const line = EXACT.get(address.toLowerCase()) ?? (scope ? SCOPES.get(scope) : undefined)
  return line === undefined ? null : { kind: FIRST_TOOLS[line][2], line }
}
