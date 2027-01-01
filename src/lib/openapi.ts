/**
 * /openapi.json (Etap 19 A): the public REST API as OpenAPI 3.1, so a client or an agent framework can be pointed at it.
 *
 * Nothing is described twice: the paths are lib/api-endpoints.ts, the gate's parameters are the MCP tool's inputs
 * (lib/mcp-gate-inputs.ts), the answer is lib/gate-docs.ts `gateAnswerSchema()`. Pure; no read.
 */

import { API_V1_ENDPOINTS } from './api-endpoints'
import { GATE_BATCH_MAX, GATE_NO_WARNING_LINE, GATE_SCOPE, gateAnswerSchema } from './gate-docs'
import { gateRequestSchema } from './mcp-gate-inputs'
import { SITE_URL } from './site'

/** What an address under /api that is no route answers. */
export const API_NOT_FOUND = {
  success: false,
  error: 'No such route. Every route: GET /api/v1, or /openapi.json.',
  documentation: `${SITE_URL}/docs`,
} as const

type Json = Record<string, unknown>

const ABOUT: Record<keyof typeof API_V1_ENDPOINTS, { summary: string; query?: string[]; deprecated?: true }> = {
  api_index: { summary: 'Every route of the API' },
  agents: { summary: 'The agents, most people first', query: ['sort', 'limit', 'offset', 'minTrust', 'includeJunk'] },
  agent_detail: { summary: 'One agent' },
  agent_trust: { summary: 'One agent in detail: who trusts it, for what, and since when', query: ['format'] },
  agent_card: { summary: 'One agent as an A2A agent card' },
  agent_timeline: { summary: 'The dated events of one agent' },
  agent_gate: { summary: 'The trust gate for an agent id (the older form of /api/v1/gate)' },
  gate: { summary: 'The trust gate: allow, deny or unknown for an address, a command or an agent id, under the policy given' },
  skills: { summary: 'The older skills', deprecated: true },
  skill_detail: { summary: 'One older skill', deprecated: true },
  domains: { summary: 'The topics agents declare about themselves' },
  domain_agents: { summary: 'The agents of one topic', query: ['minTrust', 'limit'] },
  evaluators: { summary: 'The evaluators', query: ['minAccuracy', 'tier', 'limit'], deprecated: true },
  evaluator_profile: { summary: 'One evaluator' },
  trust_query: { summary: 'Agents by a filter', query: ['skill', 'minTrust', 'minStakers', 'sort', 'limit'] },
  leaderboard: { summary: 'Agents by the backing score', query: ['domain'], deprecated: true },
  stats: { summary: 'The counts of AgentScore' },
  gate_batch: { summary: `The trust gate for up to ${GATE_BATCH_MAX} addresses under one policy` },
}

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` })
const json = (schema: Json) => ({ 'application/json': { schema } })
/** Every answer's envelope. */
const answer = (data: Json): Json => ({
  type: 'object', required: ['success', 'data', 'meta'],
  properties: { success: { const: true }, data, meta: { type: 'object', description: 'When the data behind the answer was read.' } },
})
const ERROR = { description: 'The request was refused, nothing was found or the read failed; `error` says which.', content: json(ref('Error')) }

function gateParameters(): { query: Json[]; body: Json } {
  const inputs = gateRequestSchema().properties as Record<string, Json>
  const asked = ['agentId', 'address', 'addresses']
  const policy = Object.entries(inputs).filter(([name]) => !asked.includes(name))
  return {
    query: policy.map(([name, { description, ...schema }]) => ({
      name, in: 'query', required: false, description, schema,
      // `trustedWallets` and `denyOn`: comma-separated, or the parameter repeated.
      ...(schema.type === 'array' ? { style: 'form', explode: false } : {}),
    })),
    body: {
      type: 'object', required: ['addresses'],
      properties: { addresses: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: GATE_BATCH_MAX, description: 'What is asked about, one entry per tool.' }, ...Object.fromEntries(policy) },
    },
  }
}

export function openApiDocument(): Json {
  const gate = gateParameters()
  const { $schema: _draft, $id: _id, ...gateAnswer } = gateAnswerSchema() as Json
  const paths: Record<string, Json> = {}
  for (const [name, route] of Object.entries(API_V1_ENDPOINTS) as Array<[keyof typeof API_V1_ENDPOINTS, string]>) {
    const about = ABOUT[name]
    const inPath = [...route.matchAll(/:(\w+)/g)].map((m) => ({
      name: m[1], in: 'path', required: true, schema: { type: 'string' },
      ...(name === 'agent_gate' ? { description: 'A term id, an ERC-8004 id, the wallet that registered it, or an exact name.' } : {}),
    }))
    const isGate = name === 'gate' || name === 'agent_gate'
    const parameters = [
      ...inPath,
      ...(name === 'gate' ? [{ name: 'q', in: 'query', required: true, schema: { type: 'string', maxLength: 2048 }, description: (gateRequestSchema().properties as Record<string, Json>).agentId.description }] : []),
      ...(isGate ? gate.query : []),
      ...(about.query ?? []).map((q) => ({ name: q, in: 'query', required: false, schema: { type: 'string' } })),
    ]
    const data: Json = isGate ? ref('GateAnswer')
      : name === 'gate_batch' ? { type: 'object', required: ['results'], properties: { results: { type: 'array', items: { type: 'object', required: ['address', 'answer'], properties: { address: { type: 'string' }, answer: ref('GateAnswer') } } } } }
      // The A2A card has its own shape; the other answers are described by what they return.
      : {}
    paths[route.replace(/:(\w+)/g, '{$1}')] = {
      [name === 'gate_batch' ? 'post' : 'get']: {
        operationId: name, summary: about.summary,
        ...(about.deprecated ? { deprecated: true } : {}),
        ...(parameters.length ? { parameters } : {}),
        ...(name === 'gate_batch' ? { requestBody: { required: true, content: json(gate.body) } } : {}),
        responses: { 200: { description: 'The answer.', content: json(name === 'agent_card' ? { type: 'object' } : answer(data)) }, default: ERROR },
      },
    }
  }
  return {
    openapi: '3.1.0',
    info: { title: 'AgentScore', version: 'v1', description: `${GATE_SCOPE} Public and read-only: no key and no account. ${GATE_NO_WARNING_LINE}` },
    servers: [{ url: SITE_URL }],
    externalDocs: { url: `${SITE_URL}/docs`, description: 'For developers' },
    paths,
    components: { schemas: {
      GateAnswer: gateAnswer,
      Error: { type: 'object', required: ['success', 'error'], properties: { success: { const: false }, error: { type: 'string' } } },
    } },
  }
}
