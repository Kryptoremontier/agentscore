/**
 * Etap 14f — the inputs of `should_i_trust` (nine then; eleven since Etap 17: `addresses` and `denyOn`; twelve since Etap 19 A: `policy`), on both MCP servers (lib/mcp-gate-tool.ts), and as the
 * `$defs.request` of the published schema (/api/mcp-gate/schema). Names and types are the ones the tool has
 * had since Etap 13 and 14e: additions only.
 */
import { z } from 'zod'

import { GATE_AREAS_WORDS } from './trust-gate'

/** The inputs, each with what it means: the twelve-tool server's list. */
export const INPUTS_FULL = {
  agentId: z.string().optional().describe(
    'What is asked about: github.com/owner/repo, npmjs.com/package/name, pypi.org/project/name, an MCP server URL, a website, ' +
    'or the command that runs it (npx -y @scope/name). ' +
    "Or an agent: its term id, an ERC-8004 id ('8453:1380' or the CAIP form), the wallet that registered it, or its exact name. " +
    'An id that fits more than one agent gets "unknown" with `candidates`.'),
  address: z.string().optional().describe('The same as agentId, under the name that fits a tool. One of the two is given.'),
  minTier: z.enum(['trusted', 'verified']).optional()
    .describe('Minimum tier. The default policy is "trusted" (Established on screen). One of minTier, minPeople and minPeopleITrust is the policy.'),
  minPeople: z.number().int().min(1).optional()
    .describe('Minimum distinct people who trust it (for `area` when given).'),
  minPeopleITrust: z.number().int().min(1).optional()
    .describe('Minimum distinct people among `trustedWallets` who trust it (for `area` when given). It needs trustedWallets.'),
  trustedWallets: z.array(z.string()).optional()
    .describe('The wallet addresses of the people the caller trusts (at most 200). An entry that is not a wallet address is refused, never ignored.'),
  area: z.string().optional()
    .describe('The trust context: only people who trust it for this are counted (with minPeople or minPeopleITrust). ' +
      `One of: ${GATE_AREAS_WORDS}. In any letter case; any other name is refused.`),
  minAgeDays: z.number().int().min(0).optional()
    .describe('The days a person has trusted it before they count (default 7; 0 = from their first minute). With minPeople or minPeopleITrust only.'),
  maxPeopleAgainst: z.number().int().min(0).optional()
    .describe('The most people against it (who count) the policy accepts; 0 = nobody. Left out, only a Disputed item is denied. Not with minTier.'),
  addresses: z.array(z.string()).optional()
    .describe('Several addresses, 20 at most, in place of address: the answer is then `results`, one per address in the order given.'),
  denyOn: z.array(z.string()).optional()
    .describe('A rule on registry facts: any of "deprecated", "archived", "advisory". A fact it names denies; one that could not be read gives "unknown".'),
  policy: z.enum(['warnings']).optional()
    .describe('"warnings": registry facts decide, no people are asked for: deny on a placeholder, deprecated, archived or a known advisory; "unknown" when one was not read; else allow. Not with minTier, minPeople or minPeopleITrust.'),
}

/**
 * The same inputs with the same types, for the one-tool server: only the two that say what is asked
 * about carry words, and the rest are explained on /docs (the description links there). A test holds the
 * two shapes to each other.
 */
export const INPUTS_SHORT: { [K in keyof typeof INPUTS_FULL]: (typeof INPUTS_FULL)[K] } = {
  agentId: z.string().optional().describe('Same as address.'),
  address: z.string().optional().describe('github.com/owner/repo, an npm or PyPI page, an MCP server URL, a command, an agent id'),
  minTier: z.enum(['trusted', 'verified']).optional(),
  minPeople: z.number().int().min(1).optional(),
  minPeopleITrust: z.number().int().min(1).optional(),
  trustedWallets: z.array(z.string()).optional(),
  area: z.string().optional(),
  minAgeDays: z.number().int().min(0).optional(),
  maxPeopleAgainst: z.number().int().min(0).optional(),
  addresses: z.array(z.string()).optional(),
  denyOn: z.array(z.string()).optional(),
  policy: z.enum(['warnings']).optional(),
}

/** The inputs with every meaning, as a JSON Schema: what the one-tool server's list leaves to the documents. */
export function gateRequestSchema(): Record<string, unknown> {
  const { $schema: _draft, ...schema } = z.toJSONSchema(z.object(INPUTS_FULL)) as Record<string, unknown>
  return schema
}
