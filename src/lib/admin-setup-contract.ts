/**
 * /admin/setup's one read of the chain (Etap 14g), server only: the MultiVault's minimum deposit and
 * what creating an atom and a triple cost, through the app's own read (`getContractMinimums`,
 * lib/intuition.ts: kept a minute, as every screen's is). Reads only: this file holds no wallet,
 * signs nothing and sends nothing (a test reads it).
 */

import { createPublicClient, http, type PublicClient } from 'viem'
import { intuitionTestnet } from '@0xintuition/protocol'
import { getContractMinimums, type ContractMinimums } from './intuition'

export type ContractMinimumsRead = ContractMinimums

/** How long the page waits for the chain before the line says "couldn't check". */
export const SETUP_CONTRACT_TIMEOUT_MS = 8_000

export function contractMinimumsNow(): Promise<ContractMinimumsRead> {
  const pub = createPublicClient({
    chain: intuitionTestnet,
    transport: http(process.env.NEXT_PUBLIC_INTUITION_RPC_URL || 'https://testnet.rpc.intuition.systems/http'),
  }) as PublicClient
  return getContractMinimums(pub)
}
