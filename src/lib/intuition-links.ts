/**
 * Intuition's own pages this app sends people to — one copy of each URL in src (a test holds it
 * so). The chain itself (id, RPC, explorer) comes from `@0xintuition/protocol` (REPO_MAP §7 rule 2);
 * the SDK has no Hub URL, so it lives here.
 */

/** Intuition Hub (testnet): where anyone gets free testnet tTRUST — the landing's "Free tTRUST from Intuition Hub". */
export const INTUITION_HUB_URL = 'https://testnet.hub.intuition.systems/'

/**
 * The official Intuition testnet faucet (Etap 14j): one constant. Intuition's own docs send people
 * to the testnet hub for tTRUST ("Testnet faucet", www.docs.intuition.systems/docs/reference/networks/faucet,
 * read 2026-12-17 in the docs' source, github.com/0xIntuition/intuition-docs). Never a third-party faucet.
 */
export const TESTNET_FAUCET_URL = INTUITION_HUB_URL

/** Intuition's testnet (the same id as `intuitionTestnet.id`; a test holds the two equal). */
export const FAUCET_CHAIN_ID = 13579

/** The faucet for a chain: the testnet's, and none anywhere else (on mainnet no faucet button is drawn). */
export const faucetFor = (chainId: number | undefined): string | null => (chainId === FAUCET_CHAIN_ID ? TESTNET_FAUCET_URL : null)
