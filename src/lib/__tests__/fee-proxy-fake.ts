/**
 * Etap 14i — what the FeeProxy answers, for a test's fake client. The rule is the contract's own
 * (read on testnet 13579 with eth_call): its fee is `fixedFee × deposits that are not zero +
 * total deposited × bps / 10000`, on what is deposited only, never on a creation cost.
 *
 * A fake `readContract` calls this first and falls through when it answers `undefined`.
 */
export interface FakeFees { fixedFee: bigint; bps: bigint }

export const TESTNET_FEES: FakeFees = { fixedFee: 0n, bps: 250n }

export function fakeFeeProxyFee(depositCount: bigint, totalDeposit: bigint, fees: FakeFees = TESTNET_FEES): bigint {
  return fees.fixedFee * depositCount + (totalDeposit * fees.bps) / 10_000n
}

export function feeProxyAnswer(functionName: string, args: readonly unknown[] | undefined, fees: FakeFees = TESTNET_FEES): bigint | undefined {
  if (functionName === 'getTotalDepositCost') {
    const amount = args![0] as bigint
    return amount + fakeFeeProxyFee(1n, amount, fees)
  }
  if (functionName === 'getTotalCreationCost') {
    const [depositCount, totalDeposit, multiVaultCost] = args as readonly [bigint, bigint, bigint]
    return multiVaultCost + fakeFeeProxyFee(depositCount, totalDeposit, fees)
  }
  return undefined
}
