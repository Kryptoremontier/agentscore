/**
 * A wallet's balance as a screen prints it (Etap 14j, the owner's rule): 4 decimals, "0.0797 tTRUST".
 * Rounded down: a screen never says a wallet holds more than it does. The full value stays where it
 * is compared and where it is answered (the checks, the API, a line's `title`).
 */
import { formatEther } from 'viem'

export const BALANCE_DECIMALS = 4

export function shownBalance(wei: bigint): string {
  const unit = 10n ** BigInt(18 - BALANCE_DECIMALS)
  const [whole, frac = ''] = formatEther((wei / unit) * unit).split('.')
  return `${whole}.${frac.padEnd(BALANCE_DECIMALS, '0')}`
}
