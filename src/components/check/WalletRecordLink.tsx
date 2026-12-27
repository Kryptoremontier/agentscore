import Link from 'next/link'
import { truncateWallet } from '@/lib/attestation-reader'
import { checkByWallet, CHECK_WALLET_RECORD } from '@/lib/people-copy'

/** Beside what a wallet registered (Etap 16): the wallet is a person, and has a public record of their own. */
export function WalletRecordLink({ wallet, className = '' }: { wallet: string; className?: string }) {
  return (
    <p className={`text-sm text-[#B5BDC6] ${className}`} data-testid="check-wallet-record">
      {checkByWallet(truncateWallet(wallet))}{' '}
      <Link href={`/profile/${wallet}`} className="text-[#C8963C] hover:underline">{CHECK_WALLET_RECORD}</Link>
    </p>
  )
}
