/**
 * Who is speaking (Etap 17). The wallet that owns AgentScore is a person like any other: it counts
 * once, by the same rules. Wherever a person is listed it carries a small neutral label, so that a
 * reader can tell the builder's own statements from everybody else's.
 *
 * A label, never a weight: the tier, the gate's decision, the people order, the readers and the
 * stats never import this module (`builder-wallet-never-counts.test.ts` walks their imports).
 * The wallet is the admin wallet the app already knows (lib/constants.ts). Pure.
 */

import { ADMIN_WALLET } from './constants'

/** What the label says, on a screen and in the gate's documents. */
export const BUILDS_AGENTSCORE = 'builds AgentScore'
/** What it means, for the label's `title` and for the documents. */
export const BUILDS_AGENTSCORE_MEANS = 'This wallet belongs to the person who builds AgentScore. It counts as one person, like any other.'

/** Whether this wallet is the one that owns AgentScore. Letter case is folded. */
export const buildsAgentScore = (wallet: string | null | undefined): boolean => typeof wallet === 'string' && wallet.toLowerCase() === ADMIN_WALLET.toLowerCase()
