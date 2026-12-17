import { describe, it, expect, vi, beforeEach } from 'vitest'
import { parseEther, type PublicClient, type WalletClient } from 'viem'

// Mock ONLY the write rails — pure helpers (getFeeBreakdown, constants) stay real,
// so fee-math tests exercise the same formulas the write path uses.
vi.mock('../intuition', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../intuition')>()
  return {
    ...actual,
    createSimpleAtom: vi.fn(),
    createTriple: vi.fn(),
    depositToVault: vi.fn(),
    getFeeConfig: vi.fn(async () => ({ fixedFee: parseEther('0.02'), bps: 250n })),
  }
})

import {
  attestAgentSkill,
  resolveAttestPlan,
  previewAttestCost,
  assertTestnet,
  mapWriteError,
  AttestError,
  ATTEST_CHAIN_ID,
} from '../attest-service'
import {
  createSimpleAtom,
  createTriple,
  depositToVault,
  getFeeBreakdown,
  resetContractMinimumsCacheForTests,
  type WriteConfig,
} from '../intuition'
import { CANONICAL_DOMAINS_REGISTRY, IS_SKILLED_IN } from '../canonical-domains'
import { TRUST_CURVE_ID } from '../curves'
import { feeProxyAnswer } from './fee-proxy-fake'

const DOMAIN = CANONICAL_DOMAINS_REGISTRY[0] // Crypto / Onchain
const AGENT_ID = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' as const
const TRIPLE_ID = '0x1111111111111111111111111111111111111111111111111111111111111111' as const
const ATOM_COST = parseEther('0.1')
const TRIPLE_COST = parseEther('0.2')
const STAKE = parseEther('1')
/** generalConfig().minDeposit as this test's contract answers it: read, never a constant of the app. */
const MIN_DEPOSIT = parseEther('0.01')

/** publicClient stub: chain 13579 + readContract driven by an existence map. */
function makePublicClient(exists: Record<string, boolean>, chainId: number = ATTEST_CHAIN_ID): PublicClient {
  return {
    chain: { id: chainId },
    readContract: vi.fn(async ({ functionName, args }: { functionName: string; args?: readonly unknown[] }) => {
      const asked = feeProxyAnswer(functionName, args, { fixedFee: parseEther('0.02'), bps: 250n })
      if (asked !== undefined) return asked
      if (functionName === 'calculateTripleId') return TRIPLE_ID
      if (functionName === 'isTermCreated') return !!exists[args![0] as string]
      if (functionName === 'getAtomCost') return ATOM_COST
      if (functionName === 'getTripleCost') return TRIPLE_COST
      if (functionName === 'generalConfig') return ['0x0', '0x0', 10_000n, '0x0', MIN_DEPOSIT, 1_000_000n, 1_000n, 0n]
      // One wallet, one side (Etap 11): the Trust path reads what this wallet holds against the statement.
      if (functionName === 'getCounterIdFromTripleId') return ('0x' + 'cc'.repeat(32)) as `0x${string}`
      if (functionName === 'getShares') return 0n
      throw new Error(`unexpected read: ${functionName}`)
    }),
    // Every rails write is re-verified via this — default all hashes to a
    // successful receipt; tests override per-hash to simulate a revert.
    waitForTransactionReceipt: vi.fn(async () => ({ status: 'success' })),
  } as unknown as PublicClient
}

function makeConfig(exists: Record<string, boolean>, opts: { walletChainId?: number; noAccount?: boolean } = {}): WriteConfig {
  return {
    walletClient: {
      account: opts.noAccount ? undefined : { address: '0xUser' },
      chain: { id: opts.walletChainId ?? ATTEST_CHAIN_ID },
    } as unknown as WalletClient,
    publicClient: makePublicClient(exists),
    address: '0xMultiVault' as `0x${string}`,
  }
}

/** All atoms of the happy paths exist. */
const ALL_EXIST = {
  [AGENT_ID]: true,
  [DOMAIN.termId]: true,
  [IS_SKILLED_IN.termId]: true,
  [TRIPLE_ID]: true,
}

beforeEach(() => {
  resetContractMinimumsCacheForTests()
  vi.mocked(depositToVault).mockReset().mockResolvedValue({ transactionHash: '0xdep', receipt: {} } as never)
  vi.mocked(createTriple).mockReset().mockResolvedValue({ transactionHash: '0xtri' } as never)
  vi.mocked(createSimpleAtom).mockReset().mockResolvedValue({ termId: DOMAIN.termId, transactionHash: '0xatm', state: { termId: DOMAIN.termId } } as never)
})

// ─── Path selection + execution ──────────────────────────────────────────────

describe('attestAgentSkill — three paths', () => {
  it('path 1: triple exists → deposit only', async () => {
    const cfg = makeConfig(ALL_EXIST)
    const res = await attestAgentSkill(cfg, AGENT_ID, DOMAIN, STAKE)
    expect(res.path).toBe('deposit')
    expect(res.tripleId).toBe(TRIPLE_ID)
    expect(res.transactionHash).toBe('0xdep')
    expect(depositToVault).toHaveBeenCalledExactlyOnceWith(cfg, TRIPLE_ID, STAKE, undefined, TRUST_CURVE_ID) // Etap 10a: curve 2
    expect(createTriple).not.toHaveBeenCalled()
    expect(createSimpleAtom).not.toHaveBeenCalled()
  })

  it('path 2: triple missing, atoms exist → createTriple with stake as deposit', async () => {
    const cfg = makeConfig({ ...ALL_EXIST, [TRIPLE_ID]: false })
    const res = await attestAgentSkill(cfg, AGENT_ID, DOMAIN, STAKE)
    expect(res.path).toBe('create_triple')
    expect(res.transactionHash).toBe('0xtri')
    expect(createTriple).toHaveBeenCalledExactlyOnceWith(cfg, AGENT_ID, IS_SKILLED_IN.termId, DOMAIN.termId, STAKE, TRUST_CURVE_ID)
    expect(createSimpleAtom).not.toHaveBeenCalled()
    expect(depositToVault).not.toHaveBeenCalled()
  })

  it('path 3: domain atom missing → create atom from registry payload, then triple', async () => {
    const cfg = makeConfig({ ...ALL_EXIST, [TRIPLE_ID]: false, [DOMAIN.termId]: false })
    const res = await attestAgentSkill(cfg, AGENT_ID, DOMAIN, STAKE)
    expect(res.path).toBe('create_atoms_and_triple')
    expect(createSimpleAtom).toHaveBeenCalledExactlyOnceWith(cfg, DOMAIN.payload)
    expect(createTriple).toHaveBeenCalledExactlyOnceWith(cfg, AGENT_ID, IS_SKILLED_IN.termId, DOMAIN.termId, STAKE, TRUST_CURVE_ID)
    expect(depositToVault).not.toHaveBeenCalled()
  })

  it('refuses to mint when a registry payload does not hash to its term_id', async () => {
    const tampered = { ...DOMAIN, payload: 'tampered bytes' }
    const cfg = makeConfig({ ...ALL_EXIST, [TRIPLE_ID]: false, [DOMAIN.termId]: false })
    await expect(attestAgentSkill(cfg, AGENT_ID, tampered, STAKE))
      .rejects.toMatchObject({ code: 'PAYLOAD_MISMATCH' })
    expect(createSimpleAtom).not.toHaveBeenCalled()
    expect(createTriple).not.toHaveBeenCalled()
  })
})

// ─── Guards ──────────────────────────────────────────────────────────────────

describe('attestAgentSkill — guards (fail closed, before any tx)', () => {
  const noWrites = () => {
    expect(depositToVault).not.toHaveBeenCalled()
    expect(createTriple).not.toHaveBeenCalled()
    expect(createSimpleAtom).not.toHaveBeenCalled()
  }

  it('rejects a non-testnet wallet chain (mainnet 1)', async () => {
    const cfg = makeConfig(ALL_EXIST, { walletChainId: 1 })
    await expect(attestAgentSkill(cfg, AGENT_ID, DOMAIN, STAKE))
      .rejects.toMatchObject({ code: 'WRONG_NETWORK' })
    noWrites()
  })

  it('rejects an unknown (undefined) chain — fail closed', () => {
    expect(() => assertTestnet(undefined, 'Wallet')).toThrowError(AttestError)
    expect(() => assertTestnet(ATTEST_CHAIN_ID, 'Wallet')).not.toThrow()
    expect(ATTEST_CHAIN_ID).toBe(13579)
  })

  it('rejects a non-testnet RPC client', async () => {
    const cfg = makeConfig(ALL_EXIST)
    ;(cfg as { publicClient: PublicClient }).publicClient = makePublicClient(ALL_EXIST, 1)
    await expect(attestAgentSkill(cfg, AGENT_ID, DOMAIN, STAKE))
      .rejects.toMatchObject({ code: 'WRONG_NETWORK' })
    noWrites()
  })

  it('rejects when no wallet account is connected', async () => {
    const cfg = makeConfig(ALL_EXIST, { noAccount: true })
    await expect(attestAgentSkill(cfg, AGENT_ID, DOMAIN, STAKE))
      .rejects.toMatchObject({ code: 'WALLET_NOT_CONNECTED' })
    noWrites()
  })

  it('rejects a zero/negative stake', async () => {
    const cfg = makeConfig(ALL_EXIST)
    await expect(attestAgentSkill(cfg, AGENT_ID, DOMAIN, 0n))
      .rejects.toMatchObject({ code: 'INVALID_STAKE' })
    noWrites()
  })

  it('agent atom missing on-chain → AGENT_NOT_FOUND (agent-id resolution)', async () => {
    const cfg = makeConfig({ ...ALL_EXIST, [AGENT_ID]: false })
    await expect(attestAgentSkill(cfg, AGENT_ID, DOMAIN, STAKE))
      .rejects.toMatchObject({ code: 'AGENT_NOT_FOUND' })
    noWrites()
  })

  it('rejects a malformed agent id (URL param) before any RPC call', async () => {
    const cfg = makeConfig(ALL_EXIST)
    await expect(attestAgentSkill(cfg, 'not-a-term-id' as `0x${string}`, DOMAIN, STAKE))
      .rejects.toMatchObject({ code: 'AGENT_NOT_FOUND' })
    expect(cfg.publicClient.readContract).not.toHaveBeenCalled()
    noWrites()
  })

  it('a reverted deposit tx surfaces as TX_FAILED, not success', async () => {
    const cfg = makeConfig(ALL_EXIST)
    vi.mocked(cfg.publicClient.waitForTransactionReceipt).mockResolvedValue({ status: 'reverted' } as never)
    await expect(attestAgentSkill(cfg, AGENT_ID, DOMAIN, STAKE))
      .rejects.toMatchObject({ code: 'TX_FAILED', step: 'deposit' })
  })

  it('a reverted create_triple receipt surfaces as TX_FAILED with the step name, no success state', async () => {
    const cfg = makeConfig({ ...ALL_EXIST, [TRIPLE_ID]: false })
    vi.mocked(cfg.publicClient.waitForTransactionReceipt).mockImplementation(
      async ({ hash }: { hash: string }) =>
        (hash === '0xtri' ? { status: 'reverted' } : { status: 'success' }) as never
    )
    await expect(attestAgentSkill(cfg, AGENT_ID, DOMAIN, STAKE))
      .rejects.toMatchObject({ code: 'TX_FAILED', step: 'create_triple' })
  })

  it('a reverted create_atom receipt in path 3 aborts before create_triple is called', async () => {
    const cfg = makeConfig({ ...ALL_EXIST, [TRIPLE_ID]: false, [DOMAIN.termId]: false })
    vi.mocked(cfg.publicClient.waitForTransactionReceipt).mockImplementation(
      async ({ hash }: { hash: string }) =>
        (hash === '0xatm' ? { status: 'reverted' } : { status: 'success' }) as never
    )
    await expect(attestAgentSkill(cfg, AGENT_ID, DOMAIN, STAKE))
      .rejects.toMatchObject({ code: 'TX_FAILED', step: 'create_atom' })
    expect(createTriple).not.toHaveBeenCalled()
  })
})

// ─── Error surface ───────────────────────────────────────────────────────────

describe('error mapping — clean user-facing errors', () => {
  it('maps wallet rejection to USER_REJECTED', async () => {
    vi.mocked(depositToVault).mockRejectedValue(new Error('User rejected the request.'))
    const cfg = makeConfig(ALL_EXIST)
    await expect(attestAgentSkill(cfg, AGENT_ID, DOMAIN, STAKE))
      .rejects.toMatchObject({ code: 'USER_REJECTED' })
  })

  it('maps insufficient balance to INSUFFICIENT_FUNDS', async () => {
    vi.mocked(createTriple).mockRejectedValue(new Error('insufficient funds for gas * price + value'))
    const cfg = makeConfig({ ...ALL_EXIST, [TRIPLE_ID]: false })
    await expect(attestAgentSkill(cfg, AGENT_ID, DOMAIN, STAKE))
      .rejects.toMatchObject({ code: 'INSUFFICIENT_FUNDS' })
  })

  it('maps unknown failures to TX_FAILED, preserving the message', () => {
    const e = mapWriteError(new Error('execution reverted: something'))
    expect(e.code).toBe('TX_FAILED')
    expect(e.message).toContain('execution reverted')
  })
})

// ─── Plan resolution (read-only) ─────────────────────────────────────────────

describe('resolveAttestPlan', () => {
  it('computes the triple id on-chain and flags missing registry atoms', async () => {
    const pc = makePublicClient({ [AGENT_ID]: true, [IS_SKILLED_IN.termId]: true })
    const plan = await resolveAttestPlan(pc, AGENT_ID, DOMAIN)
    expect(plan).toEqual({
      path: 'create_atoms_and_triple',
      tripleId: TRIPLE_ID,
      missingAtoms: [DOMAIN],
      newItem: null, // Etap 10b: the subject exists
    })
  })
})

// ─── Fee honesty: displayed = charged ────────────────────────────────────────

describe('previewAttestCost — displayed total equals what the write path charges', () => {
  const fees = { fixedFee: parseEther('0.02'), bps: 250n }

  // Etap 14i: what is charged is the FeeProxy's own answer (getTotalDepositCost /
  // getTotalCreationCost): its fee is on what is deposited, never on a creation cost.
  const feeOn = (deposit: bigint) => (deposit * fees.bps) / 10000n + fees.fixedFee

  it('deposit path: total = stake + 2.5% + fixed (the contract\'s getTotalDepositCost)', async () => {
    const pc = makePublicClient(ALL_EXIST)
    const c = await previewAttestCost(pc, { path: 'deposit', tripleId: TRIPLE_ID, missingAtoms: [] }, STAKE)
    const charged = STAKE + feeOn(STAKE)
    expect(c.totalWei).toBe(charged)
    expect(c.totalWei).toBe(getFeeBreakdown(STAKE, fees).totalCost)
    expect(c.txCount).toBe(1)
    // Etap 14j: the gas the plan's signatures are sent with (the margin's base, lib/enough-balance.ts).
    expect(c.gasLimit).toBe(700_000n)
  })

  it('create_triple path: total = charged value of createTriple(tripleCost + stake)', async () => {
    const pc = makePublicClient(ALL_EXIST)
    const c = await previewAttestCost(pc, { path: 'create_triple', tripleId: TRIPLE_ID, missingAtoms: [] }, STAKE)
    const charged = TRIPLE_COST + STAKE + feeOn(STAKE)
    expect(c.totalWei).toBe(charged)
    // Not the sum from before Etap 14i, which took the percentage on the creation cost too.
    expect(c.totalWei).not.toBe(((TRIPLE_COST + STAKE) * (10000n + fees.bps)) / 10000n + fees.fixedFee)
    expect(c.txCount).toBe(2 - 1) // one tx: createTriples
    expect(c.gasLimit).toBe(1_300_000n)
  })

  it('create_atoms_and_triple path: total = atom tx + triple tx charged values', async () => {
    const pc = makePublicClient(ALL_EXIST)
    const c = await previewAttestCost(
      pc,
      { path: 'create_atoms_and_triple', tripleId: TRIPLE_ID, missingAtoms: [DOMAIN] },
      STAKE,
    )
    // a registry atom gets the contract's minimum deposit
    const atomCharged = ATOM_COST + MIN_DEPOSIT + feeOn(MIN_DEPOSIT)
    const tripleCharged = TRIPLE_COST + STAKE + feeOn(STAKE)
    expect(c.totalWei).toBe(atomCharged + tripleCharged)
    expect(c.txCount).toBe(2)
    // components add up exactly — nothing hidden
    expect(c.stakeWei + c.creationCostWei + c.fixedFeeWei + c.percentageFeeWei).toBe(c.totalWei)
  })

  it('refuses to preview on a wrong network', async () => {
    const pc = makePublicClient(ALL_EXIST, 1)
    await expect(previewAttestCost(pc, { path: 'deposit', tripleId: TRIPLE_ID, missingAtoms: [] }, STAKE))
      .rejects.toMatchObject({ code: 'WRONG_NETWORK' })
  })

  it('flags approvalPending when a wallet address is given and has no cached approval', async () => {
    const pc = makePublicClient(ALL_EXIST)
    const c = await previewAttestCost(pc, { path: 'deposit', tripleId: TRIPLE_ID, missingAtoms: [] }, STAKE, '0xUser')
    expect(c.approvalPending).toBe(true)
  })

  it('does not flag approvalPending when no wallet address is given', async () => {
    const pc = makePublicClient(ALL_EXIST)
    const c = await previewAttestCost(pc, { path: 'deposit', tripleId: TRIPLE_ID, missingAtoms: [] }, STAKE)
    expect(c.approvalPending).toBe(false)
  })
})
