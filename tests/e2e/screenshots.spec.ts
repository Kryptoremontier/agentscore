/**
 * Screenshot harness — `npm run shots`.
 *
 * Captures every route/state below as a full-page PNG at both viewports
 * (desktop 1440×900, mobile 390×844, see playwright.config.ts) into
 * `screenshots/<date>/<viewport>/<name>.png` (gitignored).
 *
 * Wallet state: disconnected only. The repo has no connected-wallet fixture
 * and this harness deliberately doesn't invent wallet mocking.
 *
 * Honesty rule for the harness itself: a shot is only "clean" if the page's
 * own loading states resolved first. Every wait is a concrete DOM condition
 * capped at WAIT_CAP; if one misses, the PNG is still written (so you can see
 * what was stuck) but the test is marked failed with the reason, never
 * silently passed.
 *
 * Never `waitForLoadState('networkidle')`: the agent modal polls positions
 * every 15 s (src/app/agents/agents-client.tsx), so the network is never idle there.
 */
import { cardFirstScreen, measure, readable, saidAloud } from './readable'
import { test, expect, type Page, type Locator } from '@playwright/test'
import path from 'node:path'
import { AGENTS, ARP_ITEM_CARD, GATE_SHOTS, ITEMS, ROUTES, STAND_IN_ITEMS, PEOPLE } from './shots-routes'
import { installMockWallet, MOCK_ACCOUNT, GET_ETH_BALANCE, type MockWalletOptions } from './mock-wallet'
import { installEarlyTrustStandIn, standInCallAnswers, STAND_IN_PERSON } from './early-trust-standin'
import { paceIndexer } from './indexer-pace'
import { TRUST_CONTEXTS } from '../../src/lib/trust-contexts'
import { CONTRACT_SEEN_KEY } from '../../src/lib/admin-setup'
import { SEED_ENTRIES } from '../../src/lib/seed-items'
import { IS_SKILLED_IN } from '../../src/lib/canonical-domains'
import { CONTEXTS_V2, contextV2Id } from '../../src/lib/contexts-v2'
import { FORMER_CONTEXT_ATOMS } from '../../src/lib/canonical-domains'
import { workshopEntry } from '../../src/lib/predicate-workshop'
import { onlySideWordsAreGreenOrRed } from './side-colours'
import { MAP_SHOTS, SVG_PICTURES, homeMapActs, homeMapReady, homeMapStill } from './map-shots'
import { REGISTRY_SHOTS } from './registry-shots'
import { VOICE_SHOTS } from './voice-shots'
import { WALKS } from './first-visitor'
import { INSIDE } from './map-inside'
import { onlyOurHosts, watchHosts } from './outside-hosts'

const REPO_ROOT = path.resolve(__dirname, '../..')
// Cap for each individual wait. Routes are pre-compiled by warmup.ts, so the
// cap measures the page's own data loading; a shot does at most ~5 waits,
// well inside the 180 s test timeout.
const WAIT_CAP = 10_000
// Writing one PNG: a capture that cannot finish in this time is stuck, and says so.
const SHOT_CAP = 30_000
// framer-motion entrance animations are JS-driven (not stopped by `animations: 'disabled'`).
const ANIMATION_GRACE_MS = 1_200

interface Shot {
  name: string
  url: string
  /** Extra steps after the page settles (clicks, page-specific ready markers). */
  prepare?: (page: Page) => Promise<void>
  /** Capture a specific element at its full height instead of the page. */
  target?: (page: Page) => Promise<Locator>
  /** Capture only the first screen (what a visitor sees before scrolling), not the full page. */
  firstScreen?: boolean
  /**
   * Layout assertions, run after the PNG is written (so a failure still leaves the shot).
   * Receives the viewport's project name; a failure fails the test with its own message.
   */
  check?: (page: Page, project: string) => Promise<void>
  /** Etap 8b: shoot at this viewport instead of the project's — desktop project only (e.g. laptop 1280). */
  viewport?: { width: number; height: number }
}

// The landing's sections (Etap 8b; four since 2026-12-30), each shot on its own (desktop, phone, and laptop 1280).
const LANDING_SECTIONS = ['hero', 'config-door', 'how-it-works', 'closing'] as const
const LAPTOP = { width: 1280, height: 800 }

/**
 * Etap 12e: the two wallets of the crash report, presented read-only (public addresses; no key here).
 * 0xd04D…96a1 is one of the evaluators: five position rows from before Etap 10a, all on curve 1 (three left
 * after a full exit with shares 0, backing on Code Helper AI's atom vault, and a position on the
 * counter-triple of an "include" triple). The owner's wallet backs OPEN CLAW and trusts Luda.
 */
const EVALUATOR_WALLET_12E = '0xd04DF7710dB3B6448F89752784DA3caC839596a1'
const OWNER_WALLET_12E = '0x139219107C1eBE569f543C581b3B807Cf6740006'
const CODE_HELPER_AI = '0x60b8fa47d7165f07a475321a86a16f8e00e7d65c743647f6baa27f70f63df025'
const WALLETS_12E = [
  { key: 'evaluator', account: EVALUATOR_WALLET_12E, modal: CODE_HELPER_AI },
  { key: 'owner', account: OWNER_WALLET_12E, modal: AGENTS.openclaw },
] as const

/** Etap 14c: each ready-made list's own order (lib/browse.ts presetChips). */
const LIST_SORT = { spoken: 'vouched', new: 'statement', disputed: 'vouched', first: 'name' } as const

const SHOTS: Shot[] = [
  { name: 'landing', url: ROUTES.landing, prepare: landingReady, check: landingChecks },
  // Etap 17: with no wallet action the page asks only our own hosts (outside-hosts.ts); the same on `check` and `map-whole`.
  { name: 'landing-first-screen', url: ROUTES.landing, prepare: landingReady, firstScreen: true, check: async (page, project) => { await landingFirstScreen(page, project); await onlyOurHosts(page) } },
  { name: 'landing-still-picture', url: ROUTES.landing, prepare: landingStill, firstScreen: true, check: async (page, project) => { await homeMapStill(page); await heroMarginsEqualAnywhere(page, project) } },
  ...LANDING_SECTIONS.map((id): Shot => ({ name: `landing-section-${id}`, url: ROUTES.landing, prepare: landingReady, target: (page) => landingSection(page, id) })),
  { name: 'landing-laptop', url: ROUTES.landing, prepare: landingReady, viewport: LAPTOP, check: landingChecks },
  ...LANDING_SECTIONS.map((id): Shot => ({ name: `landing-laptop-section-${id}`, url: ROUTES.landing, prepare: landingReady, viewport: LAPTOP, target: (page) => landingSection(page, id) })),
  // Etap 7 Run B: "Check an agent" — the box, and one agent's card at its permalink.
  { name: 'check', url: ROUTES.check, prepare: async (page) => { await page.getByTestId('check-form').waitFor({ timeout: WAIT_CAP }) }, check: async (page) => { await pageFitsViewport(page); await onlyOurHosts(page) } },
  // Etap 18: the card the owner measured by hand: one person, waiting to count. The five numbers are printed.
  { name: 'card-graphql-request', url: ROUTES.checkAddress('npmjs.com/package/graphql-request'), prepare: itemCardReady, check: readableCardChecks },
  // ...and the same card with every row open: nothing the older card had is gone.
  { name: 'card-graphql-request-open', url: ROUTES.checkAddress('npmjs.com/package/graphql-request'), prepare: async (page) => { await itemCardReady(page); await openRows(page) }, check: everythingIsThere },
  { name: 'check-dackie', url: ROUTES.checkCard(AGENTS.dackie), prepare: checkCardReady, check: checkCardChecks },
  { name: 'check-luda', url: ROUTES.checkCard(AGENTS.luda), prepare: checkCardReady, check: checkCardChecks },
  // Etap 9b: the trust dialog with a harness wallet (tests/e2e/mock-wallet.ts — no key, signs nothing):
  // the default amount with the live fee, below the default with its warning, and the fee read failed.
  { name: 'trust-dialog-default', url: `${ROUTES.checkCard(AGENTS.luda)}?for=social`, prepare: (page) => openTrustDialog(page), target: trustDialog, check: trustDialogDefault },
  // Etap 14 Run B: the dialog's context picker, each context with its line on when to choose it.
  { name: 'trust-dialog-picker', url: `${ROUTES.checkCard(AGENTS.luda)}?for=social`, prepare: (page) => openTrustDialog(page), target: async (page) => page.getByTestId('context-picker').locator('..'), check: pickerChecks },
  // Etap 14e: a context added in 14e that nobody chose for Luda yet: the first statement there (the note about the
  // one-time setup is on), the atom's own label behind the "?", and still everything on the first screen.
  { name: 'trust-dialog-new-context', url: `${ROUTES.checkCard(AGENTS.luda)}?for=payments-commerce`, prepare: (page) => openTrustDialog(page), target: trustDialog, check: newContextDialogChecks },
  { name: 'trust-dialog-below-default', url: `${ROUTES.checkCard(AGENTS.luda)}?for=social`, prepare: async (page) => { await openTrustDialog(page); await belowDefault(page) }, target: trustDialog, check: trustDialogBelowDefault },
  { name: 'trust-dialog-fee-unread', url: `${ROUTES.checkCard(AGENTS.luda)}?for=social`, prepare: (page) => openTrustDialog(page, { feeReadFails: true }), target: trustDialog, check: trustDialogFeeUnread },
  // Etap 9c: "Your trust" (Etap 10a: "Your early Trust") — the harness wallet presents the owner's test wallet (read-only: it signs
  // nothing), which trusts Luda for Social. The block, the redeem step with the contract's preview,
  // the preview read failed, and the block on Luda's profile.
  { name: 'your-trust-check-luda', url: ROUTES.checkCard(AGENTS.luda), prepare: (page) => showYourTrust(page, checkCardReady), target: yourTrustBlock, check: yourTrustRows },
  { name: 'your-trust-withdraw-preview', url: ROUTES.checkCard(AGENTS.luda), prepare: async (page) => { await showYourTrust(page, checkCardReady); await openWithdraw(page, 'ok') }, target: yourTrustBlock, check: withdrawPreviewRead },
  { name: 'your-trust-preview-failed', url: ROUTES.checkCard(AGENTS.luda), prepare: async (page) => { await showYourTrust(page, checkCardReady, { failSelectors: [PREVIEW_REDEEM] }); await openWithdraw(page, 'failed') }, target: yourTrustBlock, check: withdrawPreviewFailed },
  { name: 'your-trust-profile-luda', url: ROUTES.agentProfile(AGENTS.luda), prepare: (page) => showYourTrust(page, async (p) => { await p.getByRole('heading', { level: 1 }).first().waitFor({ timeout: WAIT_CAP }) }), target: yourTrustBlock, check: yourTrustRows },
  // Etap 9c: /admin/fees, with the harness wallet presenting the admin wallet (read-only: it signs nothing).
  // Etap 10a. The trust dialog's two amounts, read live from the contract (a simulated deposit by the
  // harness account: nothing is sent), and the same dialog when that read fails.
  { name: 'trust-dialog-two-amounts', url: `${ROUTES.checkCard(AGENTS.luda)}?for=social`, prepare: (page) => openTrustDialog(page), target: trustDialog, check: trustDialogTwoAmounts },
  { name: 'trust-dialog-early-unread', url: `${ROUTES.checkCard(AGENTS.luda)}?for=social`, prepare: (page) => openTrustDialog(page, { failMethods: ['eth_simulateV1'] }), target: trustDialog, check: trustDialogEarlyUnread },
  // Etap 14j. A wallet short of the total plus gas: the faucet's button stands where the sign button was, and the
  // sign button returns once the balance is enough. The balance is a STAND-IN (the harness account holds nothing
  // on chain), said on the picture; the cost, the fee and the gas price are read live. Next to the two shots
  // above: the same card, the same reads.
  { name: 'standin-trust-dialog-short', url: `${ROUTES.checkCard(AGENTS.luda)}?for=social`, prepare: (page) => openShortDialog(page), target: trustDialog, check: shortDialogChecks },
  { name: 'standin-trust-dialog-balance-rises', url: `${ROUTES.checkCard(AGENTS.luda)}?for=social`, prepare: (page) => openShortDialog(page).then(() => balanceRises(page)), target: trustDialog, check: balanceRisesChecks },
  { name: 'trust-dialog-balance-unread', url: `${ROUTES.checkCard(AGENTS.luda)}?for=social`, prepare: (page) => openTrustDialog(page, { failSelectors: [GET_ETH_BALANCE] }), target: trustDialog, check: balanceUnreadChecks },
  // Etap 10a, with STAND-IN data (tests/e2e/early-trust-standin.ts — two positions that do not exist on
  // chain, added in this browser only, with numbers from a read-only simulation): a curve-1 and a
  // curve-2 position side by side in "Your early Trust", and a person who does not count yet.
  { name: 'standin-early-trust-two-curves', url: ROUTES.agentProfile(AGENTS.luda), prepare: (page) => showStandIn(page), target: yourTrustBlock, check: standInTwoCurves },
  { name: 'standin-counts-from', url: ROUTES.agentProfile(AGENTS.luda), prepare: async (page) => { await showStandIn(page); await openStandInPeople(page) }, target: async (page) => visible(page, 'people-block'), check: standInCountsFrom },
  { name: 'admin-fees', url: ROUTES.adminFees, prepare: (page) => showAdminFees(page), check: adminFeesChecks },
  { name: 'admin-fees-unread', url: ROUTES.adminFees, prepare: (page) => showAdminFees(page, { feeReadFails: true }), check: adminFeesUnread },
  // Etap 9d: after a change 0.02 → 0 (simulated in this browser: nothing signed, nothing sent), undo says 0.02.
  { name: 'admin-fees-after-change', url: ROUTES.adminFees, prepare: changeFeeToZero, target: async (page) => page.getByTestId('fees-form'), check: undoAfterChange },
  // Etap 12c: /admin/setup, the admin wallet presented read-only (it signs nothing): what this deployment has
  // configured, read live. Next to the other admin shots (the same wallet, the same connect).
  { name: 'admin-setup', url: ROUTES.adminSetup, prepare: showAdminSetup, check: adminSetupChecks },
  // Etap 14h: "Create the missing seed atoms" up to the wallet window. The harness has no pin service, so the pin
  // route's answers are STAND-INS given in this browser (the derived URIs); the list, the simulation, the total and
  // the creator's shares are the contract's. The harness wallet refuses the signature: nothing is sent.
  { name: 'standin-admin-seed-atoms', url: ROUTES.adminSetup, prepare: showSeedAtomsPlan, target: async (page) => withoutFixedChrome(page.getByTestId('setup-seed-atoms')), check: seedAtomsPlanChecks },
  // Etap 14k: the predicate workshop, both tabs. Every status is the contract's answer for the entry's exact id, read
  // by the server from each network's MultiVault; an id an older version of the page kept in this browser is shown
  // under "Saved in this browser before" and decides nothing. The admin wallet is presented read-only.
  { name: 'admin-predicates', url: ROUTES.adminPredicates, prepare: (page) => showWorkshop(page, 'testnet'), check: (page) => workshopChecks(page, 'testnet') },
  { name: 'admin-predicates-mainnet', url: ROUTES.adminPredicates, prepare: (page) => showWorkshop(page, 'mainnet'), check: (page) => workshopChecks(page, 'mainnet') },
  // Creating on testnet up to the wallet window: an atom mainnet holds and testnet does not, from the same data
  // (no pin needed), simulated through the FeeProxy from the admin wallet. The harness wallet refuses: nothing sent.
  { name: 'admin-predicates-create-testnet', url: ROUTES.adminPredicates, prepare: workshopCreateTestnet, target: workshopCreatePanel, check: workshopCreateTestnetChecks },
  // Creating on mainnet with the wallet on the WRONG chain (the harness wallet answers testnet's id): the simulation
  // against the mainnet RPC and the contract's total are real, and no sign button exists. The pin service's answer is
  // a STAND-IN given in this browser (the harness has no pin service).
  { name: 'standin-admin-predicates-mainnet-wrong-chain', url: ROUTES.adminPredicates, prepare: (page) => workshopCreateMainnet(page, false), target: workshopCreatePanel, check: (page) => workshopMainnetChecks(page, false) },
  // The same with a wallet that answers mainnet's chain id (a STAND-IN: it has no key): the sign button names the
  // network, the confirm names the network and the cost, and the refused signature sends nothing.
  { name: 'standin-admin-predicates-mainnet-confirm', url: ROUTES.adminPredicates, prepare: (page) => workshopCreateMainnet(page, true), target: workshopCreatePanel, check: (page) => workshopMainnetChecks(page, true) },
  // Etap 9: the builder's door — /check in builder mode, Luda's card opened from a trust link, and the README badge.
  { name: 'check-builder', url: ROUTES.checkBuilder, prepare: async (page) => { await page.getByTestId('check-builder-note').waitFor({ timeout: WAIT_CAP }) }, check: pageFitsViewport },
  { name: 'check-luda-builder', url: `${ROUTES.checkCard(AGENTS.luda)}?for=social#builder`, prepare: checkCardReady, check: builderDoorChecks },
  { name: 'check-luda-builder-block', url: `${ROUTES.checkCard(AGENTS.luda)}?for=social#builder`, prepare: checkCardReady, target: async (page) => page.getByTestId('builder-door') } /* the link's #builder opens the row */,
  { name: 'badge-luda', url: ROUTES.check, prepare: (page) => showBadge(page, ROUTES.badge(AGENTS.luda)), target: async (page) => page.getByTestId('shot-badge'), check: (page) => badgeSays(page, ROUTES.badge(AGENTS.luda), /^AgentScore · (Unverified|Established|Verified) · \d+ (person trusts it|people trust it) · as of \d{4}-\d\d-\d\d \d\d:\d\d UTC$/, 'public, max-age=300') },
  { name: 'badge-unknown-id', url: ROUTES.check, prepare: (page) => showBadge(page, ROUTES.badge('no-such-agent-anywhere')), target: async (page) => page.getByTestId('shot-badge'), check: (page) => badgeSays(page, ROUTES.badge('no-such-agent-anywhere'), /^AgentScore · not found$/, 'public, max-age=60') },
  // Etap 10b — items named by their address. A card whose atom exists (ARP made it), the same card
  // for an address with no atom yet, the message for a package npm does not have, the trust dialog
  // for a new item (the extra signature and its cost, the required checkbox), and the invitation badge.
  { name: 'item-card-atom', url: ROUTES.checkAddress(ITEMS.withAtom), prepare: itemCardReady, check: (page) => itemCardChecks(page, ITEMS.withAtom, true) },
  { name: 'item-card-no-atom', url: ROUTES.checkAddress(ITEMS.noAtom), prepare: itemCardReady, check: (page) => itemCardChecks(page, ITEMS.noAtom, false) },
  { name: 'item-unknown-package', url: ROUTES.checkAddress(ITEMS.unknownPackage), prepare: async (page) => { await page.getByTestId('check-item-message').waitFor({ timeout: WAIT_CAP * 2 }) }, check: unknownPackageChecks },
  // Etap 16: a name ending in .eth is a person. The box leads to their public record (/profile/<name>.eth too), a name
  // nobody has says so, the gate says it is a person, and a wallet's agents come with a link to its record.
  { name: 'check-ens-name', url: ROUTES.checkAddress(PEOPLE.name, 'social'), prepare: recordReady, check: ensNameChecks },
  { name: 'check-ens-unknown', url: ROUTES.checkAddress(PEOPLE.nobody), prepare: async (page) => { await page.getByTestId('person-name-message').waitFor({ timeout: WAIT_CAP * 2 }) }, check: ensUnknownChecks },
  { name: 'gate-ens-name', url: ROUTES.gate(PEOPLE.name), prepare: async (page) => { await page.getByTestId('gate-reason').waitFor({ timeout: WAIT_CAP * 2 }) }, check: gateEnsChecks },
  { name: 'check-wallet-agents', url: ROUTES.checkAddress(PEOPLE.wallet), prepare: async (page) => { await page.getByTestId('check-wallet-record').waitFor({ timeout: WAIT_CAP * 2 }) }, check: walletAgentsChecks },
  { name: 'trust-dialog-new-item', url: ROUTES.checkAddress(ITEMS.noAtom, 'ai-coding'), prepare: (page) => openItemTrustDialog(page), target: itemTrustDialogWhole, check: newItemDialogChecks },
  { name: 'badge-item-invite', url: ROUTES.check, prepare: (page) => showBadge(page, ROUTES.badge(encodeURIComponent(ITEMS.noAtom))), target: async (page) => page.getByTestId('shot-badge'), check: (page) => badgeSays(page, ROUTES.badge(encodeURIComponent(ITEMS.noAtom)), /^Used it\? Say so on AgentScore$/, 'public, max-age=300') },
  // Etap 13, run B: /gate, the decision live. Each state from a real answer: an agent one person trusts
  // (ALLOW), a tool whose one person does not count yet (DENY), a tool nobody has spoken about (DENY, not
  // a warning), a policy with its own age rule on screen, and a read that fails after the page is up
  // (UNKNOWN with the error; the failure is the harness's: the page's own request is answered 503).
  { name: 'gate-allow', url: GATE_SHOTS.allow, prepare: gateReady, check: (page) => gateChecks(page, 'allow') },
  { name: 'gate-deny', url: GATE_SHOTS.deny, prepare: gateReady, check: (page) => gateChecks(page, 'deny') },
  { name: 'gate-deny-nobody', url: GATE_SHOTS.nobody, prepare: gateReady, check: gateNobody },
  // Etap 19 A: the named policy, decided on registry facts; the command typed into /check is its tool's page.
  { name: 'gate-policy-warnings', url: GATE_SHOTS.warnings, prepare: gateReady, check: gatePolicyWarnings },
  { name: 'gate-nothing-checked', url: GATE_SHOTS.nothingChecked, prepare: gateReady, firstScreen: true, check: gateNothingChecked },
  { name: 'check-command', url: `${ROUTES.check}?q=${encodeURIComponent('npx -y @playwright/mcp@latest')}`, prepare: async (page) => { await page.locator('h1', { hasText: 'playwright' }).first().waitFor({ timeout: WAIT_CAP * 2 }) }, firstScreen: true, check: checkCommandIsItsTool },
  { name: 'gate-age-rule', url: GATE_SHOTS.ageRule, prepare: gateReady, check: gateAgeRule },
  // Etap 14e: the gate asked for one trust context under its two names (since Etap 14l: its name, and the plain word
  // its atom was before; the shot keeps its name). The page and the endpoint answer with the name, and the endpoint
  // adds the atom behind it (`areaLabels`).
  { name: 'gate-area-shown-name', url: GATE_SHOTS.areaShown, prepare: gateReady, check: (page) => gateAreaChecks(page, 'Payments / Commerce') },
  { name: 'gate-area-on-chain-label', url: GATE_SHOTS.areaOnChain, prepare: gateReady, check: (page) => gateAreaChecks(page, 'payment') },
  { name: 'gate-unknown', url: GATE_SHOTS.allow, prepare: gateReadFails, check: gateUnknown },
  { name: 'gate-refused', url: GATE_SHOTS.refused, prepare: async (page) => { await page.getByTestId('gate-refused').waitFor({ timeout: WAIT_CAP }) }, check: gateRefused },
  { name: 'gate-empty', url: GATE_SHOTS.empty, prepare: async (page) => { await page.getByTestId('gate-form').waitFor({ timeout: WAIT_CAP }) }, check: async (page) => { await pageFitsViewport(page); await phoneEndOfPage(page, page.getByTestId('gate-form').getByRole('button')) } },
  // Etap 13, run B: what agents report through ARP, on a real item's card: its own line, beside the people.
  { name: 'item-arp-report', url: ARP_ITEM_CARD, prepare: itemCardReady, check: arpReportChecks },
  // Etap 11 — Against ("it didn't work for me"). The dialog's shots are live reads with the harness wallet (no
  // key, signs nothing; the sequence is the contract's own simulation): the first Against on a statement
  // whose other side was never opened, on an item with no atom yet (as many signatures as the contract asks), and what
  // a wallet that trusts the agent is told (the owner's test wallet, presented read-only).
  { name: 'against-dialog-first', url: `${ROUTES.checkCard(AGENTS.luda)}?for=ai-coding`, prepare: (page) => openAgainstDialog(page, checkCardReady, {}, 'trust-cost', false), target: againstDialogWhole, check: (page) => firstAgainstChecks(page, 'contract') },
  { name: 'against-dialog-new-item', url: ROUTES.checkAddress(ITEMS.noAtom, 'ai-coding'), prepare: (page) => openAgainstDialog(page, itemCardReady), target: againstDialogWhole, check: (page) => firstAgainstChecks(page, 'new-item') },
  { name: 'against-dialog-you-trust-it', url: `${ROUTES.checkCard(AGENTS.luda)}?for=ai-coding`, prepare: (page) => openAgainstDialog(page, checkCardReady, { account: TRUSTING_WALLET }, 'other-side'), target: againstDialogWhole, check: otherSideChecks },
  // Etap 11, with STAND-IN data (tests/e2e/against-standin.cjs: two items and their people do not exist
  // on chain; testnet has no Against position on anything we read). The card with both sides, its
  // "on both sides" wallet, the Disputed card, and the gate's page about each.
  { name: 'standin-card-both-sides', url: ROUTES.checkAddress(STAND_IN_ITEMS.bothSides), prepare: standInCardReady, check: standInBothSides },
  { name: 'standin-both-sides-wallet', url: ROUTES.checkAddress(STAND_IN_ITEMS.bothSides), prepare: async (page) => { await standInCardReady(page); await openRow(page, 'row-events') }, target: async (page) => withoutFixedChrome(page.getByTestId('people-record')), check: standInBothSidesWallet },
  { name: 'standin-card-disputed', url: ROUTES.checkAddress(STAND_IN_ITEMS.disputed), prepare: standInCardReady, check: standInDisputed },
  { name: 'standin-gate-disputed', url: GATE_SHOTS.standInDisputed, prepare: standInGateReady, check: standInGateDisputed },
  { name: 'standin-gate-max-against', url: GATE_SHOTS.standInMaxAgainst, prepare: standInGateReady, check: standInGateMaxAgainst },
  // Etap 12, the two honest warnings, with STAND-IN data (the Disputed stand-in also carries both: testnet has no
  // real case on 2026-12-09). On the card, and in the dialog before signing.
  { name: 'standin-warnings-card', url: ROUTES.checkAddress(STAND_IN_ITEMS.disputed), prepare: standInWarningsCardReady, target: async (page) => withoutFixedChrome(page.getByTestId('check-result')), check: standInWarningsCard },
  { name: 'standin-warnings-dialog', url: ROUTES.checkAddress(STAND_IN_ITEMS.disputed, 'ai-coding'), prepare: openStandInTrustDialog, target: standInWarningsTarget, check: standInWarningsDialog },
  // Etap 10b: the list's second section on its own — the seeds nobody has spoken about.
  { name: 'agents-list-tools', url: ROUTES.agents, prepare: agentsListReady, target: async (page) => withoutFixedChrome(page.getByTestId('items-quiet')), check: toolsSectionChecks },
  // Etap 14: agents, tools and skills in one list. Each kind filter from the URL (the same list read).
  ...(['agent', 'tool', 'skill'] as const).map((k): Shot => ({ name: `agents-kind-${k}`, url: `${ROUTES.agents}?kind=${k}`, prepare: (page) => kindListReady(page, k), check: (page) => kindListChecks(page, k) })),
  // Etap 14: one door. "Add what you use" on /check (its box, its sentence, its three lines).
  { name: 'check-add-what-you-use', url: ROUTES.check, prepare: async (page) => { await page.getByTestId('check-form').waitFor({ timeout: WAIT_CAP }) }, target: async (page) => withoutFixedChrome(page.getByTestId('add-what-you-use')), check: addWhatYouUseChecks },
  // Etap 14c: three labels, one way to browse. Each filter row, two together, each ready-made list, the phone's
  // sheet; the /check card's "What we read about it"; /domains in its new order (the 'domains' shot checks it).
  { name: 'browse-rows', url: ROUTES.agents, prepare: (page) => browseReady(page, {}), check: (page, project) => browseChecks(page, project, {}) },
  { name: 'browse-category-coding', url: `${ROUTES.agents}?category=coding`, prepare: (page) => browseReady(page, { category: 'coding' }), check: (page, project) => browseChecks(page, project, { category: 'coding' }) },
  { name: 'browse-context-ai-coding', url: `${ROUTES.agents}?context=ai-coding`, prepare: (page) => browseReady(page, { context: 'ai-coding' }), check: (page, project) => browseChecks(page, project, { context: 'ai-coding' }) },
  { name: 'browse-tool-and-coding', url: `${ROUTES.agents}?kind=tool&category=coding`, prepare: (page) => browseReady(page, { kind: 'tool', category: 'coding' }), check: (page, project) => browseChecks(page, project, { kind: 'tool', category: 'coding' }) },
  { name: 'browse-sheet', url: `${ROUTES.agents}?kind=tool&category=coding`, prepare: openBrowseSheet, target: async (page) => page.getByTestId('browse-sheet'), check: browseSheetChecks },
  ...(['spoken', 'new', 'disputed', 'first'] as const).map((list): Shot => ({ name: `list-${list}`, url: `${ROUTES.agents}?list=${list}&sort=${LIST_SORT[list]}`, prepare: (page) => browseReady(page, { list }), check: (page) => readyListChecks(page, list) })),
  { name: 'list-most-trusted-ai-coding', url: `${ROUTES.agents}?context=ai-coding&sort=vouched`, prepare: (page) => browseReady(page, { context: 'ai-coding' }), check: (page) => readyListChecks(page, 'context:ai-coding') },
  { name: 'check-read-atom', url: ROUTES.checkAddress(ITEMS.withAtom), prepare: async (page) => { await itemCardReady(page); await openRow(page, 'row-registry') }, target: async (page) => page.getByTestId('check-read'), check: (page) => checkReadChecks(page, true) },
  { name: 'check-read-no-atom', url: ROUTES.checkAddress(ITEMS.noAtom), prepare: async (page) => { await itemCardReady(page); await openRow(page, 'row-registry') }, target: async (page) => page.getByTestId('check-read'), check: (page) => checkReadChecks(page, false) },
  // Etap 9c: the nav — Start (the three jobs) and a closed "More"; the phone's bottom nav (first screen).
  { name: 'nav', url: ROUTES.landing, prepare: navReady, target: navTarget, firstScreen: true, check: navWords },
  // Etap 9c: "More" opened — the sidebar's list (remembered across a reload), the phone's sheet.
  { name: 'nav-more-open', url: ROUTES.landing, prepare: async (page) => { await navReady(page); await openMore(page) }, target: navMoreTarget, firstScreen: true, check: navMoreOpen },
  // Etap 9: everything that left the nav — the footer group, on every page.
  // Etap 12b: on the phone its last line is whole above the bottom nav, and nothing floats over it.
  { name: 'footer-more', url: ROUTES.check, prepare: async (page) => { await page.getByTestId('check-form').waitFor({ timeout: WAIT_CAP }) }, target: footerTarget, check: (page) => phoneEndOfPage(page) },
  { name: 'agents-list', url: ROUTES.agents, prepare: agentsListReady, check: async (page) => { await mostVouchedFirst(page); await twoSections(page) } },
  // Etap 9: the second section opened — every agent is still one click away.
  { name: 'agents-list-untrusted-open', url: ROUTES.agents, prepare: async (page) => { await agentsListReady(page); await openUntrusted(page) }, check: untrustedOpened },
  // The first screen, as a visitor sees it: at 390×844 the first card must be on it.
  { name: 'agents-list-fold', url: ROUTES.agents, prepare: agentsListReady, firstScreen: true, check: async (page, project) => { await firstCardAboveFold(page, project); await listOrder(page) } },
  {
    name: 'agents-list-erc8004',
    url: ROUTES.agents,
    prepare: async (page) => {
      await agentsListReady(page)
      await listChoices(page)
      const erc = page.getByRole('tab', { name: /^ERC-8004/ })
      await clickUntil(erc, () => expect(erc).toHaveAttribute('aria-selected', 'true', { timeout: 2_000 }))
      // The "All" results line already matches agentsListReady — wait for the filter itself:
      // the tab is selected, the URL carries it, and no AgentScore-origin card is left.
      await expect(erc).toHaveAttribute('aria-selected', 'true', { timeout: WAIT_CAP })
      await expect(page).toHaveURL(/[?&]origin=erc8004\b/, { timeout: WAIT_CAP })
      await expect(page.getByText('via AgentScore', { exact: true })).toHaveCount(0, { timeout: WAIT_CAP })
      await listChoices(page, false)
    },
    check: originTabsMatchHeader,
  },
  {
    // A shared filtered view: the URL alone sets the origin tab and the quality filter.
    name: 'agents-list-erc8004-unrated',
    url: `${ROUTES.agents}?origin=erc8004&quality=unrated`,
    prepare: async (page) => {
      await agentsListReady(page)
      await listChoices(page)
      await expect(page.getByRole('tab', { name: /^ERC-8004/ })).toHaveAttribute('aria-selected', 'true', { timeout: WAIT_CAP })
      await expect(page.getByRole('combobox', { name: 'Backing level' })).toHaveValue('unrated', { timeout: WAIT_CAP })
      await listChoices(page, false)
      await expect(page.getByTestId('results-line')).toContainText('Unrated', { timeout: WAIT_CAP })
    },
    check: qualityDropdownListsEveryBucket,
  },
  {
    name: 'agents-list-listview',
    url: ROUTES.agents,
    prepare: async (page) => {
      await agentsListReady(page)
      await openUntrusted(page) // OPEN CLAW: nobody trusts it yet, so its row is in the second section
      await listChoices(page)
      await clickUntil(page.getByRole('button', { name: 'List', exact: true }), () => expect(page.locator('[data-row="grid"]')).toHaveCount(0, { timeout: 2_000 }))
      await listChoices(page, false)
    },
    check: gridListParity,
  },
  ...(['dackie', 'luda', 'openclaw'] as const).map((key): Shot => ({
    name: `agent-modal-${key}`,
    url: `${ROUTES.agents}?open=${AGENTS[key]}`,
    prepare: modalReady,
    target: unfixModal,
    check: async (page, project) => {
      await oneAttestCta(page)
      await sayPair(page, project)
      await rowsClosed(modalLocator(page))
      await cardFirstScreen(page, page.getByTestId('agent-modal-card'), project)
      console.log(saidAloud(`modal ${key} (${project})`, await measure(page)))
      await openRows(modalLocator(page))
      await modalFitsPhone(page, project)
      if (key === 'openclaw') { await backingReady(page); await backingLineChecks(page) }
      // Etap 12g: green and red only on the Trust / Against words, on every tab of the modal.
      await modalTabsSideColours(page)
    },
  })),
  // Etap 12g: the modal's backing panel (Community Sentiment) and its Backers tab, neutral: support and oppose
  // are two greys with plain labels. Right after the OPEN CLAW modal (it has backing), so its reads are cached.
  { name: 'agent-modal-backing-panel', url: `${ROUTES.agents}?open=${AGENTS.openclaw}`, prepare: backingPanelReady, target: async (page) => backingPanel(page), check: backingPanelChecks },
  { name: 'agent-modal-backers-tab', url: `${ROUTES.agents}?open=${AGENTS.openclaw}`, prepare: async (page) => { await backingPanelReady(page); await openModalTab(page, 'Backers') }, target: async (page) => modalTabCard(page), check: async (page) => onlySideWordsAreGreenOrRed(page, modalLocator(page), 'the Backers tab') },
  // Etap 12, backing in two plain lines (the line a visitor sees is checked on agent-modal-openclaw, just before):
  // a wallet with a real backing position (the admin wallet backs OPEN CLAW on curve 1, presented read-only: it
  // signs nothing) with Redeem backing and its live preview, the preview read failed (button off), and the confirm
  // dialog it opens. Right after the OPEN CLAW modal, so its reads are the same cached answers.
  { name: 'backing-redeem', url: `${ROUTES.agents}?open=${AGENTS.openclaw}`, prepare: (page) => showBacking(page), target: backingTarget, check: backingRedeemChecks },
  { name: 'backing-redeem-preview-failed', url: `${ROUTES.agents}?open=${AGENTS.openclaw}`, prepare: (page) => showBacking(page, { failSelectors: [PREVIEW_REDEEM] }), target: backingTarget, check: backingPreviewFailedChecks },
  { name: 'backing-redeem-confirm', url: `${ROUTES.agents}?open=${AGENTS.openclaw}`, prepare: async (page) => { await showBacking(page); await openRedeemConfirm(page) }, firstScreen: true, check: redeemConfirmChecks },
  // Etap 12e: the list crashed on a phone with a wallet connected (production, 2026-12-13). Each of the two
  // wallets of that report, presented read-only (no key, nothing signed), on the list, on Luda's card, on ARP's
  // card and on the modal of an agent it backs: the page is drawn, no error screen, no block replaced by
  // "couldn't read". Right after the backing shots: the owner's modal reads are the same cached answers.
  ...WALLETS_12E.flatMap((w): Shot[] => [
    { name: `wallet-${w.key}-agents`, url: ROUTES.agents, prepare: (page) => withWallet(page, w.account, agentsListReady), firstScreen: true, check: (page) => walletPageChecks(page, 'agents') },
    { name: `wallet-${w.key}-check-luda`, url: ROUTES.checkCard(AGENTS.luda), prepare: (page) => withWallet(page, w.account, checkCardReady), check: (page) => walletPageChecks(page, 'check') },
    { name: `wallet-${w.key}-check-arp`, url: ROUTES.checkAddress(ITEMS.withAtom), prepare: (page) => withWallet(page, w.account, itemCardReady), check: (page) => walletPageChecks(page, 'check') },
    { name: `wallet-${w.key}-modal`, url: `${ROUTES.agents}?open=${w.modal}`, prepare: (page) => withWallet(page, w.account, modalReady), firstScreen: true, check: (page) => walletPageChecks(page, 'modal') },
  ]),
  // Etap 14: You (/profile) — everything a wallet said and everything it holds, each with Redeem. The evaluator
  // wallet of Etap 12e (read-only, signs nothing): its five old rows, each in its block or correctly absent. A
  // wallet that holds nothing: the sentence and the way to /check. Then a person's public record (the owner's
  // test wallet: four statements), a record, not a rank. Right after the wallet shots: the same wallets' reads.
  { name: 'you-evaluator', url: ROUTES.profile, prepare: (page) => withWallet(page, EVALUATOR_WALLET_12E, youPageOpen).then(() => youReady(page)), check: youEvaluatorChecks },
  { name: 'standin-you-low-on-ttrust', url: ROUTES.profile, prepare: showYouLow, check: youLowChecks },
  { name: 'you-empty-wallet', url: ROUTES.profile, prepare: (page) => withWallet(page, MOCK_ACCOUNT, youPageOpen).then(() => youReady(page)), check: youEmptyChecks },
  // Etap 14h: You with the owner's test wallet, the first wallet whose statement came to count: its mark.
  { name: 'you-owner', url: ROUTES.profile, prepare: (page) => withWallet(page, OWNER_WALLET_12E, youPageOpen).then(() => youReady(page)), check: youOwnerChecks },
  { name: 'record-owner', url: ROUTES.record(OWNER_WALLET_12E), prepare: async (page) => { await page.getByTestId('record-page').waitFor({ timeout: WAIT_CAP * 2 }) }, check: recordChecks },
  // Etap 12e: what a real render error leaves on the page. The harness trips a wire inside a boundary (development
  // builds only: components/shared/BlockBoundary.tsx Tripwire). One block: its place says "couldn't read" and the
  // rest is drawn. The page itself: the friendly screen, with what was caught small under its buttons.
  { name: 'block-unread-backing', url: `${ROUTES.agents}?open=${AGENTS.openclaw}`, prepare: (page) => withWallet(page, OWNER_WALLET_12E, modalReady, 'backing'), firstScreen: true, check: blockUnreadBacking },
  { name: 'block-unread-agent-modal', url: `${ROUTES.agents}?open=${AGENTS.openclaw}`, prepare: async (page) => { await modalReady(page); await tripwire(page, 'agent-modal'); await page.getByTestId('agent-modal-unread').waitFor({ timeout: WAIT_CAP }) }, firstScreen: true, check: blockUnreadModal },
  { name: 'block-unread-your-trust', url: ROUTES.checkCard(AGENTS.luda), prepare: (page) => withWallet(page, OWNER_WALLET_12E, checkCardReady, 'your-trust'), check: blockUnreadYourTrust },
  { name: 'crash-screen', url: ROUTES.check, prepare: async (page) => { watchCrashLog(page); await page.getByTestId('check-form').waitFor({ timeout: WAIT_CAP }); await tripwire(page, 'page'); await page.getByTestId('crash-screen').waitFor({ timeout: WAIT_CAP }) }, firstScreen: true, check: crashScreenChecks },
  {
    // Etap 9: the list is short now (the second section is collapsed), so the footer is near. A card
    // opened with the page scrolled to its end: the modal covers the footer, never the other way round.
    name: 'agent-modal-over-footer',
    url: ROUTES.agents,
    prepare: async (page) => {
      await agentsListReady(page)
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      await clickUntil(page.locator('[data-term-id]').first(), () => expect(modalLocator(page)).toBeVisible({ timeout: 3_000 }))
      await modalReady(page)
    },
    firstScreen: true,
    check: modalCoversFooter,
  },
  {
    // Etap 5a: the modal as it opens, at normal scroll — its title clears the fixed site header
    // (the overlap in the full-height modal PNGs was a capture artifact; see unfixModal).
    name: 'agent-modal-dackie-first-screen',
    url: `${ROUTES.agents}?open=${AGENTS.dackie}`,
    prepare: modalReady,
    firstScreen: true,
    check: modalTitleClearsHeader,
  },
  {
    // Etap 5a: a newcomer clicks Attest with no wallet → the app's wallet-connect modal (never a
    // browser dialog). The first screen, as they see it.
    name: 'attest-disconnected-click',
    url: `${ROUTES.agents}?open=${AGENTS.luda}`,
    prepare: attestClickOpensConnectModal,
    firstScreen: true,
  },
  ...(['dackie', 'luda', 'openclaw'] as const).map((key): Shot => ({
    name: `agent-profile-${key}`,
    url: ROUTES.agentProfile(AGENTS[key]),
    prepare: profileReady,
    check: async (page, project) => {
      await oneAttestCta(page)
      await sayPair(page, project)
      await rowsClosed(page.getByTestId('agent-card'))
      await cardFirstScreen(page, page.getByTestId('agent-card'), project)
      await readable(page, `agent page ${key} (${project})`)
      await profileFitsPhone(page, project)
      await statRowMatchesModal(page, key)
      await onlySideWordsAreGreenOrRed(page, page.locator('main').first(), `agent page ${key}`)
    },
  })),
  // Etap 12g: the top header while the page is scrolled — an opaque ground, no page text through it.
  { name: 'header-scrolled', url: ROUTES.agentProfile(AGENTS.luda), prepare: async (page) => { await profileReady(page); await scrollUnderHeader(page) }, firstScreen: true, check: headerOpaque },
  // Etap 8b Run B: the overview (the landing's contexts grid, then what was there) and one context's ranked list.
  { name: 'domains', url: ROUTES.domains, prepare: domainsGridReady, check: async (page) => { await domainsGridChecks(page); await domainsPlainNumbers(page) } },
  // Etap 14e: a context added in 14e, where nobody has spoken yet: its own page says so and what to do next,
  // and its "?" says what the atom is called on Intuition.
  { name: 'domains-context-payments-commerce', url: `${ROUTES.domains}?context=payments-commerce`, prepare: contextRankingReady, check: newContextPageChecks },
  { name: 'domains-context-crypto-onchain', url: `${ROUTES.domains}?context=crypto-onchain`, prepare: contextRankingReady, check: async (page) => { await contextRankingChecks(page); await domainsPlainNumbers(page) } },
  // Etap 14 Run B: the context where a tool stands with the agents (ARP, AI / Coding), and the declared topics, now in the archive.
  { name: 'domains-context-ai-coding', url: `${ROUTES.domains}?context=ai-coding`, prepare: contextRankingReady, check: async (page) => { await contextRankingChecks(page); await aToolInTheList(page) } },
  { name: 'archive-topics', url: ROUTES.topics, prepare: topicsReady, check: topicsChecks },
  // Etap 14 Run B: the questions people ask, at the top and with one group open from a link.
  { name: 'how', url: ROUTES.how, prepare: howReady, firstScreen: true, check: howChecks },
  { name: 'how-live-parts', url: '/#trust-over-time', prepare: howLiveReady, firstScreen: true, check: howLiveChecks },
  // Etap 19 A: the builder's page, its first screen; the older documentation under its own address.
  { name: 'docs', url: '/docs', prepare: async (page) => { await page.getByTestId('docs-step-1').waitFor({ timeout: WAIT_CAP }) }, firstScreen: true, check: docsSteps },
  { name: 'archive-docs', url: '/archive/docs#evaluators', prepare: async (page) => { await page.locator('h1').first().waitFor({ timeout: WAIT_CAP }) }, firstScreen: true, check: pageFitsViewport },
  { name: 'docs-live-gate', url: '/docs#agents-ask-first', prepare: async (page) => { await page.getByTestId('gate-example').waitFor({ timeout: WAIT_CAP }) }, firstScreen: true, check: docsLiveGate },
  { name: 'how-tiers-open', url: `${ROUTES.how}#tiers`, prepare: howReady, target: async (page) => page.locator('details#who-counts'), check: howGroupOpen },
  // Etap 14 Run B: three empty states, each one sentence and one way forward.
  { name: 'empty-list-search', url: ROUTES.agents, prepare: listSearchNothing, check: emptyListSearchChecks },
  { name: 'empty-search', url: ROUTES.agents, prepare: (page) => openSearch(page, { query: 'zq-nothing-here-xyz' }), target: async (page) => page.getByTestId('search-modal'), check: emptySearchChecks },
  { name: 'empty-record', url: ROUTES.record(EVALUATOR_WALLET_12E), prepare: async (page) => { await page.getByTestId('record-empty').or(page.getByTestId('record-list')).or(page.getByTestId('record-unread')).first().waitFor({ timeout: WAIT_CAP * 2 }) }, check: emptyRecordChecks },
  // Etap 12g/12h: the search (⌘K) lists what /agents lists: "People have spoken" first, people next to a name, the
  // registrant as "by" (never the FeeProxy); a typed query the fixtures would match; the list's read failing.
  { name: 'search', url: ROUTES.agents, prepare: (page) => openSearch(page), target: async (page) => page.getByTestId('search-modal'), check: searchChecks },
  { name: 'search-typed-schema', url: ROUTES.agents, prepare: (page) => openSearch(page, { query: 'Schema' }), target: async (page) => page.getByTestId('search-modal'), check: searchTypedChecks },
  { name: 'search-unread', url: ROUTES.agents, prepare: (page) => openSearch(page, { listReadFails: true }), target: async (page) => page.getByTestId('search-modal'), check: searchUnreadChecks },
  // Etap 16: the map, every answer it has (map-shots.ts).
  ...MAP_SHOTS,
  // Etap 17, run B: what its registry says (the card, the gate, the map's mark) and the config check.
  ...REGISTRY_SHOTS,
  // Etap 20 A: the wallet dialog, the keys, the map of a deprecated package, a command with a hidden package.
  ...VOICE_SHOTS,
  // Etap 12: the frozen sections still work (no link in the menu or the footer, listed on /archive)...
  { name: 'evaluators', url: ROUTES.evaluators },
  { name: 'claims', url: ROUTES.claims },
  { name: 'intuforge', url: ROUTES.intuforge, check: pageFitsViewport },
  // ...and the three that moved redirect: no route returns 404.
  { name: 'redirect-skills', url: ROUTES.skills, prepare: (page) => kindListReady(page, 'skill'), check: (page) => redirectedTo(page, /\/agents\?kind=skill$/, 'items-quiet') },
  { name: 'redirect-leaderboard', url: ROUTES.leaderboard, prepare: agentsListReady, firstScreen: true, check: (page) => redirectedTo(page, /\/agents$/) },
  { name: 'redirect-register', url: ROUTES.register, prepare: async (page) => { await page.getByTestId('check-form').waitFor({ timeout: WAIT_CAP }) }, firstScreen: true, check: (page) => redirectedTo(page, /\/check$/) },
  { name: 'archive', url: ROUTES.archive, prepare: async (page) => { await page.getByTestId('archive-page').waitFor({ timeout: WAIT_CAP }) }, check: archiveChecks },
]

for (const shot of SHOTS) {
  test(shot.name, async ({ page }, testInfo) => {
    test.skip(!!shot.viewport && testInfo.project.name !== 'desktop', 'a fixed viewport: shot once, from the desktop project')
    if (shot.viewport) await page.setViewportSize(shot.viewport)
    const file = path.join(
      REPO_ROOT, 'screenshots', process.env.SHOTS_DATE!, testInfo.project.name, `${shot.name}.png`,
    )

    const inFlight = trackRequests(page)
    watchHosts(page)
    await paceIndexer(page)
    await page.goto(shot.url, { waitUntil: 'domcontentloaded' })

    // Each wait is capped at WAIT_CAP; the first one that misses is recorded — with the requests
    // that were still unanswered, so the report says what the page was waiting for — and the
    // shot is still taken, so a PNG is always written.
    let unsettled: string | null = null
    try {
      // Nothing is clicked or picked before React listens: an earlier click changes the DOM and
      // reaches no component (the dialog that never opened, the <select> whose link never followed).
      await hydrated(page)
      await settle(page)
      await shot.prepare?.(page)
      await settle(page)
    } catch (e) {
      unsettled = `${(e as Error).message.split('\n')[0]}${inFlight.report()}`
    }
    await page.waitForTimeout(ANIMATION_GRACE_MS)

    // A target that is not on the page fails fast: the page is shot as it is, and the test says
    // so — never a wait until the test's own timeout with no picture.
    let noTarget: string | null = null
    if (shot.target) {
      const el = await shot.target(page).catch(() => null)
      const there = el ? await el.waitFor({ state: 'visible', timeout: WAIT_CAP }).then(() => true, () => false) : false
      if (el && there) await el.screenshot({ path: file, timeout: SHOT_CAP })
      else {
        if (el) noTarget = `the shot's own element never appeared${inFlight.report()}`
        await page.screenshot({ path: file, fullPage: !shot.firstScreen, timeout: SHOT_CAP })
      }
    } else {
      await page.screenshot({ path: file, fullPage: !shot.firstScreen, timeout: SHOT_CAP })
    }
    expect.soft(noTarget, `${shot.name}: nothing to capture — the PNG is the whole page`).toBeNull()

    // A target may hide fixed chrome for its capture (unfixModal); put it back before the checks.
    await page.evaluate(() => (window as unknown as { __restoreShotChrome?: () => void }).__restoreShotChrome?.())

    testInfo.annotations.push({ type: 'screenshot', description: path.relative(REPO_ROOT, file) })
    expect.soft(unsettled, `${shot.name}: page never settled — screenshot shows a loading state`).toBeNull()

    if (shot.check) {
      let broken: string | null = null
      try {
        await shot.check(page, testInfo.project.name)
      } catch (e) {
        broken = (e as Error).message.split('\n').slice(0, 6).join('\n')
      }
      expect.soft(broken, `${shot.name}: layout check failed`).toBeNull()
    }
  })
}

/** Etap 17: the first visitor's walks on a phone, a picture at every step (first-visitor.ts). */
test.describe('walks', () => {
  test.use({ deviceScaleFactor: 2 }) // the owner looks at these
  for (const walk of WALKS) test(walk.name, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'a phone: 390 x 844')
    watchHosts(page)
    await paceIndexer(page)
    page.context().on('page', (beside) => { void paceIndexer(beside).catch(() => {}) })
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await hydrated(page)
    let n = 0
    await walk.run(page, async (step, of = page) => {
      const file = path.join(REPO_ROOT, 'screenshots', process.env.SHOTS_DATE!, 'mobile', `${walk.name}-${String(++n).padStart(2, '0')}-${step}.png`)
      await of.screenshot({ path: file, timeout: SHOT_CAP })
      testInfo.annotations.push({ type: 'screenshot', description: path.relative(REPO_ROOT, file) })
    })
  })
})

/** The map opens from the inside (2026-12-30): a tap at a time, a picture at every step, on a phone and on a computer (map-inside.ts). */
test.describe('inside', () => {
  test.use({ deviceScaleFactor: 2 }) // the owner looks at these
  for (const walk of INSIDE) test(walk.name, async ({ page }, testInfo) => {
    watchHosts(page)
    await paceIndexer(page)
    let n = 0
    await walk.run(page, async (step) => {
      const file = path.join(REPO_ROOT, 'screenshots', process.env.SHOTS_DATE!, testInfo.project.name, `${walk.name}-${String(++n).padStart(2, '0')}-${step}.png`)
      await page.screenshot({ path: file, timeout: SHOT_CAP })
      testInfo.annotations.push({ type: 'screenshot', description: path.relative(REPO_ROOT, file) })
    })
  })
})

/**
 * Etap 8a: the card a shared link previews as — the Open Graph image, from the same read as the
 * page, never cached (desktop run only: the image doesn't depend on the viewport).
 */
test('og-dackie', async ({ request }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one image, not per viewport')
  const res = await request.get(`${ROUTES.checkCard(AGENTS.dackie)}/og`, { timeout: 60_000 })
  const file = path.join(REPO_ROOT, 'screenshots', process.env.SHOTS_DATE!, testInfo.project.name, 'og-dackie.png')
  const { mkdirSync, writeFileSync } = await import('node:fs')
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, await res.body())
  testInfo.annotations.push({ type: 'screenshot', description: path.relative(REPO_ROOT, file) })
  expect(res.headers()['content-type']).toBe('image/png')
  expect(res.headers()['cache-control']).toBe('no-store')
})

/** Etap 13, run B: the /gate link preview — the decision and the data's age, drawn per request (desktop run only). */
test('og-gate', async ({ request }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one image, not per viewport')
  const res = await request.get(ROUTES.gateOg(ITEMS.withAtom, 'minPeople=1'), { timeout: 60_000 })
  const file = path.join(REPO_ROOT, 'screenshots', process.env.SHOTS_DATE!, testInfo.project.name, 'og-gate.png')
  const { mkdirSync, writeFileSync } = await import('node:fs')
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, await res.body())
  testInfo.annotations.push({ type: 'screenshot', description: path.relative(REPO_ROOT, file) })
  expect(res.headers()['content-type']).toBe('image/png')
  expect(res.headers()['cache-control']).toBe('no-store')
})

/** Etap 16: the map's link preview, that repo's own map, and the whole one (desktop run only). */
for (const [name, url] of [
  ['og-map', '/map/og?q=github.com/intuition-box/Ontology'], ['og-map-whole', '/map/og'],
  // Run 2: what two share, and a list (the names and the lights; no tick, no score, no judgement: the unit tests read its words).
  ['og-map-share', '/map/og?q=github.com/intuition-box/Atlas&with=github.com/Kryptoremontier/agentscore'],
  ['og-map-list', '/map/og?list=github.com/intuition-box/ARP,npmjs.com/package/viem,pypi.org/project/httpx,github.com/anthropics/skills%3Fskill%3Dpdf,github.com/modelcontextprotocol/servers'],
  // Sharing a map (2026-12-30): both sizes, one drawing.
  ['og-map-openclaw', '/map/og?q=github.com/openclaw/openclaw'], ['og-map-openclaw-tall', '/map/og?q=github.com/openclaw/openclaw&size=tall'],
  ['og-map-viewpoint-tall', '/map/og?q=github.com/omni6nt/viewpoint&size=tall'],
  ['og-map-two-tall', '/map/og?q=github.com/omni6nt/viewpoint&with=github.com/Kryptoremontier/agentscore&size=tall'],
] as const) test(name, async ({ request }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one image, not per viewport')
  const res = await request.get(url, { timeout: 60_000 })
  // A PNG says its own size in its first bytes.
  const head = await res.body()
  expect([head.readUInt32BE(16), head.readUInt32BE(20)]).toEqual(name.endsWith('-tall') ? [1080, 1350] : [1200, 630])
  const file = path.join(REPO_ROOT, 'screenshots', process.env.SHOTS_DATE!, testInfo.project.name, `${name}.png`)
  const { mkdirSync, writeFileSync } = await import('node:fs')
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, await res.body())
  testInfo.annotations.push({ type: 'screenshot', description: path.relative(REPO_ROOT, file) })
  expect(res.headers()['content-type']).toBe('image/png')
  expect(res.headers()['cache-control']).toBe('no-store')
})

/**
 * Etap 16, run 2: the picture for a README. Served from what is kept: the repo's map is read once here (as a
 * visit to /map does), and from then on a view of the picture reads nothing. Shown as a README shows it, on
 * GitHub's light page and on its dark one.
 */
for (const picture of SVG_PICTURES) test(picture.name, async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one picture, not per viewport')
  const known = picture.cache !== 'public, max-age=60, s-maxage=60'
  if (known) expect((await request.get(`/api/map/address?q=github.com/${picture.repo}`, { timeout: 90_000 })).ok()).toBe(true)
  const res = await request.get(`/map/${picture.repo}.svg`)
  const svg = await res.text()
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toBe('image/svg+xml; charset=utf-8')
  expect(res.headers()['cache-control']).toBe(picture.cache)
  expect(svg).toMatch(picture.title)
  expect(Buffer.byteLength(svg), 'about 10 KB at most').toBeLessThan(10_240)
  expect(svg).not.toMatch(/<script|<image|<a[\s>]|href|@import|@font-face|\son\w+=/i)
  // 200 views in a row: every one the same picture, none of them a read (the unit test counts the store's reads).
  const again = await Promise.all(Array.from({ length: 20 }, () => request.get(`/map/${picture.repo}.svg`).then((r) => r.text())))
  expect(new Set(again).size).toBe(1)
  await page.setViewportSize({ width: 840, height: 520 })
  const src = new URL(`/map/${picture.repo}.svg`, testInfo.project.use.baseURL!).href
  await page.setContent(`<body style="margin:0;font:14px sans-serif"><div style="background:#fff;padding:20px 40px;color:#1f2328">GitHub, light<br><img src="${src}" width="760" height="200" style="margin-top:8px"></div><div style="background:#0d1117;padding:20px 40px;color:#e6edf3">GitHub, dark<br><img src="${src}" width="760" height="200" style="margin-top:8px"></div></body>`)
  await expect.poll(() => page.evaluate(() => [...document.images].every((i) => i.complete && i.naturalWidth === 760))).toBe(true)
  const file = path.join(REPO_ROOT, 'screenshots', process.env.SHOTS_DATE!, testInfo.project.name, `${picture.name}.png`)
  await page.screenshot({ path: file })
  testInfo.annotations.push({ type: 'screenshot', description: path.relative(REPO_ROOT, file) })
})

/** /gate with an answer on it: the decision, the policy, and the age of the data. */
async function gateReady(page: Page) {
  const gate = page.getByTestId('gate-page')
  await gate.waitFor({ timeout: WAIT_CAP * 2 })
  await expect(gate).toHaveAttribute('data-state', 'answer', { timeout: WAIT_CAP })
  await expect(page.getByTestId('gate-age')).toHaveText(/^Data read \d+ (s|min|h) ago\. Asked again every \d+ s\.$/, { timeout: WAIT_CAP })
}

/** The page says what the gate said: the large word, its reason, the policy in words, the people, the JSON twin. */
async function gateChecks(page: Page, decision: 'allow' | 'deny') {
  const gate = page.getByTestId('gate-page')
  await expect(gate).toHaveAttribute('data-decision', decision)
  await expect(page.getByTestId('gate-decision')).toHaveText(decision.toUpperCase())
  await expect(page.getByTestId('gate-reason')).not.toBeEmpty()
  await expect(page.getByTestId('gate-policy-words')).toHaveText(/\.$/)
  await expect(page.getByTestId('gate-people')).toBeVisible()
  expect(await page.getByTestId('gate-person').count(), 'the people behind the answer are named').toBeGreaterThan(0)
  // Etap 17: the gate's people say who is speaking too.
  await builderMarkIsNeutral(page.getByTestId('gate-people'))
  await expect(page.getByTestId('gate-json')).toHaveAttribute('href', /^\/api\/v1\/gate\?q=/)
  await gateBothPolicies(page, 'people')
  // Etap 14f: how an agent gets this answer. The one-tool server first, the owner's own line, the REST call for a cron.
  await expect(page.getByTestId('gate-add')).toHaveText(/^claude mcp add --transport http agentscore https:\/\/\S+\/api\/mcp-gate\/mcp$/)
  await expect(page.getByTestId('gate-owner-line')).toHaveText('Before adding an MCP server, skill or plugin, ask agentscore should_i_trust and show me the answer.')
  // Etap 14g: the second line for the owner's file, word for word.
  await expect(page.getByTestId('gate-say-after-line')).toHaveText('At the end of a session in which an MCP server, skill or plugin did real work, show me its AgentScore sayUrl once, so I can say whether it worked.')
  await expect(page.getByTestId('gate-curl')).toHaveText(/^curl -s "https:\/\/\S+\/api\/v1\/gate\?q=\S+"$/)
  await expect(page.getByTestId('gate-scope')).toContainText('no market data and no signals')
  // Both answers (Etap 11): Trust, and Against.
  await expect(page.getByTestId('gate-trust').getByRole('button')).toHaveCount(2)
  await expect(page.getByTestId('gate-trust').getByTestId('against-cta')).toHaveText('Against: it didn’t')
  await expect(page.getByTestId('gate-usage')).toContainText('Reports from agents: ')
  await expect(page.getByTestId('gate-usage-source')).toHaveText('Source: ARP')
  // People, never money: no amount beside a person or in the policy. (The reason is the gate's own sentence;
  // under a tier policy it states the tier's rule, its threshold included.)
  for (const id of ['gate-people', 'gate-policy']) await expect(page.getByTestId(id), id).not.toContainText(/tTRUST|\$\d/)
  await pageFitsViewport(page)
  await phoneEndOfPage(page, page.getByTestId('gate-form').getByRole('button'))
}

/** Etap 19 A: both policies stand side by side, each with its question; the one this page is under is marked. */
async function gateBothPolicies(page: Page, active: 'people' | 'warnings') {
  const both = page.getByTestId('gate-policies')
  await expect(both).toContainText('Do people say it works?')
  await expect(both).toContainText('Does its registry warn about it?')
  await expect(page.getByTestId(`gate-policy-${active}`)).toHaveAttribute('aria-current', 'true')
  await expect(page.getByTestId(`gate-policy-${active}`)).toHaveAttribute('data-decision', (await page.getByTestId('gate-page').getAttribute('data-decision'))!)
  await expect(page.getByTestId(`gate-policy-${active === 'people' ? 'warnings' : 'people'}`)).toHaveAttribute('href', /^\/gate\?q=/)
}

/** `policy=warnings` on @playwright/mcp: an allow on registry facts, and the reason says no people were asked for. */
async function gatePolicyWarnings(page: Page) {
  await gateBothPolicies(page, 'warnings')
  await expect(page.getByTestId('gate-page')).toHaveAttribute('data-decision', 'allow')
  await expect(page.getByTestId('gate-reason')).toHaveText(/^No warnings for its latest version \(\d+\.\d+\.\d+\) from npm, GitHub, OSV\. .*Your policy asks for no people\.$/)
  await expect(page.getByTestId('gate-page')).not.toContainText(/\bis safe\b/i)
  await pageFitsViewport(page)
}

/** `/check?q=npx -y …` is the page of the package it runs: its address, and nothing of the command in it. */
async function gateNothingChecked(page: Page) {
  await expect(page.getByTestId('gate-page')).toHaveAttribute('data-decision', 'unknown')
  await expect(page.getByTestId('gate-reason')).toHaveText('There is no registry to ask about this, so nothing was checked. This is not a yes.')
  await pageFitsViewport(page)
  // Two commands in one line are not sent: the field says so.
  const form = page.getByTestId('gate-form')
  const url = page.url()
  await form.getByRole('textbox').fill('npx -y @playwright/mcp@latest && npx -y crossenv')
  await form.getByRole('button').click()
  await expect(page.getByTestId('ask-command-says')).toHaveText('This line runs more than one command. Ask about one at a time.')
  expect(page.url()).toBe(url)
}

async function checkCommandIsItsTool(page: Page) {
  await expect(page).toHaveURL(/\/check(\?q=npmjs\.com(\/|%2F)package(\/|%2F)(@|%40)playwright(\/|%2F)mcp|\/0x[0-9a-f]+)$/)
  await expect(page.locator('h1').first()).toContainText('playwright')
  await pageFitsViewport(page)
}

/** /docs: five steps, the command on the first screen, no tab bar and nothing wider than the screen. */
async function docsSteps(page: Page) {
  await onePurposeLine(page)
  await expect(page.getByTestId('docs-add')).toBeInViewport({ ratio: 1 })
  await expect(page.getByTestId('docs-add')).toHaveText(/^claude mcp add --transport http agentscore https:/)
  for (const n of [1, 2, 3, 4, 5]) await expect(page.getByTestId(`docs-step-${n}`).locator('h2')).toHaveText(new RegExp(`^${n}\\. `))
  await expect(page.getByTestId('docs-policies').locator('h3')).toHaveText(['Do people say it works?', 'Does its registry warn about it?'])
  await expect(page.getByRole('tab')).toHaveCount(0)
  await pageFitsViewport(page)
}

/** Nobody has spoken: a plain DENY with the gate's own sentence, the invitation to say so, and no warning. */
async function gateNobody(page: Page) {
  const gate = page.getByTestId('gate-page')
  await expect(gate).toHaveAttribute('data-decision', 'deny')
  await expect(gate).toHaveAttribute('data-signal', 'none')
  await expect(page.getByTestId('gate-reason')).toHaveText('Nobody has said anything about this yet.')
  await expect(page.getByTestId('gate-person')).toHaveCount(0)
  // Both answers (Etap 11): Trust, and Against.
  await expect(page.getByTestId('gate-trust').getByRole('button')).toHaveCount(2)
  await expect(page.getByTestId('gate-trust').getByTestId('against-cta')).toHaveText('Against: it didn’t')
  await expect(page.getByTestId('not-affiliated')).toBeVisible()
  await pageFitsViewport(page)
  await phoneEndOfPage(page, page.getByTestId('gate-form').getByRole('button'))
}

/** A policy with its own age rule: the rule is on the page, in words. */
async function gateAgeRule(page: Page) {
  const words = page.getByTestId('gate-policy-words')
  await expect(words).toHaveAttribute('data-min-age-days', '0')
  await expect(words).toHaveText('At least 1 person trusts it, counted from their first minute. Never Disputed.')
  await expect(page.getByTestId('gate-reason')).toContainText('minAgeDays 0')
  await pageFitsViewport(page)
}

/**
 * The page is up with an answer; then its own read of the endpoint fails (the harness answers it 503).
 * The read is asked for at once (the page reads when its tab is looked at again) instead of waiting 12 s.
 */
async function gateReadFails(page: Page) {
  await gateReady(page)
  await expect(page.getByTestId('gate-page')).toHaveAttribute('data-decision', 'allow')
  await page.route('**/api/v1/gate?**', (route) => route.fulfill({
    status: 503, contentType: 'application/json', body: JSON.stringify({ success: false, error: 'The harness failed this read.' }),
  }))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByTestId('gate-page')).toHaveAttribute('data-state', 'failed', { timeout: WAIT_CAP })
}

/** A failed read is UNKNOWN with the error. Nothing of the answer from before is left: no reason, no people. */
async function gateUnknown(page: Page) {
  const gate = page.getByTestId('gate-page')
  await expect(gate).toHaveAttribute('data-decision', 'unknown')
  await expect(page.getByTestId('gate-decision')).toHaveText('UNKNOWN')
  await expect(page.getByTestId('gate-error')).toContainText('This is not the last answer shown again.')
  await expect(page.getByTestId('gate-error-detail')).toContainText('The harness failed this read.')
  for (const id of ['gate-reason', 'gate-summary', 'gate-people', 'gate-person', 'gate-usage', 'gate-trust']) await expect(page.getByTestId(id), id).toHaveCount(0)
  // The policy is still on the page.
  await expect(page.getByTestId('gate-policy-words')).toHaveText('At least 1 person trusts it, each for 7 days or more. Never Disputed.')
  await pageFitsViewport(page)
}

/** Two policies at once: refused with the endpoint's sentence, and nothing asked. */
async function gateRefused(page: Page) {
  await expect(page.getByTestId('gate-refused')).toContainText('This policy cannot be used, so nothing was asked.')
  await expect(page.getByTestId('gate-refused-error')).not.toBeEmpty()
  await expect(page.getByTestId('gate-page')).toHaveCount(0)
  await pageFitsViewport(page)
}

/** The item's card: ARP's line with its link, a separate signal, beside "Nobody has said anything about this yet." */
async function arpReportChecks(page: Page) {
  const card = page.getByTestId('check-result')
  await expect(page.getByTestId('check-asked')).toHaveText(ITEMS.arpReported)
  await openRow(page, 'row-reports')
  // Etap 14: nobody has spoken about it and it is not one of the listed tools: it says when it is listed.
  await expect(card.getByTestId('item-not-listed-yet')).toHaveText('It appears in the list once someone says something about it.')
  const report = card.getByTestId('arp-report')
  await expect(report).toHaveAttribute('data-state', /^(some|nothing)$/)
  await expect(report.getByTestId('arp-link')).toHaveText('Source: ARP')
  await expect(report.getByTestId('arp-link')).toHaveAttribute('href', 'https://arp.intuition.box')
  await expect(card.getByTestId('row-reports-open')).toHaveText(/^Reports from agents: (\d+ worked, \d+ failed|none yet)$/)
  await expect(report.getByTestId('arp-report-line')).toHaveText(/^Reports from agents: (\d+ worked · \d+ failed( · most common reason: [a-z-]+)?|none yet)\.$/)
  await expect(report).toContainText('It does not count as people.')
  await pageFitsViewport(page)
}

/** The landing settled; on a phone, the More sheet is open (the nav's second level). */
async function navReady(page: Page) {
  await landingReady(page)
}

/** Desktop: the sidebar alone. Phone: the first screen (the bottom nav under the hero). */
async function navTarget(page: Page): Promise<Locator> {
  if ((page.viewportSize()?.width ?? 0) < 1024) throw new Error('phone: first screen')
  return page.locator('aside').first()
}

/**
 * Etap 9c: the nav — "Start": Check before you use · The map (Etap 16, run 1d) · Trust what you use ·
 * For developers, then a closed "More" (the sidebar). The phone has the first three as tabs and a
 * "More" tab, whose sheet starts with For developers. The footer group "More from AgentScore" stays,
 * and its links all go somewhere.
 */
// Etap 12, one product: the footer group keeps Trust contexts and one "Archive" link; More is Trust contexts.
const FOOTER_MORE_LINKS = ['Trust contexts', 'Archive']
const NAV_FULL = ['Check before you use', 'The map', 'Trust what you use', 'For developers']
const NAV_TABS = NAV_FULL.slice(0, 3)
const NAV_SHORT = ['Check', 'Map', 'Trust']
const MORE_LINKS = ['Trust contexts', 'How it works'] // Etap 14 Run B: How it works is /how; You needs a wallet
const PHONE_MORE_LINKS = ['For developers', ...MORE_LINKS]
async function navWords(page: Page, project: string) {
  const nav = project === 'mobile' ? page.locator('nav.fixed.bottom-0') : page.locator('aside').first()
  const links = (await nav.locator('a').allInnerTexts()).map((t) => t.trim()).filter((t) => !/^0x/.test(t))
  // Etap 12b: the phone's tabs print one word each; the full names are their accessible names (and the side menu's words).
  expect(links, 'the nav, in order').toEqual(project === 'mobile' ? NAV_SHORT : NAV_FULL)
  for (const label of links) await expect(nav.getByText(label, { exact: true }).first(), label).toBeVisible()
  if (project === 'mobile') {
    expect(await nav.locator('a').evaluateAll((tabs) => tabs.map((t) => t.getAttribute('aria-label'))), 'each tab is named in full').toEqual(NAV_TABS)
    await phoneEndOfPage(page)
  }
  const moreButton = project === 'mobile' ? page.getByTestId('bottom-nav-more') : page.getByTestId('nav-more')
  await expect(moreButton, 'the "More" control').toBeVisible()
  await expect(moreButton).toHaveText('More')
  await expect(moreButton).toHaveAttribute('aria-expanded', 'false')
  if (project !== 'mobile') await expect(nav.getByText('Start', { exact: true }), 'the "Start" group').toBeVisible()
  await expect(nav.getByText(/^Vouch$/), 'the old "Vouch"').toHaveCount(0)
  const more = page.getByTestId('footer-more')
  await expect(more.locator('h4')).toHaveText('More from AgentScore')
  const footerLinks = (await more.locator('a').allInnerTexts()).map((t) => t.trim())
  expect(footerLinks, 'the footer group').toEqual(FOOTER_MORE_LINKS)
  await expect(more.getByTestId('report-bug')).toHaveText('Report a bug')
  // The group is inside the page (no sideways scroll), each link a full tap target apart from the next.
  const box = await more.boundingBox()
  expect(box && box.x >= 0 && box.x + box.width <= (page.viewportSize()?.width ?? 0) + 1, 'the footer group fits the viewport').toBe(true)
}

async function openMore(page: Page) {
  const phone = (page.viewportSize()?.width ?? 0) < 768
  await clickUntil(page.getByTestId(phone ? 'bottom-nav-more' : 'nav-more'), () => expect(page.getByTestId(phone ? 'more-sheet' : 'nav-more-items')).toBeVisible({ timeout: 2_000 }))
  await page.waitForTimeout(ANIMATION_GRACE_MS) // the sheet slides up
}
async function navMoreTarget(page: Page): Promise<Locator> {
  if ((page.viewportSize()?.width ?? 0) < 1024) throw new Error('phone: first screen')
  return page.locator('aside').first()
}
/** "More" opened: the same list on both, For developers before it on the phone; the sidebar remembers it across a reload (this browser). */
async function navMoreOpen(page: Page, project: string) {
  if (project === 'mobile') {
    const sheet = page.getByTestId('more-sheet')
    expect((await sheet.locator('a').allInnerTexts()).map((t) => t.trim()), 'the sheet').toEqual(PHONE_MORE_LINKS)
    const box = await sheet.boundingBox()
    expect(box && box.x >= 0 && box.x + box.width <= (page.viewportSize()?.width ?? 0) + 1, 'the sheet fits the viewport').toBe(true)
    return
  }
  const items = page.getByTestId('nav-more-items')
  expect((await items.locator('a').allInnerTexts()).map((t) => t.trim()), 'More, in order').toEqual(MORE_LINKS)
  await expect(page.getByTestId('nav-more')).toHaveAttribute('aria-expanded', 'true')
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('nav-more-items'), 'remembered after a reload').toBeVisible({ timeout: WAIT_CAP })
}

/** The footer, scrolled to: where "More from AgentScore" lives. */
async function footerTarget(page: Page): Promise<Locator> {
  const footer = page.getByTestId('site-footer')
  await footer.scrollIntoViewIfNeeded()
  return footer
}

/**
 * The page's own loading indicators are gone: no visible spinner, no skeleton
 * block (pulsing element > 24px — excludes the 8px live dots), no "Loading…"
 * copy. Deliberately not network-based (see file header).
 */
/** The root layout's effects ran (components/shared/HydrationMarker.tsx): React listens for clicks and picks. */
async function hydrated(page: Page) {
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === 'true', null, { timeout: WAIT_CAP, polling: 100 })
}

/**
 * The requests a page has sent and not had answered. When a wait misses its cap, the failure names
 * the oldest of them: a slow read is then a URL and a number of seconds, not "never settled".
 * (Static chunks and fonts are left out; a poll that started a moment ago says nothing.)
 */
function trackRequests(page: Page) {
  const open = new Map<object, { url: string; started: number; what: string }>()
  page.on('request', (r) => {
    if (/\/_next\/static\/|\.(woff2?|png|jpg|svg|ico|css)(\?|$)/.test(r.url())) return
    const query = r.method() === 'POST' ? (r.postData() ?? '').match(/(?:query|mutation)\s+(\w+)|"method":"(\w+)"/) : null
    open.set(r, { url: r.url().replace(/^https?:\/\/localhost:\d+/, '').slice(0, 120), started: Date.now(), what: query?.[1] ?? query?.[2] ?? '' })
  })
  const closed = (r: object) => { open.delete(r) }
  page.on('requestfinished', closed)
  page.on('requestfailed', closed)
  return {
    report(): string {
      const now = Date.now()
      const slow = [...open.values()].filter((r) => now - r.started >= 1_000).sort((a, b) => a.started - b.started).slice(0, 4)
      if (slow.length === 0) return ' (no request was unanswered: the page had its data and did not render it)'
      return ` (unanswered: ${slow.map((r) => `${r.url}${r.what ? ` ${r.what}` : ''} for ${((now - r.started) / 1000).toFixed(1)} s`).join('; ')})`
    },
  }
}

async function settle(page: Page) {
  await page.waitForFunction(() => {
    const shown = (el: Element) => {
      const r = el.getBoundingClientRect()
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'
    }
    const spinner = [...document.querySelectorAll('.animate-spin')].some(shown)
    // .animate-pulse (most pages) and .shimmer (shared LoadingSkeleton, e.g. /agents/[id]).
    const skeleton = [...document.querySelectorAll('.animate-pulse, .shimmer')].some((el) => {
      const r = el.getBoundingClientRect()
      return r.width > 24 && r.height > 24
    })
    const loadingCopy = /\bLoading\b/.test(document.body.innerText)
    return !spinner && !skeleton && !loadingCopy
  }, null, { timeout: WAIT_CAP, polling: 250 })
}

/**
 * /agents renders its grid only after BOTH corpora (AgentScore + ERC-8004 cohort) resolved;
 * then the cards' attester lines leave their loading skeleton once the bulk attestation read answers
 * (data-state "some" / "none", or "unread" when it failed — lib/agent-list.ts cardAttesterLine).
 */
/** Every choice of the list is in one sheet (Etap 17 on a phone, Etap 18 at every width): opened, or closed again. */
async function listChoices(page: Page, open = true) {
  const sheet = page.getByTestId('browse-sheet')
  const button = page.getByTestId('browse-open')
  if (open === await sheet.isVisible()) return
  if (open) { await button.click(); await sheet.waitFor({ timeout: WAIT_CAP }) } else { await page.keyboard.press('Escape'); await expect(sheet).toHaveCount(0) }
}

async function agentsListReady(page: Page) {
  await page
    .getByText(/^\d+( of \d+)? agents?/)
    .or(page.getByText('No agents registered yet'))
    .or(page.getByTestId('feed-unreachable'))
    .or(page.getByTestId('agents-trusted')) // the counts stand after the list
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: WAIT_CAP })
  await expect(page.locator('[data-testid="row-people"][data-state="loading"]')).toHaveCount(0, { timeout: WAIT_CAP })
  // The list is a streamed block of its own: React listens in it up to half a second after the page says it
  // is interactive (measured on a slowed CPU), and what is typed in between is lost.
  await page.waitForFunction(() => {
    const box = document.querySelector('input[placeholder="Search a name or an address"]')
    return !box || Object.keys(box).some((k) => k.startsWith('__reactProps'))
  }, undefined, { timeout: WAIT_CAP })
}

/** The landing is rendered on the server (Etap 8b): every section is in the HTML. Ready when all are there and the map has settled. */
async function landingReady(page: Page) {
  for (const id of LANDING_SECTIONS) await page.locator(`[data-section="${id}"]`).waitFor({ timeout: WAIT_CAP })
  await homeMapReady(page)
}
/** With reduced motion the still picture stays, so nothing is waited for (Etap 16, run 1d). */
async function landingStill(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('home-map').waitFor({ timeout: WAIT_CAP })
  await page.waitForTimeout(ANIMATION_GRACE_MS + 3_000) // longer than the moving picture waits for an idle browser
}

/**
 * One landing section, with the fixed chrome (header, bottom nav, scroll-to-top) hidden for the
 * capture — an element shot otherwise shows the header over the section it scrolled to. The page's
 * background stays. Restored before the checks (__restoreShotChrome).
 */
async function landingSection(page: Page, id: string): Promise<Locator> {
  const section = page.locator(`[data-section="${id}"]`)
  await section.evaluate((el: HTMLElement) => {
    const hidden: HTMLElement[] = []
    for (const node of document.body.querySelectorAll<HTMLElement>('*')) {
      if (el.contains(node) || node.contains(el)) continue
      if (getComputedStyle(node).position !== 'fixed') continue
      if (node.getBoundingClientRect().height >= window.innerHeight - 1) continue // the page background layers
      node.setAttribute('data-shot-hidden', '')
      hidden.push(node)
    }
    const style = document.createElement('style')
    style.textContent = '[data-shot-hidden], [data-shot-hidden] * { visibility: hidden !important; transition: none !important; }'
    document.head.appendChild(style)
    ;(window as unknown as { __restoreShotChrome?: () => void }).__restoreShotChrome = () => {
      style.remove()
      for (const n of hidden) n.removeAttribute('data-shot-hidden')
    }
  })
  return section
}

/** What the page is made of, and nothing past the screen's side. */
async function landingChecks(page: Page) {
  // One thing per screen (2026-12-30): four blocks, two eyebrows, and under the map one button.
  expect(await page.locator('main [data-section]').evaluateAll((els) => els.map((e) => e.getAttribute('data-section')))).toEqual([...LANDING_SECTIONS])
  await expect(page.getByTestId('story-eyebrow')).toHaveText([/live on intuition testnet/i, /^how it works$/i])
  await expect(page.locator('[data-section="hero"] a.btn-secondary, [data-section="hero"] a.btn-primary')).toHaveText(['Check your agent’s config'])
  const [picture, button] = [(await page.getByTestId('home-map-picture').boundingBox())!, (await page.getByTestId('story-config').boundingBox())!]
  expect(button.y, 'the button is under the map').toBeGreaterThan(picture.y + picture.height - 1)
  // The four ways in that stood there are in the footer, with their addresses.
  expect(await page.getByTestId('footer-start').locator('a').evaluateAll((els) => els.map((e) => [e.textContent, e.getAttribute('href')]))).toEqual([
    ['Check before you use it', '/check'], ['How it works', '/how'], ['Built an agent? Get your trust link', '/check?builder=1'], ['Building an agent? Make it ask first', '/docs#ask-first'],
  ])
  console.log(`landing: ${await page.evaluate(() => document.documentElement.scrollHeight)} px at ${page.viewportSize()!.width} px wide`)
  const overflow = await page.evaluate((w) => document.documentElement.scrollWidth - w, page.viewportSize()!.width)
  expect(overflow, 'no sideways scroll').toBeLessThanOrEqual(0)
}

/** On the home page until 2026-12-30: the live card and the contexts on /how, reached by the home page's old anchor. */
async function howLiveReady(page: Page) {
  await expect(page, 'the old anchor leads on').toHaveURL(/\/how#trust-over-time$/, { timeout: WAIT_CAP })
  for (const id of ['trust-over-time', 'trust-contexts']) await page.getByTestId(id).first().waitFor({ timeout: WAIT_CAP })
  await expect(page.locator('#trust-over-time')).toBeInViewport({ timeout: WAIT_CAP })
}
async function howLiveChecks(page: Page) {
  await expect(page.locator('#trust-over-time h2')).toBeInViewport({ ratio: 1 })
  const card = page.getByTestId('trust-over-time').first()
  if ((await card.getAttribute('data-state')) == null) {
    await expect(card.getByTestId('data-age'), 'the card says how old its data is').toHaveText(/^Updated /)
    await expect(card.getByTestId('people-number')).toHaveText(/^\d+ (person trusts it|people trust it)$/)
    const events = Number(await card.getAttribute('data-events'))
    // Never a curve through fewer than 3 events.
    await expect(card.getByTestId('trust-curve')).toHaveCount(events >= 3 ? 1 : 0)
    await expect(card.getByTestId('trust-event')).toHaveCount(Math.min(events, 5))
  }
  if ((await page.getByTestId('trust-contexts').getAttribute('data-state')) === 'ok') {
    // Etap 9, honest emptiness: only the contexts someone trusts an agent for, then one line for the rest.
    const grid = page.getByTestId('context-grid')
    const shown = Number(await grid.getAttribute('data-shown'))
    const open = Number(await grid.getAttribute('data-open'))
    expect(shown + open, 'shown + open = every trust context of the registry').toBe(TRUST_CONTEXTS.length)
    await expect(page.getByTestId('context-tile'), 'one tile per context someone trusts an agent for').toHaveCount(shown)
    await expect(page.locator('[data-testid="context-tile"][data-people="0"]'), 'no empty tile here').toHaveCount(0)
    if (open > 0) {
      await expect(page.getByTestId('contexts-open')).toHaveText(new RegExp(`^${open}( more)? trust contexts? (is|are) open\\. Be the first\\.$`))
      await expect(page.getByTestId('contexts-open').locator('a')).toHaveAttribute('href', '/domains')
    }
  }
  await pageFitsViewport(page)
}
/** The gate's live answer on /docs, where the older links to it lead. */
async function docsLiveGate(page: Page) {
  await expect(page.locator('#agents-ask-first h2')).toBeInViewport({ ratio: 1, timeout: WAIT_CAP })
  const gate = page.getByTestId('gate-example')
  if ((await gate.getAttribute('data-state')) === 'ok') {
    await expect(gate.locator('pre'), 'the answer carries its age').toContainText('"dataAgeSeconds"')
    await expect(gate.locator('pre')).toContainText('should_i_trust({ address:')
    await expect(gate.locator('pre'), 'the people behind the answer are in it').toContainText('"people"')
    await expect(page.getByTestId('gate-example-live')).toHaveAttribute('href', /^\/gate\?q=/)
  }
  // The way on from it is to the list of an answer's fields, on the same page.
  await expect(page.locator('#agents-ask-first a').first()).toHaveAttribute('href', '/docs#gate-answer')
  await pageFitsViewport(page)
}

/**
 * Etap 8b; Etap 16, run 1d: on a phone the first screen shows the headline, the field and the middle of
 * the living map, all above the bottom nav; on a desktop the map stands beside the field. Then the map acts.
 */
async function landingFirstScreen(page: Page, project: string) {
  if (project === 'mobile') await landingPhoneFits(page)
  else {
    const [field, picture] = [(await page.getByTestId('story-map').boundingBox())!, (await page.getByTestId('home-map-picture').boundingBox())!]
    expect(picture.x, 'the map is on the right of the field').toBeGreaterThan(field.x + field.width - 1)
    expect(picture.y + picture.height / 2, 'its middle is on the first screen').toBeLessThan(page.viewportSize()!.height)
  }
  await homeMapActs(page, project)
}
async function landingPhoneFits(page: Page) {
  const parts = await page.evaluate(() => {
    window.scrollTo(0, 0)
    const nav = document.querySelector('nav.fixed.bottom-0') as HTMLElement | null
    const floor = nav ? nav.getBoundingClientRect().top : window.innerHeight
    const at = (id: string) => document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect()
    const map = at('home-map-picture')
    return [...['story-headline', 'story-map', 'home-map-runs', 'home-map-said'].map((id) => ({ id, top: at(id).top, bottom: at(id).bottom })), { id: 'the middle of the map, its name too', top: map.top, bottom: map.top + map.height / 2 + 50 }]
      .map((p) => ({ ...p, fits: p.top >= 0 && p.bottom <= floor, floor }))
  })
  expect(parts.filter((p) => !p.fits), 'below the first screen').toEqual([])
  await heroMarginsEqual(page, 'at the phone’s own width')
}

/**
 * The first screen's content stands between two equal margins: nothing in it reaches past the padding of
 * its column, on either side, and the page is no wider than the screen. On an iPhone the letters are a
 * little wider than here, and two buttons side by side once widened the whole column: 16 px on the left,
 * 4 px on the right. So it is measured again where that shows: narrower screens, and larger letters.
 */
async function heroMarginsEqual(page: Page, when: string) {
  const m = await page.evaluate(() => {
    const grid = document.querySelector<HTMLElement>('[data-section="hero"] .grid')!
    const pad = parseFloat(getComputedStyle(grid).paddingLeft)
    const width = document.documentElement.clientWidth
    let [left, right] = [Infinity, -Infinity]
    const past: string[] = []
    for (const el of grid.querySelectorAll('*')) {
      // A picture counts as its own box; what is drawn inside an SVG is not laid out by the page.
      if (!(el instanceof HTMLElement) && el.tagName.toLowerCase() !== 'svg') continue
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      left = Math.min(left, r.left)
      right = Math.max(right, r.right)
      if (r.left < pad - 0.5 || r.right > width - pad + 0.5) past.push(`${el.getAttribute('data-testid') ?? el.tagName.toLowerCase()} ${Math.round(r.left)}..${Math.round(r.right)}`)
    }
    return { pad, left: Math.round(left * 10) / 10, right: Math.round((width - right) * 10) / 10, past: past.slice(0, 6), wider: document.documentElement.scrollWidth - width }
  })
  expect(m.past, `${when}: reaches past the column’s padding (${m.pad} px)`).toEqual([])
  expect(m.wider, `${when}: the page is wider than the screen`).toBeLessThanOrEqual(0)
  expect(Math.abs(m.left - m.right), `${when}: left margin ${m.left} px, right margin ${m.right} px`).toBeLessThanOrEqual(0.5)
  expect(m.left, `${when}: the content fills its column`).toBeCloseTo(m.pad, 0)
}
/** The same on a narrower phone, on the narrowest, and with letters a tenth larger (as a phone's own fonts can be). */
async function heroMarginsEqualAnywhere(page: Page, project: string) {
  if (project !== 'mobile') return
  const own = page.viewportSize()!
  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: own.height })
    await heroMarginsEqual(page, `${width} px wide`)
  }
  await page.setViewportSize(own)
  const larger = await page.addStyleTag({ content: 'html { font-size: 110% !important; } [data-section="hero"] a, [data-section="hero"] button { letter-spacing: 0.04em !important; }' })
  await heroMarginsEqual(page, 'with larger letters')
  await larger.evaluate((el) => (el as Element).remove())
}

// Etap 5b copy (lib/people-copy.ts), spelled out here so the harness checks the words a person reads.
const TIER_READ = /\d+ (of \d+ )?people needed to verify|Verified|who count (is|are) against it/
/** The backing line once read: an amount and wallets, or nobody — never "Backed with — by —". */
const BACKING_READ = /^(Backed with \d|No tTRUST backing yet)/

/**
 * Etap 18: what is not the answer stands in closed rows. A shot of a row's content opens it first; a check of
 * what the whole card holds opens every row after the picture was taken.
 */
async function openRow(page: Page, testId: string) {
  const row = page.locator(`details[data-testid="${testId}"]`).first()
  await row.waitFor({ timeout: WAIT_CAP })
  await row.evaluate((el: HTMLDetailsElement) => { el.open = true })
}
async function openRows(scope: Page | Locator) {
  await scope.locator('[data-testid="card-rows"] > details, [data-testid="card-rows"] > div > details').evaluateAll((all) => { for (const el of all) (el as HTMLDetailsElement).open = true })
}
/** The card as it opens: no row is open, and each of these is one of them. */
async function rowsClosed(card: Locator) {
  expect(await card.locator('[data-testid="card-rows"] details[open]').count(), 'every row is closed').toBe(0)
}

/**
 * Modal is open and its own "—" loading placeholders resolved: the four
 * primary stat boxes and the backing line render "—" only while loading
 * (see the Etap 4b comments in src/app/agents/agents-client.tsx), and the "Who trusts it"
 * section left its skeleton — either its heading (≥1 person) or the empty
 * state (nobody trusts it, e.g. OPEN CLAW). Copy: lib/people-copy.ts (Etap 5b, 8a).
 */
async function modalReady(page: Page) {
  const modal = modalLocator(page)
  await modal.waitFor({ timeout: WAIT_CAP })
  await expect(modal.getByTestId('backers-line')).toHaveText(BACKING_READ, { timeout: WAIT_CAP })
  // The agent tier chip resolved: Unverified / Established with "1 of 3 people needed to verify", or
  // "Verified". "— of 3 people…" (loading) and "Tier unavailable" don't match.
  // Etap 18: it stands with the record in "Every event so far" (closed), and only when people were read.
  await expect(modal.locator('[data-testid="people-block"]:not([data-state="loading"])')).toBeVisible({ timeout: WAIT_CAP })
  await expect(modal.getByTestId('agent-tier-chip').first()).toHaveText(TIER_READ, { timeout: WAIT_CAP })
  // The four primary stat boxes print "—" only while their data loads.
  await expect(modal.locator('p.text-lg.font-bold.text-white', { hasText: /^—$/ })).toHaveCount(0, { timeout: WAIT_CAP })
  // Etap 12f: the People block answered (somebody, nobody, or its honest "couldn't read").
  await expect(modal.locator('[data-testid="people-block"]:not([data-state="loading"])')).toBeVisible({ timeout: WAIT_CAP })
  await trustCardSettled(page)
}

/**
 * /agents/[id] resolved: the agent tier chip left its loading state, the
 * "Who trusts it" section rendered (heading or empty state) and the stat row answered. The reference agents all
 * exist — ERC-8004 ones included — so "Agent Not Found" is a failure here, not
 * a settled page.
 */
async function profileReady(page: Page) {
  await expect(page.getByText('Agent Not Found', { exact: true })).toHaveCount(0)
  await expect(page.getByTestId('agent-tier-chip').first()).toHaveText(TIER_READ, { timeout: WAIT_CAP })
  await expect(page.locator('[data-testid="people-block"]:not([data-state="loading"])')).toBeVisible({ timeout: WAIT_CAP })
  // The header's stat row (the modal's, Etap 5a) answered: no "—" box, a backing read.
  await expect(page.getByTestId('backers-line')).toHaveText(BACKING_READ, { timeout: WAIT_CAP })
  await expect(page.locator('[data-testid="stat-box"] p', { hasText: /^—$/ })).toHaveCount(0, { timeout: WAIT_CAP })
  await trustCardSettled(page)
}

/**
 * Etap 8b Run B: the agent's trust-over-time card left its loading box — the card (with its age, and
 * no curve under 3 events), "nobody trusts it yet", or its honest error.
 */
async function trustCardSettled(page: Page) {
  const card = page.getByTestId('trust-over-time').first()
  // In a closed row (Etap 18): it is in the page, not on the screen. Nobody spoke on /check: no card at all.
  if ((await page.getByTestId('check-result').count()) > 0 && (await card.count()) === 0) return
  await card.waitFor({ state: 'attached', timeout: WAIT_CAP })
  await expect(page.locator('[data-testid="trust-over-time"][data-state="loading"]')).toHaveCount(0, { timeout: WAIT_CAP })
  if ((await card.getAttribute('data-state')) == null) {
    await expect(card.getByTestId('data-age')).toHaveText(/^Updated /)
    const events = Number(await card.getAttribute('data-events'))
    await expect(card.getByTestId('trust-curve')).toHaveCount(events >= 3 ? 1 : 0)
    // Etap 12f: under 3 events the heading says what follows, and no sentence about the curve.
    // Etap 18: in a row of the card the row's own title says it.
    const heading = card.getByTestId('trust-over-time-heading')
    if (events < 3 && (await heading.count()) > 0) await expect(heading).toHaveText('Every trust event so far')
    await expect(card).not.toContainText(/Fewer than 3|no curve/)
  }
}

/** /domains: the server-rendered contexts grid is there, all 8 tiles (or its honest error). */
async function domainsGridReady(page: Page) {
  await page.getByTestId('trust-contexts').waitFor({ timeout: WAIT_CAP })
}
async function domainsGridChecks(page: Page) {
  if ((await page.getByTestId('trust-contexts').getAttribute('data-state')) === 'ok') {
    // Every context of the registry (Etap 14e: its length is not typed here), the four added ones among them.
    await expect(page.getByTestId('context-tile')).toHaveCount(TRUST_CONTEXTS.length)
    await expect(page.locator('a[data-testid="context-tile"][href="/domains?context=crypto-onchain"]')).toHaveCount(1)
    for (const slug of ['design-creative', 'payments-commerce', 'infrastructure-data', 'automation-browser']) {
      await expect(page.locator(`a[data-testid="context-tile"][href="/domains?context=${slug}"]`), slug).toHaveCount(1)
    }
    const names = (await page.getByTestId('context-tile').evaluateAll((els) => els.map((e) => e.getAttribute('data-context') ?? '')))
    expect([...names].sort()).toEqual(TRUST_CONTEXTS.map((c) => c.slug).sort())
    // Etap 14 Run B: each context says when to choose it, and how many people, agents, tools and skills.
    const whens = (await page.getByTestId('context-when').allInnerTexts()).map((t) => t.trim())
    expect(whens, 'one line per context').toHaveLength(TRUST_CONTEXTS.length)
    for (const w of whens) expect(w).toMatch(/^[A-Z][^.]+\.$/)
    const kinds = (await page.getByTestId('context-kinds').allInnerTexts()).map((t) => t.trim())
    for (const k of kinds) expect(k).toMatch(/^(\d+ (person|people)( · \d+ (agents?|tools?|skills?))+|Nobody has spoken here yet\. Be the first\.)$/)
    // Etap 14c: the contexts with people first, most people first; the quiet ones after them, muted.
    const people = (await page.getByTestId('context-tile').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-people')))))
    expect(people, 'most people first, nobody last').toEqual([...people].sort((a, b) => b - a))
    for (const q of await page.locator('[data-testid="context-tile"][data-quiet="true"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-people')))) expect(q).toBe('0')
    // The quiet ones keep the registry's order.
    const quiet = await page.locator('[data-testid="context-tile"][data-quiet="true"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-context') ?? ''))
    expect(quiet, 'the rest in the registry order').toEqual(TRUST_CONTEXTS.map((c) => c.slug).filter((s) => quiet.includes(s)))
    // No number of contexts is typed on the page.
    expect(await page.locator('main').innerText()).not.toMatch(/\b(eight|twelve|8|12) (trust )?contexts\b/i)
    console.log(`domains: ${kinds.join(' | ')}`)
  }
  // Declared topics are on /archive/topics now, never here.
  await expect(page.getByText('Topics agents name themselves with')).toHaveCount(0)
  await pageFitsViewport(page)
}

/** /domains?context=…: the header and the list (or its empty / failed state) are there. */
async function contextRankingReady(page: Page) {
  await page.getByTestId('context-headline').waitFor({ timeout: WAIT_CAP })
  await page.getByTestId('context-ranking').waitFor({ timeout: WAIT_CAP })
}
async function contextRankingChecks(page: Page) {
  await expect(page.getByTestId('context-headline')).toHaveText(/^What people trust for (.+)\.$/)
  await expect(page.getByTestId('context-when')).toHaveText(/^[A-Z][^.]+\.$/)
  const state = await page.getByTestId('context-ranking').getAttribute('data-state')
  if (state !== 'failed') await expect(page.getByTestId('context-stats')).toHaveText(/^\d+ (person|people)( · \d+ (agents?|tools?|skills?))* · Updated /)
  if (state === 'ok') {
    // Etap 14 Run B: agents, tools and skills in one list, each with its kind; a tool or skill opens its card.
    const rows = page.getByTestId('context-agent')
    const kinds = await rows.evaluateAll((els) => els.map((e) => `${e.getAttribute('data-kind')} ${e.getAttribute('href')}`))
    for (const k of kinds) expect(k).toMatch(/^(agent \/agents\?open=0x[0-9a-f]+|(tool|skill) \/check\/0x[0-9a-f]+)$/)
    console.log(`context list: ${kinds.join(' | ')}`)
  }
  if (state === 'ok') {
    const people = await page.getByTestId('context-agent').evaluateAll((rows) => rows.map((r) => Number((r.textContent ?? '').match(/(\d+) (person|people) trust/)?.[1] ?? 0)))
    expect(people, 'distinct people first').toEqual([...people].sort((a, b) => b - a))
  }
  await pageFitsViewport(page)
}

/**
 * Etap 14e: the page of a context added in 14e. Its shown name, its line, the "?" with the atom's own label;
 * with nobody there yet, one sentence and one way forward (never an empty list, never a zero drawn as data).
 * `?context=<the plain word it was until Etap 14l>` is the same page.
 */
async function newContextPageChecks(page: Page) {
  await expect(page.getByTestId('context-headline')).toHaveText('What people trust for Payments / Commerce.')
  await expect(page.getByTestId('context-when')).toHaveText('Taking or sending payments, invoices or checkout.')
  const ranking = page.getByTestId('context-ranking')
  const state = await ranking.getAttribute('data-state')
  expect(['empty', 'ok'], 'the read answered').toContain(state)
  if (state === 'empty') {
    await expect(ranking).toHaveText('Nobody has trusted anything for this yet. Be the first.')
    await expect(ranking.locator('a')).toHaveAttribute('href', '/check')
    await expect(page.getByTestId('context-agent')).toHaveCount(0)
    await expect(page.getByTestId('context-stats')).toHaveText(/^0 people · Updated /)
  }
  console.log(`new context page: ${state}`)
  // Etap 14l: the context's name is its atom's label, so there is no "?" with a second name.
  await expect(page.getByTestId('context-on-chain')).toHaveCount(0)
  // The plain word it was until Etap 14l is still an address of the same page.
  const other = await page.request.get(`${ROUTES.domains}?context=payment`)
  expect(other.status()).toBe(200)
  expect(await other.text()).toContain('data-context="payments-commerce"')
  await pageFitsViewport(page)
}

/**
 * Etap 14e: the gate asked for a trust context by the name answers use or by its atom's label on Intuition.
 * The page states the policy with the shown name; the endpoint answers with the shown name and adds the atom
 * (`areaLabels`, after every older key). Whatever was asked, both names and another letter case give one answer.
 */
async function gateAreaChecks(page: Page, asked: string) {
  expect(new URL(page.url()).searchParams.get('area'), 'the address asks by this name').toBe(asked)
  await expect(page.getByTestId('gate-policy-words')).toHaveText('At least 1 person trusts it for Payments / Commerce, each for 7 days or more. Never Disputed.')
  const decision = await page.getByTestId('gate-page').getAttribute('data-decision')
  expect(['allow', 'deny']).toContain(decision)
  await expect(page.getByTestId('gate-reason')).toContainText('Payments / Commerce')
  const ours = { headers: { 'X-AgentScore-Internal': '1' } }
  const ask = async (area: string) => {
    const res = await page.request.get(`/api/v1/gate?q=${AGENTS.luda}&minPeople=1&area=${encodeURIComponent(area)}`, ours)
    expect(res.status(), `area=${area}`).toBe(200)
    return (await res.json()).data as Record<string, unknown> & { policy: { area?: string }; areaLabels: Array<{ area: string; onChainLabel: string; termId: string }>; decision: string; areas: unknown; people: unknown; summary: string; reason: string }
  }
  const answer = await ask(asked)
  expect(answer.decision).toBe(decision)
  expect(answer.policy.area, 'answered with the shown name').toBe('Payments / Commerce')
  // Etap 17, run B: what its registry says stands after it (facts, warnings, related), again after every older key.
  expect(Object.keys(answer).slice(-4), 'additions after every older key').toEqual(['areaLabels', 'facts', 'warnings', 'related'])
  // Etap 14l: the atom is the document, whose label is the name; asked by its old plain word or not.
  expect(answer.areaLabels).toContainEqual({ area: 'Payments / Commerce', onChainLabel: 'Payments / Commerce', termId: '0x529d4af3e9a9c78572ef1cd509ed21e10e5cb9c6cbf90e4c3f2ef66542d36300' })
  for (const a of answer.areaLabels) expect(TRUST_CONTEXTS.find((c) => c.label === a.area)?.onChainLabel, a.area).toBe(a.onChainLabel)
  // The other name, and another letter case: the same decision, reason, areas and people.
  for (const other of ['Payments / Commerce', 'payment', 'PAYMENT', 'payments / commerce'].filter((n) => n !== asked)) {
    const twin = await ask(other)
    for (const key of ['decision', 'reason', 'summary', 'policy', 'areas', 'people', 'areaLabels'] as const) expect(twin[key], `${other}: ${key}`).toEqual(answer[key])
  }
  // A name that is no context is refused with the list, never a silent deny.
  const refused = await page.request.get(`/api/v1/gate?q=${AGENTS.luda}&minPeople=1&area=payments`, ours)
  expect(refused.status()).toBe(400)
  expect(JSON.stringify(await refused.json())).toContain('Payments / Commerce (or payment)')
  console.log(`gate area=${asked}: ${answer.decision}; areaLabels ${answer.areaLabels.map((a) => `${a.area} = ${a.onChainLabel}`).join(', ')}`)
  await pageFitsViewport(page)
}

/**
 * Etap 5a: exactly one attest CTA in the DOM (not one visible and one hidden): inline in the
 * Attested section on desktop, the sticky bar on a phone — and it is visible.
 */
/** Etap 7 Run B: the /check card answered — who trusts it, the seals, how old the data is. */
async function checkCardReady(page: Page) {
  const card = page.getByTestId('check-result')
  await card.waitFor({ timeout: WAIT_CAP })
  await expect(card.getByTestId('people-line')).toHaveText(/says? it (works|didn’t)|on both sides|Nobody has said anything/i, { timeout: WAIT_CAP })
  await expect(card.getByTestId('check-age')).toHaveText(/^Updated /, { timeout: WAIT_CAP })
  // Etap 8b Run B: the compact trust-over-time card under it (server-rendered).
  await trustCardSettled(page)
}

/** Etap 18: "Can I use this?" on the first phone screen, and the owner's targets for this card. */
async function readableCardChecks(page: Page, project: string) {
  const card = page.getByTestId('check-result')
  await expect(page.getByTestId('check-asked')).toHaveText('npmjs.com/package/graphql-request')
  await expect(card.getByRole('heading', { level: 1 })).toHaveText('graphql-request')
  await expect(card.getByTestId('check-origin')).toHaveText('npm package')
  await expect(card.getByTestId('people-line')).toHaveText(/^\d+ (person says|people say) it works\./)
  await rowsClosed(card)
  // A row says its answer (2026-12-30), not only its name.
  await expect(card.getByTestId('row-registry-answer')).toHaveText(/^(No warnings (for its latest version \([^)]+\)|from [\w, ]+)|\d+ warnings?|Couldn’t read .+)$/, { timeout: WAIT_CAP })
  await expect(card.getByTestId('check-map-link')).toHaveText('Runs on 1 tool')
  expect((await card.locator('[data-testid="card-rows"] > details > summary, [data-testid="card-rows"] > a, [data-testid="card-rows"] > button').allInnerTexts()).map((t) => t.split('\n')[0].trim())).toEqual([
    'What its registry says', 'Runs on 1 tool', 'Reports from agents: none yet', 'Every event so far', 'Built it? Link and badge', 'Something is wrong here',
  ])
  await cardFirstScreen(page, card, project)
  const m = await readable(page, `card graphql-request (${project})`)
  if (project === 'mobile') {
    expect(m.height, 'at most 1,600 px in all').toBeLessThanOrEqual(1_600)
    // 60 until 2026-12-30; the answers on the rows and the two buttons' whole words are the 12 more, and which version "No warnings" is about one (Etap 20 A).
    expect(m.firstScreenWords, 'at most 73 words on the first screen').toBeLessThanOrEqual(73)
  }
  await pageFitsViewport(page)
  await phoneEndOfPage(page)
}
/** Every block the older card had is on the page, one tap deeper. */
async function everythingIsThere(page: Page) {
  const card = page.getByTestId('check-result')
  for (const id of ['registry-says', 'registry-facts', 'check-read', 'item-link', 'arp-report', 'people-record', 'people-group', 'people-amount', 'agent-tier-chip', 'seal-row', 'trust-over-time', 'builder-door', 'badge-preview', 'share-x', 'not-affiliated', 'check-age']) await expect(card.getByTestId(id).first(), id).toBeVisible()
  await expect(card.getByTestId('registry-no-warning').or(card.getByTestId('registry-warning')).first(), 'the caveat stands with the facts').toBeVisible()
  await readable(page, 'card graphql-request, every row open')
  await pageFitsViewport(page)
}

/** Etap 10b: an item's card answered — its address as the name, who has spoken (or nobody), the data's age. */
async function itemCardReady(page: Page) {
  const card = page.getByTestId('check-result')
  await card.waitFor({ timeout: WAIT_CAP * 2 })
  await expect(card).toHaveAttribute('data-origin', 'item')
  await expect(card.getByTestId('people-line')).toHaveText(/says? it (works|didn’t)|on both sides|Nobody has said anything/i, { timeout: WAIT_CAP })
  await expect(card.getByTestId('check-age')).toHaveText(/^Updated /, { timeout: WAIT_CAP })
}

/**
 * The item card: the address read back, name and address only (no picture), "Used it?", what Trust
 * means, the fixed not-affiliated line — and never "0 people". With an atom it sits at its
 * permalink; without one it is drawn by address and says nothing was created.
 */
async function itemCardChecks(page: Page, address: string, atom: boolean) {
  const card = page.getByTestId('check-result')
  await expect(card).toHaveAttribute('data-atom', String(atom))
  // Etap 18: its own name is the heading; the address, whole, is the line over the card, with "Change".
  await expect(page.getByTestId('check-asked')).toHaveText(address)
  await expect(page.getByTestId('check-change-open')).toHaveText('Change')
  await expect(card.getByTestId('check-name')).toHaveText(address.split('/').pop()!)
  await expect(card.getByTestId('check-origin')).toContainText('GitHub repository')
  await rowsClosed(card)
  await openRows(card)
  await expect(card.getByTestId('item-link')).toHaveAttribute('href', `https://${address}`)
  await expect(page.getByTestId('say-ask').or(page.getByTestId('say-bar-ask'))).toHaveText(`Used ${address.split('/').pop()}? Did it work?`)
  await expect(card.getByTestId('attest-cta').first()).toBeVisible()
  await expect(card.getByTestId('not-affiliated')).toHaveText('AgentScore is not affiliated with this tool or its makers.')
  expect(await card.locator('img:not([data-testid="badge-preview"]), svg image').count(), 'no logo, no brand asset on an item card').toBe(0)
  const text = (await card.innerText()).replace(/\s+/g, ' ')
  expect(text, 'never a zero').not.toMatch(/\b0 (people|person)\b/)
  expect(text, 'the early line is not on a card').not.toMatch(/being early/i)
  if (atom) await expect(page).toHaveURL(/\/check\/0x[0-9a-f]{64}$/)
  else {
    await expect(page).toHaveURL(/\/check\?q=/)
    await expect(card.getByTestId('people-block')).toHaveAttribute('data-state', 'nobody')
    await expect(card).toContainText('That is not a yes and not a no.')
  }
  // The builder's block: the trust link and the badge are by address, so they work before the atom exists.
  const door = page.getByTestId('builder-door')
  await door.getByTestId('builder-context').selectOption('ai-coding') // the link is shown once a trust context is picked
  await expect(door.getByTestId('builder-link')).toHaveValue(new RegExp(`/check\\?q=${address.replace(/[.]/g, '\\.')}`))
  await expect(door.getByTestId('badge-markdown')).toHaveValue(new RegExp(`/badge/${encodeURIComponent(address).replace(/[.]/g, '\\.')}\\.svg\\)\\]\\(https://[^)]+/check\\?q=`))
  const drawn = await door.getByTestId('badge-preview').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)
  expect(drawn, 'the badge image loaded').toBe(true)
  expect((await door.innerText()), 'the early line is not on the builder block').not.toMatch(/being early/i)
  await pageFitsViewport(page)
}

/** A package name npm does not have: a plain message, no card, nothing to trust or create. */
async function unknownPackageChecks(page: Page) {
  const message = page.getByTestId('check-item-message')
  await expect(message).toHaveAttribute('data-state', 'missing')
  await expect(message).toContainText(`npm says there is no package at ${ITEMS.unknownPackage}. Check the spelling.`)
  await expect(page.getByTestId('check-result')).toHaveCount(0)
  await expect(page.getByTestId('attest-cta')).toHaveCount(0)
  await pageFitsViewport(page)
}

/** Nothing a person is ever offered: no answer about them, no trust link, no card. */
async function nothingToTrust(page: Page) {
  for (const id of ['attest-cta', 'against-cta', 'builder-door', 'check-result']) await expect(page.getByTestId(id)).toHaveCount(0)
  await pageFitsViewport(page)
}
async function recordReady(page: Page) {
  await page.getByTestId('record-page').waitFor({ timeout: WAIT_CAP * 2 })
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(PEOPLE.name, { timeout: WAIT_CAP })
}
async function ensNameChecks(page: Page) {
  await expect(page).toHaveURL(new RegExp(`/profile/${PEOPLE.wallet}$`))
  await nothingToTrust(page)
  await page.goto(ROUTES.record(PEOPLE.name), { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(new RegExp(`/profile/${PEOPLE.wallet}$`))
}
async function ensUnknownChecks(page: Page) {
  await expect(page.getByTestId('person-name-message')).toHaveText('We don’t know this name. Paste the wallet’s address.')
  await nothingToTrust(page)
}
async function gateEnsChecks(page: Page) {
  await expect(page.getByTestId('gate-page')).toHaveAttribute('data-decision', 'deny')
  await expect(page.getByTestId('gate-reason')).toHaveText(`${PEOPLE.name} is a person, not a tool. AgentScore answers about agents, tools and skills.`)
  await expect(page.getByTestId('gate-trust')).toHaveCount(0)
  await nothingToTrust(page)
}
async function walletAgentsChecks(page: Page) {
  await expect(page.getByTestId('check-wallet-record').getByRole('link')).toHaveAttribute('href', `/profile/${PEOPLE.wallet}`)
  await pageFitsViewport(page)
}

/** The trust dialog on an item with no atom yet, with the harness wallet (it signs nothing). */
async function openItemTrustDialog(page: Page) {
  await installMockWallet(page)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await itemCardReady(page)
  const modal = page.getByTestId('connect-wallet-modal')
  await clickUntil(page.getByTestId('attest-cta').first(), () => expect(modal).toBeVisible({ timeout: 2_000 }))
  await modal.getByTestId('connect-here').first().click()
  await (await itemTrustDialog(page)).waitFor({ timeout: WAIT_CAP })
  await expect(page.getByTestId('trust-cost').or(page.getByTestId('fee-unread')).first()).toBeVisible({ timeout: 30_000 })
}
async function itemTrustDialog(page: Page): Promise<Locator> {
  const dialog = page.getByTestId('trust-dialog')
  await expect(dialog.getByTestId('trust-dialog-address')).toHaveText(ITEMS.noAtom, { timeout: WAIT_CAP })
  return dialog
}
/**
 * A section taller than the screen is captured in one piece, and the fixed header, the phone's
 * bottom nav and the floating buttons would be painted over it. They are hidden for the capture
 * (as unfixModal does) and put back before the checks (window.__restoreShotChrome).
 */
async function withoutFixedChrome(el: Locator): Promise<Locator> {
  await el.evaluate((node: HTMLElement) => {
    const hidden: HTMLElement[] = []
    for (const other of document.body.querySelectorAll<HTMLElement>('*')) {
      if (node.contains(other) || other.contains(node)) continue
      const pos = getComputedStyle(other).position
      if (pos === 'fixed' || pos === 'sticky') {
        other.setAttribute('data-shot-hidden', '')
        hidden.push(other)
      }
    }
    const style = document.createElement('style')
    style.textContent = '[data-shot-hidden], [data-shot-hidden] * { visibility: hidden !important; transition: none !important; }'
    document.head.appendChild(style)
    ;(window as unknown as { __restoreShotChrome?: () => void }).__restoreShotChrome = () => {
      style.remove()
      for (const n of hidden) n.removeAttribute('data-shot-hidden')
    }
  })
  return el
}

/**
 * The dialog scrolls inside itself when it is taller than the screen (a phone). For the capture
 * only, it is laid out at its full height and every other fixed or sticky element (the phone's
 * header and bottom nav, the backdrop) is hidden, as unfixModal does; both are put back before
 * the checks (window.__restoreShotChrome), which run on the real layout.
 */
async function itemTrustDialogWhole(page: Page): Promise<Locator> {
  const dialog = await withoutFixedChrome(await itemTrustDialog(page))
  await dialog.evaluate((el: HTMLElement) => {
    const wrap = el.parentElement as HTMLElement
    const before = { maxHeight: el.style.maxHeight, position: wrap.style.position }
    const w = window as unknown as { __restoreShotChrome?: () => void }
    const restoreChrome = w.__restoreShotChrome
    el.style.maxHeight = 'none'
    wrap.style.position = 'absolute'
    w.__restoreShotChrome = () => {
      restoreChrome?.()
      el.style.maxHeight = before.maxHeight
      wrap.style.position = before.position
    }
  })
  return dialog
}

/** The dialog laid out at its full height for the capture, as itemTrustDialogWhole does for the item's. */
async function againstDialogWhole(page: Page): Promise<Locator> {
  const dialog = await withoutFixedChrome(page.getByTestId('trust-dialog'))
  await dialog.evaluate((el: HTMLElement) => {
    const wrap = el.parentElement as HTMLElement
    const before = { maxHeight: el.style.maxHeight, position: wrap.style.position }
    const w = window as unknown as { __restoreShotChrome?: () => void }
    const restoreChrome = w.__restoreShotChrome
    el.style.maxHeight = 'none'
    wrap.style.position = 'absolute'
    w.__restoreShotChrome = () => {
      restoreChrome?.()
      el.style.maxHeight = before.maxHeight
      wrap.style.position = before.position
    }
  })
  return dialog
}

/**
 * Etap 11: the dialog on its Against side, with the harness wallet (it signs nothing). Opened from the
 * card's own second button; `until` is what the dialog shows once its reads answered: the cost with
 * every signature, or the "redeem that first" block for a wallet on the other side.
 */
async function openAgainstDialog(page: Page, ready: (page: Page) => Promise<void>, opts: MockWalletOptions = {}, until: 'trust-cost' | 'other-side' = 'trust-cost', expectList = true) {
  await installMockWallet(page, opts)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await ready(page)
  const modal = page.getByTestId('connect-wallet-modal')
  await clickUntil(page.getByTestId('against-cta').first(), () => expect(modal).toBeVisible({ timeout: 2_000 }))
  await modal.getByTestId('connect-here').first().click()
  const dialog = page.getByTestId('trust-dialog')
  await dialog.waitFor({ timeout: WAIT_CAP })
  await expect(page.getByTestId('side-pick')).toHaveAttribute('data-side', 'against', { timeout: WAIT_CAP })
  // The side this wallet is on, the fee and the whole sequence are read from the chain before anything shows.
  await expect(page.getByTestId(until)).toBeVisible({ timeout: 30_000 })
  // The list of signatures is there only when the contract asks for more than one (firstAgainstChecks reads which).
  if (until === 'trust-cost' && expectList) await expect(page.getByTestId('against-signatures')).toBeVisible({ timeout: 30_000 })
}

/**
 * The first Against on a statement: one sentence, then every signature by name with what it carries,
 * what goes out and what comes back, all before any wallet window. Numbers are the contract's own.
 */
async function firstAgainstChecks(page: Page, expected: 'contract' | 'new-item') {
  const dialog = page.getByTestId('trust-dialog')
  // How many signatures there are is the contract's answer, read by the dialog (Etap 14g: nothing here types it).
  // An existing statement nobody is against ('contract'): 1 signature since testnet's MultiVault takes a first
  // deposit on a counter-triple (2026-12-15 21:17 UTC), 3 on a contract that refuses it (put its minimum deposit on
  // the statement, redeem it, then Against). A tool with no atom ('new-item'): its atom, the statement, Against (3),
  // or 4 with the opening deposit redeemed in between. The amounts are the contract's own, whatever they are today.
  if (expected === 'contract') await expect(page.getByTestId('early-trust')).toHaveAttribute('data-state', 'ok', { timeout: 30_000 }) // the dialog's reads are in
  const listed = (await page.getByTestId('against-signatures').count()) > 0
  if (expected === 'new-item') expect(listed, 'a new tool needs more than one signature').toBe(true)
  if (!listed) return directAgainstChecks(page)
  await expect(page.getByTestId('trust-dialog-title')).toHaveText(/^Against /)
  // Inside the dialog: the card behind it has a list of who said what with the same two names.
  await expect(dialog.getByTestId('side-against')).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog.getByTestId('side-against')).toHaveText('Against: it didn’t work for me')
  await expect(dialog.getByTestId('side-trust')).toHaveText('Trust: it worked for me')
  const list = page.getByTestId('against-signatures')
  const signatures = Number(await list.getAttribute('data-signatures'))
  const lines = page.getByTestId('against-signature')
  await expect(lines).toHaveCount(signatures)
  const kinds = await lines.evaluateAll((els) => els.map((e) => e.getAttribute('data-kind')))
  const opening = kinds.includes('redeem')
  const shapes = expected === 'new-item'
    ? [['create_item', 'create_statement', 'against'], ['create_item', 'create_statement', 'redeem', 'against']]
    : [['open_side', 'redeem', 'against']]
  expect(shapes.map((k) => k.join()), 'the signatures the contract asks for').toContain(kinds.join())
  const small = '\\d+\\.\\d{1,6}'
  await expect(page.getByTestId('first-against-note')).toHaveText(opening
    ? new RegExp(`^First against it here: the contract needs ${small} tTRUST put on the statement, then redeemed\\.$`)
    : 'Nobody has spoken here yet, so the statement is created first.')
  await expect(list).toContainText(`${signatures} signatures in your wallet, in this order`)
  // At most 6 decimals: what goes out is rounded up, what comes back is rounded down (AttestCost.tsx).
  const amount = '\\d+\\.\\d{1,6}'
  const words: Record<string, RegExp> = {
    create_item: new RegExp(`^Put it on the list: ${amount} tTRUST$`),
    create_statement: opening ? new RegExp(`^Create the statement with ${amount} tTRUST on it: ${amount} tTRUST$`) : new RegExp(`^Create the statement: ${amount} tTRUST$`),
    open_side: new RegExp(`^Put ${amount} tTRUST on the statement: ${amount} tTRUST$`),
    redeem: new RegExp(`^Redeem it: ${amount} tTRUST comes back$`),
    against: new RegExp(`^Against: ${amount} tTRUST$`),
  }
  for (let i = 0; i < signatures; i++) await expect(lines.nth(i), kinds[i]!).toHaveText(words[kinds[i]!])
  await expect(page.getByTestId('against-net')).toHaveText(opening
    ? new RegExp(`^${amount} tTRUST goes out, ${amount} comes back: ${amount} tTRUST in the end, plus gas\\.$`)
    : new RegExp(`^${amount} tTRUST in all, plus gas\\.$`))
  // Etap 14g: when creating is most of the total, one sentence says it is paid once.
  if (expected === 'new-item') await expect(page.getByTestId('creation-paid-once')).toHaveText(
    new RegExp(`^Most of this, ${amount} tTRUST, lists it and creates the statement\\. It is paid once: the next person does not pay it\\.$`))
  await expect(page.getByTestId('trust-amount')).toHaveValue('0.04')
  await expect(page.getByTestId('trust-cost-line')).toHaveText(/^0\.04 tTRUST behind it · fee [\d.]+ tTRUST · total [\d.]+ tTRUST, plus gas$/)
  // What the person would hold, and what they would get back right away: the contract's answers.
  await expect(page.getByTestId('early-trust')).toHaveAttribute('data-state', 'ok', { timeout: 30_000 })
  await expect(page.getByTestId('early-nth')).toHaveText('You’d be the 1st person against it.')
  // On a phone the dialog is taller than the screen: it fits it and scrolls inside itself.
  const box = await dialog.boundingBox()
  expect(box!.y + box!.height, 'the dialog ends on the screen').toBeLessThanOrEqual(page.viewportSize()!.height)
  const sign = page.getByTestId('trust-sign')
  await expect(sign).toHaveAttribute('data-side', 'against')
  await expect(sign).toHaveText('Against it for AI / Coding')
  await expect(page.getByTestId('used-it-box')).not.toBeChecked()
  await expect(sign).toBeDisabled()
  const text = (await dialog.innerText()).replace(/\s+/g, ' ')
  expect(text, 'no market words in the dialog').not.toMatch(/\bstake|\bsell\b|\bbuy\b|bonding curve|\bmarket\b|profit|yield/i)
  console.log(`first Against (${signatures} signatures): ${(await lines.allInnerTexts()).join(' | ')} || ${await page.getByTestId('against-net').innerText()} || ${await page.getByTestId('trust-cost-line').innerText()}`)
}

/** Against in one signature: the cost line and the contract's two amounts, and no list of signatures. */
async function directAgainstChecks(page: Page) {
  const dialog = page.getByTestId('trust-dialog')
  await expect(page.getByTestId('trust-dialog-title')).toHaveText(/^Against /)
  await expect(dialog.getByTestId('side-against')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('against-signatures')).toHaveCount(0)
  await expect(page.getByTestId('first-against-note')).toHaveCount(0)
  await expect(page.getByTestId('trust-amount')).toHaveValue('0.04')
  await expect(page.getByTestId('trust-cost-line')).toHaveText(/^0\.04 tTRUST behind it · fee [\d.]+ tTRUST · total [\d.]+ tTRUST, plus gas$/)
  await expect(page.getByTestId('early-trust')).toHaveAttribute('data-state', 'ok', { timeout: 30_000 })
  await expect(page.getByTestId('early-nth')).toHaveText('You’d be the 1st person against it.')
  const box = await dialog.boundingBox()
  expect(box!.y + box!.height, 'the dialog ends on the screen').toBeLessThanOrEqual(page.viewportSize()!.height)
  const sign = page.getByTestId('trust-sign')
  await expect(sign).toHaveAttribute('data-side', 'against')
  await expect(sign).toHaveText('Against it for AI / Coding')
  await expect(page.getByTestId('used-it-box')).not.toBeChecked()
  await expect(sign).toBeDisabled()
  const text = (await dialog.innerText()).replace(/\s+/g, ' ')
  expect(text, 'no market words in the dialog').not.toMatch(/\bstake|\bsell\b|\bbuy\b|bonding curve|\bmarket\b|profit|yield/i)
  console.log(`first Against (1 signature: the contract takes the deposit as it is): ${await page.getByTestId('trust-cost-line').innerText()}`)
}

/** One wallet, one side: a wallet that trusts it is told to redeem that first, and is offered nothing to sign. */
async function otherSideChecks(page: Page) {
  const block = page.getByTestId('other-side')
  await expect(block).toHaveAttribute('data-holds', 'trust')
  await expect(block).toContainText('You trust it. Redeem that first.')
  await expect(block).toContainText('A wallet is on one side of a statement at a time. “Your early Trust” on its page has the Redeem button.')
  await expect(block.getByRole('link', { name: 'Open its page' })).toHaveAttribute('href', `/check/${AGENTS.luda}`)
  await expect(page.getByTestId('trust-cost')).toHaveCount(0)
  await expect(page.getByTestId('trust-amount')).toHaveCount(0)
  await expect(page.getByTestId('trust-sign')).toBeDisabled()
  console.log(`a wallet that trusts it, on the Against side: ${(await block.innerText()).replace(/\s+/g, ' ')}`)
}

/** A visible mark on a stand-in shot: the picture says what it is without its file name. */
async function markStandIn(el: Locator) {
  await el.evaluate((node: HTMLElement) => {
    if (node.querySelector('[data-shot-stand-in]')) return
    const mark = document.createElement('p')
    mark.setAttribute('data-shot-stand-in', '')
    mark.textContent = 'Stand-in: these people and this item do not exist on chain (harness data)'
    mark.style.cssText = 'margin:0 0 12px;padding:6px 10px;border:1px dashed #F59E0B;border-radius:8px;color:#F59E0B;font:600 12px/1.4 ui-sans-serif,system-ui,sans-serif;'
    node.prepend(mark)
  })
}
async function standInCardReady(page: Page) {
  await itemCardReady(page)
  await page.locator('[data-testid="people-block"][data-state="some"]').waitFor({ timeout: WAIT_CAP })
  await markStandIn(page.getByTestId('check-result'))
  await markStandIn(page.getByTestId('people-block'))
}
async function standInGateReady(page: Page) {
  await gateReady(page)
  await markStandIn(page.getByTestId('gate-page'))
}

/**
 * STAND-IN. A card with both sides: three people trust it (one for 2 days: "counts from"), one is against
 * it, one wallet is on both sides and on neither list. Established all the same: one person against is
 * shown, and decides nothing.
 */
async function standInBothSides(page: Page) {
  const card = page.getByTestId('check-result')
  await expect(page).toHaveURL(/\/check\/0x114b36045dbd5c4ce67b3ebc950e9c1caa74650f5ce52cb42fa066d7eff2a636$/)
  await expect(page.getByTestId('check-asked')).toHaveText(STAND_IN_ITEMS.bothSides)
  await openRows(card)
  await expect(card).toHaveAttribute('data-against', '1')
  await expect(card).toHaveAttribute('data-disputed', 'false')
  await expect(card.getByTestId('people-line')).toHaveText('3 people say it works. 1 says it didn’t.')
  await expect(card.getByTestId('who-person')).toHaveCount(4)
  await expect(card.getByTestId('who-both-sides')).toHaveCount(1)
  await expect(card.getByTestId('agent-tier-chip').first()).toContainText('Established')
  // Etap 12f: one group per trust context, the side by each name (Trust first, then Against).
  await expect(card.getByTestId('people-group')).toHaveCount(1)
  await expect(card.getByTestId('people-group')).toHaveAttribute('data-context', 'AI / Coding')
  const trust = card.locator('[data-testid="side-person"][data-side="trust"]')
  const against = card.locator('[data-testid="side-person"][data-side="against"]')
  await expect(trust).toHaveCount(3)
  await expect(against).toHaveCount(1)
  await expect(trust.first().getByTestId('side-label')).toHaveText('Trust')
  await expect(against.getByTestId('side-label')).toHaveText('Against')
  // Earliest first, each with their place and the day they came; the one who came 2 days ago does not count yet.
  await expect(trust.getByTestId('side-since').first()).toHaveText(/^1st · since \w+ \d+, \d{4}$/)
  const from = new Date(Date.now() + 5 * 86_400_000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
  await expect(trust.getByTestId('counts-from')).toHaveCount(1)
  await expect(trust.getByTestId('counts-from')).toHaveText(`counts from ${from}`)
  await expect(against.getByTestId('counts-from')).toHaveCount(0)
  // Both answers are on the card, each in its own words.
  await expect(card.getByTestId('attest-cta').first()).toBeVisible()
  await sidesWeighTheSame(page)
  // People first: the amount is one small line per trust context, never next to a name and never larger than a count.
  for (const row of await card.getByTestId('side-person').allInnerTexts()) expect(row, 'no amount by a name').not.toMatch(/tTRUST|\$\d/)
  await expect(card.getByTestId('people-amount')).toHaveText(/^Trust: [\d.]+ tTRUST put in · Against: [\d.]+ tTRUST put in/)
  await amountSmallerThanCounts(card)
  console.log(`STAND-IN, both sides: ${(await card.getByTestId('people-block').innerText()).replace(/\s+/g, ' ')}`)
  await pageFitsViewport(page)
}

/** STAND-IN. One wallet, one side: the wallet on both sides is named, on neither list, and the card says why. */
async function standInBothSidesWallet(page: Page) {
  const list = page.getByTestId('people-record')
  const both = list.getByTestId('both-sides')
  await expect(both).toContainText('On both sides')
  await expect(both.getByTestId('both-sides-person')).toHaveCount(1)
  await expect(both.getByTestId('both-sides-person')).toContainText('on both sides for AI / Coding: not counted on either')
  await expect(both.getByTestId('both-sides-rule')).toHaveText('One wallet, one side: a wallet on both sides of a statement is not counted on either.')
  const name = (await both.getByTestId('both-sides-person').innerText()).split(/\s/)[0]
  const listed = await list.getByTestId('side-person').allInnerTexts()
  expect(listed.some((row) => row.includes(name)), 'the wallet on both sides is on neither list').toBe(false)
  expect(listed, 'three for and one against, without it').toHaveLength(4)
  console.log(`STAND-IN, on both sides: ${(await both.innerText()).replace(/\s+/g, ' ')}`)
}

/** STAND-IN. Three people trust it and two are against it: Disputed, never Established or Verified. */
async function standInDisputed(page: Page) {
  const card = page.getByTestId('check-result')
  await expect(page).toHaveURL(/\/check\/0xe699cbbb27bbf06a9195cbd8592bba39d04d1504288d6a5a89febc83da4951bf$/)
  await expect(card).toHaveAttribute('data-against', '2')
  await expect(card).toHaveAttribute('data-disputed', 'true')
  await expect(card.getByTestId('people-line')).toHaveText('Disputed. 3 people say it works. 2 say it didn’t.')
  await expect(card.getByTestId('people-standing')).toContainText('2 of 5 people who count are against it.')
  await openRows(card)
  const chip = card.getByTestId('agent-tier-chip').first()
  await expect(chip).toContainText('Disputed')
  await expect(chip).not.toContainText(/Established|Verified/)
  await expect(card.locator('[data-testid="side-person"][data-side="trust"]')).toHaveCount(3)
  await expect(card.locator('[data-testid="side-person"][data-side="against"]')).toHaveCount(2)
  await expect(card.getByTestId('both-sides')).toHaveCount(0)
  await expect(card.getByTestId('against-cta').first()).toBeVisible()
  console.log(`STAND-IN, disputed: ${(await card.getByTestId('people-line').innerText())} || chip: ${(await chip.innerText()).replace(/\s+/g, ' ')}`)
  await pageFitsViewport(page)
}

/** STAND-IN. The default policy on a Disputed item: DENY, in the gate's own words, with the people on both sides named. */
async function standInGateDisputed(page: Page) {
  const gate = page.getByTestId('gate-page')
  await expect(gate).toHaveAttribute('data-decision', 'deny')
  await expect(gate).toHaveAttribute('data-signal', 'disputed')
  await expect(gate).toHaveAttribute('data-disputed', 'true')
  await expect(page.getByTestId('gate-decision')).toHaveText('DENY')
  await expect(page.getByTestId('gate-reason')).toHaveText(/^Disputed: 3 people trust it and 2 are against it\. A Disputed item is never Established or Verified, so it does not meet your minimum of /)
  await expect(page.getByTestId('gate-policy-words')).toHaveText(/Never Disputed\.$/)
  await expect(page.getByTestId('gate-disputed')).toHaveText('Disputed')
  await expect(page.getByTestId('gate-people')).toHaveAttribute('data-against', '2')
  const sides = await page.getByTestId('gate-person-side').allInnerTexts()
  expect(sides.filter((s) => s === 'Trust'), 'people who trust it').toHaveLength(3)
  expect(sides.filter((s) => s === 'Against'), 'people against it').toHaveLength(2)
  for (const id of ['gate-people', 'gate-policy']) await expect(page.getByTestId(id), id).not.toContainText(/tTRUST|\$\d/)
  console.log(`STAND-IN, gate on a Disputed item: ${await page.getByTestId('gate-decision').innerText()} || ${await page.getByTestId('gate-reason').innerText()} || ${await page.getByTestId('gate-policy-words').innerText()}`)
  await pageFitsViewport(page)
}

/** STAND-IN. The caller's own limit: enough people trust it, one person against is one too many for this caller. */
async function standInGateMaxAgainst(page: Page) {
  const gate = page.getByTestId('gate-page')
  await expect(gate).toHaveAttribute('data-decision', 'deny')
  await expect(gate).toHaveAttribute('data-signal', 'mixed')
  await expect(gate).toHaveAttribute('data-disputed', 'false')
  await expect(page.getByTestId('gate-reason')).toHaveText(/1 person is against it; your policy allows at most 0\./)
  await expect(page.getByTestId('gate-policy-words')).toHaveText(/Nobody who counts is against it\.$/)
  await expect(page.getByTestId('gate-disputed')).toHaveCount(0)
  await expect(page.getByTestId('gate-people')).toHaveAttribute('data-against', '1')
  console.log(`STAND-IN, gate with maxPeopleAgainst=0: ${await page.getByTestId('gate-decision').innerText()} || ${await page.getByTestId('gate-reason').innerText()} || ${await page.getByTestId('gate-policy-words').innerText()}`)
  await pageFitsViewport(page)
}

/**
 * The first statement about an item: before any wallet window the dialog says it also puts the item
 * on the list — one extra signature and what it costs — and the button stays off until the person
 * ticks "I've used this myself." Both amounts are read from the contract for the whole sequence.
 */
async function newItemDialogChecks(page: Page) {
  const dialog = await itemTrustDialog(page)
  const note = page.getByTestId('new-item-note')
  await expect(note).toHaveText(/^You’d be the first\. One extra signature puts it on the list: [\d.]+ tTRUST\.$/)
  expect(Number(await note.getAttribute('data-signatures')), 'signatures the person will be asked for').toBeGreaterThanOrEqual(2)
  // Etap 14g: creating is most of the total here, and one sentence says it is paid once.
  await expect(page.getByTestId('creation-paid-once')).toHaveText(/^Most of this, [\d.]+ tTRUST, lists it and creates the statement\. It is paid once: the next person does not pay it\.$/)
  await expect(page.getByTestId('trust-amount')).toHaveValue('0.04')
  await expect(page.getByTestId('trust-cost-line')).toHaveText(/^0\.04 tTRUST behind it · fee [\d.]+ tTRUST · total [\d.]+ tTRUST, plus gas$/)
  await expect(page.getByTestId('early-trust')).toHaveAttribute('data-state', 'ok', { timeout: 30_000 })
  const sign = dialog.locator('button.btn-primary')
  // On a phone the dialog is taller than the screen: it must fit it and scroll inside itself, so the
  // checkbox and the button can be reached.
  const box = await dialog.boundingBox()
  expect(box!.y + box!.height, 'the dialog ends on the screen').toBeLessThanOrEqual(page.viewportSize()!.height)
  await expect(page.getByTestId('used-it-box')).not.toBeChecked()
  await expect(sign).toBeDisabled()
  await tickUsedIt(page)
  await expect(sign).toBeEnabled()
  console.log(`trust dialog, new item: ${await note.innerText()} | ${await page.getByTestId('trust-cost-line').innerText()} | ${(await page.getByTestId('early-trust').innerText()).replace(/\s+/g, ' ')}`)
}

/**
 * "Tools people use": the seeds nobody has spoken about. Every tile is a name and an address, asks
 * "Used it?", and never shows a zero; the not-affiliated line is under them.
 */
async function toolsSectionChecks(page: Page) {
  const section = page.getByTestId('items-quiet')
  const n = Number(await section.getAttribute('data-count'))
  expect(n, 'seeds nobody has spoken about').toBeGreaterThan(0)
  await expect(section.locator('h2')).toHaveText(`Tools people use (${n})`)
  const tiles = section.getByTestId('item-tile')
  // The first ones, then all of them on a tap (Etap 18).
  const all = section.getByTestId('show-all-tools')
  if (await all.isVisible()) {
    expect(await tiles.count()).toBeLessThan(n)
    await expect(all).toHaveText(`Show all ${n}`)
    await all.click()
  }
  await expect(tiles).toHaveCount(n)
  await expect(section.getByTestId('item-tile-invite')).toHaveCount(n)
  expect(await section.locator('img').count(), 'no logo on the list').toBe(0)
  expect((await section.innerText()), 'never a zero').not.toMatch(/\b0 (people|person)\b/)
  await expect(section.getByTestId('not-affiliated')).toHaveText('AgentScore is not affiliated with these tools or their makers.')
  // Every tile links by its atom, or by its own address while it has none. Which seed is in this
  // section is live data (the day somebody speaks about one, it moves up), so no seed is named here.
  const links = await tiles.evaluateAll((els) => els.map((el) => ({ address: el.getAttribute('data-address'), href: el.getAttribute('href') })))
  for (const { address, href } of links) {
    expect(/^\/check\/0x[0-9a-f]{64}$/.test(href ?? '') || href === `/check?q=${address}`, `${address} links to ${href}`).toBe(true)
  }
  // The seed whose atom exists links by that atom wherever it is listed. (Etap 14j: every seed has its atom now;
  // a tile with none would link by its address, the rule checked for every tile above.)
  await expect(page.locator(`[data-testid="item-tile"][data-address="${ITEMS.withAtom}"]`)).toHaveAttribute('href', /^\/check\/0x[0-9a-f]{64}$/)
}

/**
 * Etap 12b, the phone only (no read of its own: it looks at the page the shot already has).
 *
 *  - The bottom tabs print one line each: Check · Trust · Developers · More.
 *  - Nothing floats over the page: no fixed element besides the top bar and the bottom nav, and no
 *    button, link or tab in view stands under one. Looked at twice: with `above` (a control of the
 *    page, e.g. "Ask the gate") scrolled to just above the nav, where a button floating over the nav
 *    used to cover it, and at the end of the page.
 *  - At the end of the page the footer's last line, and every footer link in view, is whole above
 *    the nav.
 */
async function phoneEndOfPage(page: Page, above?: Locator) {
  if ((page.viewportSize()?.width ?? 0) >= 768) return
  const look = (control: string | null) => page.evaluate(({ control, tabs }) => {
    const problems: string[] = []
    const nav = document.querySelector<HTMLElement>('[data-testid="bottom-nav"]')
    if (!nav) return ['no bottom nav']
    const navTop = nav.getBoundingClientRect().top
    // Etap 12f: an agent page and the modal have a third bar, "Used it?" Trust · Against, standing on the nav.
    // It is a bar only if it sits right on the nav, across the screen, on an opaque ground (no page text shows
    // through); then the page ends at its top instead of the nav's.
    const sayBar = document.querySelector<HTMLElement>('[data-testid="say-bar"]')
    let barTop = navTop
    if (sayBar) {
      const r = sayBar.getBoundingClientRect()
      const ground = getComputedStyle(sayBar).backgroundColor
      const alpha = /^rgba\(/.test(ground) ? Number(ground.replace(/^rgba\(|\)$/g, '').split(',')[3]) : /^rgb\(/.test(ground) ? 1 : 0
      if (Math.abs(r.bottom - navTop) > 1) problems.push(`the Trust / Against bar (${Math.round(r.top)}–${Math.round(r.bottom)}) does not stand on the nav (${Math.round(navTop)})`)
      if (r.width < window.innerWidth - 1) problems.push(`the Trust / Against bar is ${Math.round(r.width)} px wide`)
      if (alpha < 1) problems.push(`the Trust / Against bar's ground lets the page show through (${ground})`)
      barTop = r.top
    }
    const say = (el: Element) => `<${el.tagName.toLowerCase()}> "${(el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)}"`
    const fixedOver = (el: Element | null): HTMLElement | null => {
      for (let n = el as HTMLElement | null; n && n !== document.body; n = n.parentElement) {
        const pos = getComputedStyle(n).position
        if (pos === 'fixed' || pos === 'sticky') return n
      }
      return null
    }
    const shown = (el: HTMLElement) => {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05
    }
    // The fixed things on screen: the top bar and the bottom nav, nothing else (the page's background layers fill the screen and take no tap).
    let headerBottom = 0
    for (const el of document.body.querySelectorAll<HTMLElement>('*')) {
      if (getComputedStyle(el).position !== 'fixed' || !shown(el)) continue
      if (el.parentElement && fixedOver(el.parentElement)) continue
      const r = el.getBoundingClientRect()
      if (el === nav || el === sayBar) continue
      if (r.height >= window.innerHeight - 1 && getComputedStyle(el).pointerEvents === 'none') continue
      if (r.top <= 0 && r.width >= window.innerWidth - 1 && r.bottom < window.innerHeight / 2) { headerBottom = Math.max(headerBottom, r.bottom); continue }
      problems.push(`floats over the page: ${say(el)} at ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)}`)
    }
    // The tabs: one word, one line, all on the same line.
    const labels = [...nav.querySelectorAll<HTMLElement>('a, button')].map((tab) => tab.querySelector<HTMLElement>('span'))
    const words = labels.map((l) => (l?.textContent ?? '').trim())
    if (words.join('|') !== tabs.join('|')) problems.push(`the tabs read ${words.join(' · ')}`)
    const lines = labels.map((l) => (l ? Math.round(l.getBoundingClientRect().height / parseFloat(getComputedStyle(l).lineHeight)) : 0))
    if (lines.some((n) => n !== 1)) problems.push(`a tab's label is not one line: ${words.map((w, i) => `${w} ${lines[i]}`).join(', ')}`)
    const tops = new Set(labels.map((l) => (l ? Math.round(l.getBoundingClientRect().top) : -1)))
    if (tops.size !== 1) problems.push(`the tabs' labels are not level: ${[...tops].join(', ')}`)
    // No button, link or tab in view stands under something fixed that is not its own bar.
    for (const el of document.querySelectorAll<HTMLElement>('a, button')) {
      if (!shown(el)) continue
      const r = el.getBoundingClientRect()
      const own = fixedOver(el)
      // A control of the page counts while it is whole between the two bars; a bar's own control, wherever the bar is.
      if (!own && (r.top < headerBottom || r.bottom > barTop)) continue
      if (own && (r.bottom <= 0 || r.top >= window.innerHeight)) continue
      const y = r.top + r.height / 2
      for (const x of [r.left + Math.min(8, r.width / 2), r.left + r.width / 2, r.right - Math.min(8, r.width / 2)]) {
        if (x < 0 || x >= window.innerWidth) continue
        const top = document.elementFromPoint(x, y)
        if (!top || el.contains(top) || top.contains(el)) continue
        const over = fixedOver(top)
        if (over && over !== own) { problems.push(`${say(el)} is under ${say(over)}`); break }
      }
    }
    if (control === 'end') {
      const last = document.querySelector<HTMLElement>('[data-testid="footer-last-line"]')
      if (!last) problems.push('no last line in the footer')
      else {
        const r = last.getBoundingClientRect()
        if (r.bottom > barTop || r.top < headerBottom) problems.push(`the footer's last line (${Math.round(r.top)}–${Math.round(r.bottom)}) is not whole above the bottom bars (${Math.round(barTop)})`)
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        if (!top || !(last.contains(top) || top.contains(last))) problems.push('the footer\'s last line is covered')
      }
      for (const link of document.querySelectorAll<HTMLElement>('[data-testid="site-footer"] a, [data-testid="site-footer"] button')) {
        const r = link.getBoundingClientRect()
        if (r.top < window.innerHeight && r.bottom > barTop) problems.push(`${say(link)} in the footer is under the nav`)
      }
    }
    return problems
  }, { control, tabs: [...NAV_SHORT, 'More'] })

  if (above) {
    // The control's lower edge 8 px above the nav: where a button floating over the nav stood.
    await above.evaluate((el: HTMLElement) => {
      const navTop = document.querySelector('[data-testid="bottom-nav"]')!.getBoundingClientRect().top
      window.scrollBy({ top: el.getBoundingClientRect().bottom - (navTop - 8), behavior: 'instant' })
    })
    await page.waitForTimeout(400)
    expect((await look(null)).join(' | '), 'the phone, a control just above the nav').toBe('')
    // It took the scroll: the control is in view, whole, above the nav (or the page is too short to scroll that far).
    const box = await above.boundingBox()
    const navTop = (await page.getByTestId('bottom-nav').boundingBox())?.y ?? 0
    expect(box && box.y + box.height <= navTop + 1, 'the control is whole above the nav').toBe(true)
  }
  // Instant: the site scrolls smoothly (globals.css), and on a long page a smooth scroll was still on its way
  // after the wait below (Etap 14f: /gate grew, and its end was read 58 px early).
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
  await page.waitForTimeout(400)
  // One line, so the shot's report names every fault it found.
  expect((await look('end')).join(' | '), 'the phone, the end of the page').toBe('')
}

/** Nothing on the page reaches past the viewport (no sideways scroll). */
async function pageFitsViewport(page: Page) {
  const overflow = await page.evaluate((w) => document.documentElement.scrollWidth - w, page.viewportSize()!.width)
  expect(overflow, 'page wider than the viewport').toBeLessThanOrEqual(0)
}

/** The card: one trust action, the share row, and it fits the viewport. */
async function checkCardChecks(page: Page) {
  await oneAttestCta(page)
  // Etap 18: one answer; the backing score, the share row and the builder's door are in closed rows.
  await rowsClosed(page.getByTestId('check-result'))
  await expect(page.getByTestId('check-result').getByTestId('backing-score')).toBeHidden()
  await openRows(page)
  await expect(page.getByTestId('share-x'), 'Share on X').toBeVisible()
  await expect(page.getByTestId('builder-door')).toBeVisible()
  // Etap 14h: beside the name of the first wallet whose statement came to count, its mark (in the full record).
  await firstMarkIs(page.getByTestId('people-record'), 1)
  // Etap 17: who is speaking. The wallet that owns AgentScore carries "builds AgentScore" beside its name.
  await builderMarkIsNeutral(page.getByTestId('people-block'))
  await pageFitsViewport(page)
  await onlySideWordsAreGreenOrRed(page, page.locator('main').first(), 'the /check card')
}

/** Etap 17: the builder's label is there, says exactly this, and is neither side's colour nor the accent. */
async function builderMarkIsNeutral(within: Locator) {
  const mark = within.getByTestId('builder-mark').first()
  await expect(mark).toHaveText('builds AgentScore')
  const colour = await mark.evaluate((el) => getComputedStyle(el).color)
  expect(colour, 'a neutral grey').toBe('rgb(181, 189, 198)')
}

/**
 * Etap 9, the builder's door: opened from a trust link (`?for=social`) the card says what the link
 * asks; the block hands out that link for the same context, the line about three people, and the
 * README badge — drawn, with both snippets.
 */
async function builderDoorChecks(page: Page) {
  await expect(page.getByTestId('trust-ask')).toHaveAttribute('data-context', 'social')
  await expect(page.locator('details[data-testid="row-builder"]'), 'a link that names the row opens it').toHaveAttribute('open', '')
  const door = page.getByTestId('builder-door')
  await expect(door).toContainText('Built this agent? Get its trust link')
  await expect(door).toHaveAttribute('data-context', 'social')
  await expect(door.getByTestId('builder-link')).toHaveValue(new RegExp(`/check/${AGENTS.luda}\\?for=social$`))
  await expect(door.getByTestId('builder-send')).toHaveText('Send this to 3 people who have used it. Two people make it Established. Three make it Verified. Each counts after 7 days.')
  await expect(door.getByTestId('builder-context').locator('option')).toHaveCount(TRUST_CONTEXTS.length)
  await expect(door.getByTestId('badge-markdown')).toHaveValue(/^\[!\[AgentScore\]\(https:\/\/[^)]+\/badge\/0x[0-9a-f]{64}\.svg\)\]\(https:\/\/[^)]+\/check\/0x[0-9a-f]{64}\)$/)
  await expect(door.getByTestId('badge-html')).toHaveValue(/^<a href="[^"]+"><img src="[^"]+\.svg" alt="AgentScore" height="20"><\/a>$/)
  const drawn = await door.getByTestId('badge-preview').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)
  expect(drawn, 'the badge image loaded').toBe(true)
  // Picking another context changes the link; nothing else on the page claims who built the agent.
  await door.getByTestId('builder-context').selectOption('crypto-onchain')
  await expect(door.getByTestId('builder-link')).toHaveValue(/\?for=crypto-onchain$/)
  await expect(page.getByText(/owner verified|verified owner/i)).toHaveCount(0)
  await pageFitsViewport(page)
}

/**
 * Etap 9b: open the trust dialog on Luda's card from a trust link (?for=social), with the harness
 * wallet. The routes must be installed before the page loads: the test reloads after installing.
 */
async function openTrustDialog(page: Page, opts: Omit<MockWalletOptions, 'account'> = {}) {
  await installMockWallet(page, opts)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await checkCardReady(page)
  const modal = page.getByTestId('connect-wallet-modal')
  await clickUntil(page.getByTestId('attest-cta').first(), () => expect(modal).toBeVisible({ timeout: 2_000 }))
  await modal.getByTestId('connect-here').first().click()
  await (await trustDialog(page)).waitFor({ timeout: WAIT_CAP })
  await expect(page.getByTestId('trust-cost').or(page.getByTestId('fee-unread')).first()).toBeVisible({ timeout: 20_000 })
}
// ─── Etap 14j: not enough tTRUST ─────────────────────────────────────────────────────────────────
const FAUCET = 'https://testnet.hub.intuition.systems/'
/** The stand-in balances: under the default Trust's total (0.041 and gas), and well over it. */
const SHORT_BALANCE = 2n * 10n ** 16n // 0.02 tTRUST
const RAISED_BALANCE = 10n ** 18n // 1 tTRUST
/** One options object per page: the mock wallet reads it on every request, so a check can raise the balance. */
const shortWallets = new WeakMap<Page, MockWalletOptions>()

async function standInLine(page: Page, where: Locator, text: string) {
  await where.evaluate((node: HTMLElement, words: string) => {
    node.querySelector('[data-shot-stand-in]')?.remove()
    const mark = document.createElement('p')
    mark.setAttribute('data-shot-stand-in', '')
    mark.textContent = words
    mark.style.cssText = 'margin:0 0 8px;padding:6px 10px;border:1px dashed #F59E0B;border-radius:8px;color:#F59E0B;font:600 12px/1.4 ui-sans-serif,system-ui,sans-serif;'
    node.prepend(mark)
  }, text)
}
async function openShortDialog(page: Page) {
  const opts: MockWalletOptions = { balanceStandIn: SHORT_BALANCE }
  shortWallets.set(page, opts)
  await openTrustDialog(page, opts)
  await expect(page.getByTestId('trust-short')).toBeVisible({ timeout: 30_000 })
  await standInLine(page, page.getByTestId('trust-dialog-body'), 'Stand-in: the wallet’s balance (0.02 tTRUST) is given by the harness. The cost, the fee and the gas price are read from the chain.')
}
const tTRUST = (wei: string | null) => Number(BigInt(wei ?? '0')) / 1e18
/** Short: the line and the faucet's button in place of the sign button; the amount stays editable and the line follows it. */
async function shortDialogChecks(page: Page) {
  const short = page.getByTestId('trust-short')
  await expect(short).toHaveText(/^Your wallet has 0\.0200 tTRUST\. This needs about 0\.04\d+\.\s*Get free tTRUST\s*$/)
  await expect(page.getByTestId('trust-sign')).toHaveCount(0)
  const faucet = short.getByTestId('get-ttrust')
  await expect(faucet).toHaveAttribute('href', FAUCET)
  await expect(faucet).toHaveAttribute('target', '_blank')
  // What it needs is the total the dialog prints plus gas at the chain's price: more than the total, and not by much.
  const total = Number((await page.getByTestId('trust-cost-line').innerText()).match(/total ([\d.]+) tTRUST/)![1])
  const need = tTRUST(await short.getAttribute('data-need'))
  expect(need, 'needs more than the total (gas)').toBeGreaterThan(total)
  expect(need - total, 'the gas margin').toBeLessThan(0.01)
  const first = await short.innerText()
  // The amount field is still there: a larger amount needs more, and the line says so.
  await expect(page.getByTestId('trust-amount')).toBeEditable()
  await page.getByTestId('trust-amount').fill('0.06')
  await expect(short).toHaveText(/This needs about 0\.06\d+\./, { timeout: 20_000 })
  // An amount the balance covers: the sign button is back without anything else being done.
  await page.getByTestId('trust-amount').fill('0.012')
  await expect(page.getByTestId('trust-sign')).toBeVisible({ timeout: 20_000 })
  await expect(short).toHaveCount(0)
  await page.getByTestId('trust-amount').fill('0.04')
  await expect(short).toBeVisible({ timeout: 20_000 })
  await expect(short).toHaveText(first)
  await onlySideWordsAreGreenOrRed(page, page.getByTestId('trust-dialog-foot'), 'the short wallet line')
  console.log(`trust dialog, short wallet (stand-in balance): ${first.replace(/\s+/g, ' ')} | gas margin ${(need - total).toFixed(6)} tTRUST`)
}
/**
 * The balance rises (the stand-in, as after the faucet) and the person comes back to the tab: the sign button returns
 * by itself. Part of the shot's preparation, so the picture is the dialog after the rise.
 */
async function balanceRises(page: Page) {
  await expect(page.getByTestId('trust-short')).toBeVisible()
  await expect(page.getByTestId('trust-sign')).toHaveCount(0)
  shortWallets.get(page)!.balanceStandIn = RAISED_BALANCE
  // Back on the tab: the browser's own events (what coming back from the faucet's tab fires). Nothing is clicked.
  await page.evaluate(() => { window.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')) })
  await expect(page.getByTestId('trust-sign')).toBeVisible({ timeout: 20_000 })
  await standInLine(page, page.getByTestId('trust-dialog-body'), 'Stand-in: the harness raised the wallet’s balance from 0.02 to 1 tTRUST while the dialog was open. Nothing was clicked: the sign button came back by itself.')
}
async function balanceRisesChecks(page: Page) {
  await expect(page.getByTestId('trust-sign')).toBeVisible()
  await expect(page.getByTestId('trust-short')).toHaveCount(0)
  await expect(page.getByTestId('get-ttrust')).toHaveCount(0)
  await expect(page.getByTestId('trust-dialog-body')).toContainText('Balance: 1.0000 tTRUST')
  await expect(page.getByTestId('early-trust')).toHaveAttribute('data-state', 'ok', { timeout: 30_000 })
  await tickUsedIt(page)
  await expect(signButton(page)).toBeEnabled()
  await expect(signButton(page)).toHaveText(/Trust it for Social/)
}
/** The balance read fails: the line, a retry, and nothing to sign (fail closed). */
async function balanceUnreadChecks(page: Page) {
  const unread = page.getByTestId('balance-unread')
  await expect(unread).toBeVisible({ timeout: 30_000 })
  await expect(unread).toContainText('Couldn’t read your balance right now')
  await expect(unread.getByRole('button', { name: 'Try again' })).toBeVisible()
  await expect(page.getByTestId('trust-sign')).toHaveCount(0)
  await expect(page.getByTestId('trust-cost-line')).toBeVisible() // the cost was read: only the balance was not
  await expect(page.getByTestId('get-ttrust')).toHaveCount(0)
}
/** /profile with a wallet under the cheapest Trust (a stand-in balance): "Low on tTRUST" and the faucet's button. */
async function showYouLow(page: Page) {
  await installMockWallet(page, { balanceStandIn: 5n * 10n ** 15n })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await hydrated(page)
  await youPageOpen(page)
  await connectFromTopBar(page)
  await youReady(page)
  await expect(page.getByTestId('you-page').getByTestId('low-on-ttrust')).toBeVisible({ timeout: 30_000 })
  await standInLine(page, page.getByTestId('you-page'), 'Stand-in: the wallet’s balance (0.005 tTRUST) is given by the harness. The cheapest Trust it is compared with is read from the contract.')
}
async function youLowChecks(page: Page) {
  const line = page.getByTestId('you-page').getByTestId('low-on-ttrust')
  await expect(line).toHaveText(/^Low on tTRUST\s*Get free tTRUST\s*$/)
  await expect(line.getByTestId('get-ttrust')).toHaveAttribute('href', FAUCET)
  await expect(line.getByTestId('get-ttrust')).toHaveAttribute('target', '_blank')
  // The wallet menu says the same, under the balance.
  await page.getByTestId('wallet-button').first().click()
  const menu = page.getByRole('menu')
  await expect(menu.getByTestId('low-on-ttrust')).toBeVisible()
  await expect(menu.getByTestId('get-ttrust')).toHaveAttribute('href', FAUCET)
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await onlySideWordsAreGreenOrRed(page, page.locator('main').first(), 'You, low on tTRUST')
}

async function trustDialog(page: Page): Promise<Locator> {
  return page.locator('.glass-card').filter({ hasText: 'Trust Luda' }).first()
}
async function belowDefault(page: Page) {
  const before = await page.getByTestId('trust-cost-line').innerText()
  await page.getByTestId('trust-amount').fill('0.02')
  await expect(page.getByTestId('trust-cost-line')).not.toHaveText(before, { timeout: 20_000 })
}
/** The confirm button: "Trust it for <context>" (the dialog's only btn-primary). */
const signButton = (page: Page) => page.locator('.glass-card').filter({ hasText: 'Trust Luda' }).first().locator('button.btn-primary')

/** Etap 10b: "I've used this myself." — required. Ticked by the person, never for them. */
async function tickUsedIt(page: Page) {
  const box = page.getByTestId('used-it-box')
  await expect(page.getByTestId('used-it')).toHaveText('I’ve used this myself.')
  await box.check()
  await expect(box).toBeChecked()
}

async function trustDialogDefault(page: Page) {
  await expect(page.getByTestId('trust-amount')).toHaveValue('0.04')
  // The fee is read live from the FeeProxy: whatever it is, the line is whole.
  const line = await page.getByTestId('trust-cost-line').innerText()
  expect(line, 'the cost line').toMatch(/^0\.04 tTRUST behind it · fee [\d.]+ tTRUST · total [\d.]+ tTRUST, plus gas$/)
  console.log(`trust dialog, default trust: ${line}`)
  await expect(page.getByTestId('trust-below-default')).toHaveCount(0)
  await expect(page.getByTestId('early-trust')).toHaveAttribute('data-state', 'ok', { timeout: 30_000 }) // the button waits for the two amounts
  // Everything is read, and the button is still off: the person has not said they used it.
  await expect(page.getByTestId('used-it-box')).not.toBeChecked()
  await expect(signButton(page)).toBeDisabled()
  await tickUsedIt(page)
  await expect(signButton(page)).toBeEnabled()
  await expect(signButton(page)).toHaveText(/Trust it for Social/)
}
/** Etap 10a: before signing, two amounts read from the contract — and the button waits for them. */
async function trustDialogTwoAmounts(page: Page) {
  const early = page.getByTestId('early-trust')
  await expect(early).toHaveAttribute('data-state', 'ok', { timeout: 30_000 })
  await expect(page.getByTestId('early-rule')).toContainText('Rewards of being early: if more people follow, your Trust can grow. If earlier people redeem, it shrinks.')
  await expect(page.getByTestId('early-right-away')).toHaveText(/^If you redeem right away\s*\d+\.\d{4} tTRUST$/)
  await expect(page.getByTestId('early-after-others')).toHaveText(/^If everyone before you redeems first\s*\d+\.\d{4} tTRUST$/)
  await tickUsedIt(page)
  await expect(signButton(page)).toBeEnabled()
  const text = (await early.innerText()).replace(/\s+/g, ' ')
  expect(text, 'no market words in the dialog').not.toMatch(/\bstak|\bsell|\bbuy|bonding curve|\bprofit|\byield/i)
  console.log(`trust dialog, being early (live simulation): ${text}`)
}
async function trustDialogEarlyUnread(page: Page) {
  const early = page.getByTestId('early-trust')
  await expect(early).toHaveAttribute('data-state', 'failed', { timeout: 30_000 })
  await expect(early).toContainText('We couldn’t read this right now. Try again in a minute.')
  await expect(page.getByTestId('early-right-away')).toHaveCount(0) // no amount on screen
  await expect(page.getByTestId('early-after-others')).toHaveCount(0)
  await expect(page.getByTestId('trust-cost-line')).toBeVisible() // the fee was read: only being early was not
  await tickUsedIt(page) // the checkbox alone never turns the button on
  await expect(signButton(page)).toBeDisabled()
}
async function trustDialogBelowDefault(page: Page) {
  await expect(page.getByTestId('trust-below-default')).toHaveText('Below 0.04, three people may not reach Verified.')
  await expect(page.getByTestId('trust-cost-line')).toHaveText(/^0\.02 tTRUST behind it · fee [\d.]+ tTRUST · total [\d.]+ tTRUST, plus gas$/)
  await expect(page.getByTestId('early-trust')).toHaveAttribute('data-state', 'ok', { timeout: 30_000 })
  await tickUsedIt(page)
  await expect(signButton(page)).toBeEnabled() // the person may still choose less
}
async function trustDialogFeeUnread(page: Page) {
  await expect(page.getByTestId('fee-unread')).toContainText('Can’t read the fee right now. Try again in a minute.')
  await expect(page.getByTestId('trust-cost')).toHaveCount(0) // no guessed fee on screen
  await expect(signButton(page)).toBeDisabled()
}

/**
 * Click until the page answers. `next dev` can take a while to hydrate in a slow container, and a
 * click before hydration does nothing (seen on main too, Etap 9c): click again until `answered`
 * holds, never more than WAIT_CAP. Only for clicks that are idempotent once answered.
 */
async function clickUntil(target: Locator, answered: () => Promise<void>) {
  await expect(async () => {
    await target.click({ timeout: 3_000 })
    await answered()
  }).toPass({ timeout: WAIT_CAP * 2 })
}

/** The FeeProxy admin wallet (lib/constants ADMIN_WALLET). Public; no key here. */
const ADMIN_WALLET = '0x139219107C1eBE569f543C581b3B807Cf6740006'
/**
 * A wallet that trusts Luda, presented read-only for "Your trust". Etap 9c used the owner's test wallet
 * (0xCCA0…A21C, Luda for Social); the owner withdrew that trust on 2026-11-23, so it holds nothing now.
 * The admin wallet trusts Luda for Knowledge / Productivity and AI / Coding.
 */
const TRUSTING_WALLET = ADMIN_WALLET
/** MultiVault previewRedeem(bytes32,uint256,uint256). */
const PREVIEW_REDEEM = '0x2db27075'

/** Connect the harness wallet from the top bar's "Connect Wallet". */
async function connectFromTopBar(page: Page) {
  const modal = page.getByTestId('connect-wallet-modal')
  const connected = page.getByTestId('wallet-button').first()
  // The whole step again if the wallet didn't take (a click in a modal still mounting is lost).
  await expect(async () => {
    if (await connected.isVisible()) return
    if (!(await modal.isVisible())) {
      await page.getByRole('button', { name: /Connect Wallet/ }).first().click({ timeout: 3_000 })
      await expect(modal).toBeVisible({ timeout: 3_000 })
    }
    await modal.getByTestId('connect-here').first().click({ timeout: 3_000 })
    await expect(connected).toBeVisible({ timeout: 5_000 })
  }).toPass({ timeout: WAIT_CAP * 3 })
}
async function showYourTrust(page: Page, ready: (page: Page) => Promise<void>, opts: Omit<MockWalletOptions, 'account'> = {}) {
  await installMockWallet(page, { account: TRUSTING_WALLET, ...opts })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await ready(page)
  await connectFromTopBar(page)
  await page.getByTestId('your-trust-row').first().waitFor({ state: 'attached', timeout: 20_000 })
  await openRow(page, 'your-trust')
  await page.getByTestId('your-trust').scrollIntoViewIfNeeded()
}
/** Etap 10a: the profile with the stand-in positions (see early-trust-standin.ts), presented wallet connected. */
async function showStandIn(page: Page) {
  await installEarlyTrustStandIn(page, TRUSTING_WALLET)
  await showYourTrust(page, async (p) => { await p.getByRole('heading', { level: 1 }).first().waitFor({ timeout: WAIT_CAP }) }, { callAnswers: standInCallAnswers(TRUSTING_WALLET) })
}
/** The first visible element with this test id (the profile mounts a desktop and a phone layout). */
async function visible(page: Page, testId: string): Promise<Locator> {
  const all = page.getByTestId(testId)
  await all.first().waitFor({ state: 'attached', timeout: WAIT_CAP })
  for (let i = 0; i < await all.count(); i++) if (await all.nth(i).isVisible()) return all.nth(i)
  return all.first()
}
async function openStandInPeople(page: Page) {
  // Etap 12f: the People block names everyone at once (up to 5 per trust context): nothing to open.
  await openRow(page, 'row-events')
  const section = await visible(page, 'people-record')
  await section.scrollIntoViewIfNeeded()
  await expect(section.getByTestId('counts-from')).toBeVisible({ timeout: WAIT_CAP })
}
async function standInTwoCurves(page: Page) {
  const block = await visible(page, 'your-trust')
  const rows = block.getByTestId('your-trust-row').filter({ hasText: 'Knowledge / Productivity' })
  await expect(rows, 'the same trust context, once per curve').toHaveCount(2)
  expect((await rows.evaluateAll((els) => els.map((e) => e.getAttribute('data-curveid')))).sort()).toEqual(['1', '2'])
  const old = block.locator('[data-testid="your-trust-row"][data-curveid="1"]').filter({ hasText: 'Knowledge / Productivity' })
  const early = block.locator('[data-testid="your-trust-row"][data-curveid="2"]')
  // Curve 1: the live position, read from the chain as it is.
  await expect(old.getByTestId('your-trust-amount')).toHaveText(/^You put in \d+\.\d+ tTRUST\. If you redeem now: \d+\.\d+ tTRUST, after fees\.$/)
  // Curve 2 (stand-in): 0.0396 put in; the simulated contract pays 0.0419 once the second person is in.
  await expect(early.getByTestId('your-trust-amount')).toHaveText('You put in 0.0396 tTRUST. If you redeem now: 0.0419 tTRUST, after fees.')
  await expect(early.getByTestId('your-trust-place')).toHaveText(/^You were 1st of 2\. Since \w+ \d+\.$/)
  await expect(early.getByTestId('withdraw-open')).toHaveText('Redeem')
  console.log(`STAND-IN, your early trust: ${(await block.getByTestId('your-trust-row').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ')).join(' | ')}`)
}
async function standInCountsFrom(page: Page) {
  const section = await visible(page, 'people-record')
  const row = section.locator('[data-testid="people-group"][data-context="Knowledge / Productivity"]')
  await expect(row.getByTestId('row-not-counted')).toHaveText('1 person not counted yet')
  // 2 days old → counts 5 days from now: the date, never a guess.
  const from = new Date(Date.now() + 5 * 86_400_000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
  await expect(row.getByTestId('counts-from')).toHaveText(`counts from ${from}`)
  await expect(row.getByTestId('counts-from')).toHaveCount(1) // the person who has been here for months counts
  console.log(`STAND-IN, counts from (${STAND_IN_PERSON}): ${(await row.innerText()).replace(/\s+/g, ' ')}`)
  const chip = await visible(page, 'agent-tier-chip').catch(() => null)
  if (chip) console.log(`STAND-IN, tier chip: ${(await chip.innerText()).replace(/\s+/g, ' ')}`)
}
async function yourTrustBlock(page: Page): Promise<Locator> {
  const block = page.getByTestId('your-trust').first()
  await block.waitFor({ timeout: WAIT_CAP }) // a miss: the page is shot instead, and the check says why
  return block
}
async function openWithdraw(page: Page, state: 'ok' | 'failed') {
  await page.getByTestId('your-trust-row').first().getByTestId('withdraw-open').click()
  await expect(page.getByTestId('withdraw-preview')).toHaveAttribute('data-state', state, { timeout: 20_000 })
}
async function yourTrustRows(page: Page) {
  const block = page.getByTestId('your-trust')
  await expect(block.getByTestId('your-trust-open')).toHaveText('Your early Trust')
  await expect(page.getByTestId('your-trust-note')).toHaveText('A gain is paid from the deposits of people who came later; when early people redeem, later positions are worth less. If you redeem, you stop counting here.')
  await expect(page.getByTestId('redeem-helper')).toHaveText('Take your trust back at any time.')
  const rows = page.getByTestId('your-trust-row')
  expect(await rows.count(), 'one row per trust context').toBeGreaterThan(0)
  const social = rows.first()
  // What was put in, and what the contract pays for it now (its own previewRedeem), read live.
  await expect(social.getByTestId('your-trust-amount')).toHaveText(/^You put in \d+\.\d+ tTRUST\. If you redeem now: \d+\.\d+ tTRUST, after fees\.$/)
  await expect(social.getByTestId('withdraw-open')).toHaveText('Redeem')
  const text = await block.innerText()
  expect(text, 'no market words in the block').not.toMatch(/\bstake|\bsell|bonding curve/i)
  console.log(`your trust (${TRUSTING_WALLET} on Luda): ${(await rows.allInnerTexts()).map((t) => t.replace(/\s+/g, ' ')).join(' | ')}`)
  await pageFitsViewport(page)
}
async function withdrawPreviewRead(page: Page) {
  await expect(page.getByTestId('withdraw-preview')).toHaveText(/^You get back \d+\.\d+ tTRUST, plus gas\.$/)
  await expect(page.getByTestId('withdraw-sign')).toBeEnabled()
  await expect(page.getByTestId('withdraw-sign')).toHaveText(/^Redeem my trust for .+$/)
  console.log(`withdraw preview: ${await page.getByTestId('withdraw-preview').innerText()}`)
}
async function withdrawPreviewFailed(page: Page) {
  await expect(page.getByTestId('withdraw-preview')).toContainText('Can’t read what comes back right now.')
  await expect(page.getByTestId('withdraw-confirm')).not.toContainText('You get back')
  await expect(page.getByTestId('withdraw-sign')).toBeDisabled()
}

async function showAdminFees(page: Page, opts: Omit<MockWalletOptions, 'account'> = {}) {
  await installMockWallet(page, { account: ADMIN_WALLET, ...opts })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await connectFromTopBar(page)
  if (opts.feeReadFails) {
    await page.getByTestId('fees-unread').waitFor({ timeout: 20_000 })
    return
  }
  await page.getByTestId('fee-fixed').waitFor({ timeout: 20_000 })
  await page.getByTestId('fees-admin').first().waitFor({ timeout: 20_000 })
  // A value other than the fee now (the live fixed fee is 0 since the owner's change of 2026-11-23).
  const now = (await page.getByTestId('fee-fixed').innerText()).trim()
  await page.getByTestId('fee-input').fill(now === '0.02 tTRUST' ? '0' : '0.02')
  await expect(page.getByTestId('fee-sign')).toBeEnabled({ timeout: 20_000 }) // the on-chain admin check
}
async function adminFeesChecks(page: Page) {
  const fixed = await page.getByTestId('fee-fixed').innerText()
  expect(fixed, 'the fixed fee, read live').toMatch(/^\d+(\.\d+)? tTRUST$/)
  await expect(page.getByTestId('fee-percent')).toHaveText(/^\d+(\.\d+)?%$/)
  await expect(page.getByTestId('fees-admin')).toHaveCount(2)
  await expect(page.getByTestId('fees-admins')).toContainText(ADMIN_WALLET)
  await expect(page.getByTestId('fee-new')).toHaveText(/^(0|0\.02) tTRUST$/)
  await expect(page.getByTestId('fee-new')).not.toHaveText(fixed)
  await expect(page.getByTestId('fee-undo')).toContainText(`Undo: set it back to ${fixed}`)
  await expect(page.getByTestId('fee-calldata')).toContainText(/data 0xf48371c0[0-9a-f]{64}$/)
  await expect(page.getByTestId('fee-sign')).toBeEnabled()
  console.log(`admin fees: fixed ${fixed}, ${await page.getByTestId('fee-percent').innerText()}; admins ${(await page.getByTestId('fees-admin').allInnerTexts()).join(' | ')}`)
  await pageFitsViewport(page)
}
/** The fixed fee "changed" to 0 (mock-wallet simulateFixedFeeChange) and read again. */
async function changeFeeToZero(page: Page) {
  await showAdminFees(page, { simulateFixedFeeChange: { before: 20_000_000_000_000_000n, after: 0n } })
  await page.getByTestId('fee-sign').click()
  await page.getByTestId('fee-done').waitFor({ timeout: 30_000 })
  await expect(page.getByTestId('fee-fixed')).toHaveText('0 tTRUST', { timeout: 30_000 })
}
async function undoAfterChange(page: Page) {
  await expect(page.getByTestId('fee-done')).toContainText('0.02 tTRUST → 0 tTRUST')
  // The form's hint: the value before the change, not the one read after it (the bug: "set it back to 0").
  await expect(page.getByTestId('fee-undo')).toContainText('Undo: set it back to 0.02 tTRUST — setDepositFixedFee(20000000000000000).')
  await expect(page.getByTestId('fee-done')).toContainText('Undo: set it back to 0.02 tTRUST.')
  // Typing the value now (0): no hint, nothing to sign.
  await page.getByTestId('fee-input').fill('0')
  await expect(page.getByTestId('fee-undo')).toHaveCount(0)
  await expect(page.getByTestId('fee-sign')).toBeDisabled()
  await page.getByTestId('fee-input').fill('')
}

/** /admin/setup with the admin wallet: every line has answered (a state, never the spinner). */
async function showAdminSetup(page: Page) {
  await installMockWallet(page, { account: ADMIN_WALLET })
  // Etap 14g: this browser "saw" the contract's values from before 2026-12-15 23:42 UTC, so the page has a change to name.
  await page.evaluate(([key, value]) => window.localStorage.setItem(key!, value!), [CONTRACT_SEEN_KEY, JSON.stringify(SETUP_SEEN_BEFORE)])
  await page.reload({ waitUntil: 'domcontentloaded' })
  await connectFromTopBar(page)
  await page.locator('[data-testid="setup-admin"][data-read="done"]').waitFor({ timeout: 30_000 })
  // With no pin service configured here the test pins nothing and asks nobody: its error line is part of the shot.
  if ((await page.getByTestId('setup-pinning-state').innerText()).startsWith('none set')) {
    await page.getByTestId('setup-test-pin').click()
    await page.getByTestId('setup-test-pin-result').waitFor({ timeout: 20_000 })
  }
}
/**
 * Etap 14h, "Create the missing seed atoms" up to the wallet window. First the page as this harness has it (no pin
 * service: the card stops and offers nothing to sign), then with the pin route answered in this browser by the
 * derived URI of each seed (a stand-in for the pin service only: the simulation is the contract's own).
 */
async function showSeedAtomsPlan(page: Page) {
  // The admin wallet held 0.08 tTRUST on testnet on 2026-12-16, less than the atoms cost, and a wallet that is short
  // is offered no signature. To reach the wallet window the balance is a stand-in too (3 tTRUST), and the shot says so.
  await installMockWallet(page, { account: ADMIN_WALLET, balanceStandIn: 3n * 10n ** 18n })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await connectFromTopBar(page)
  // The page's other reads turn a spinner until they are in (the first one after a start builds the whole stats answer).
  await page.locator('[data-testid="setup-admin"][data-read="done"]').waitFor({ timeout: 30_000 })
  const card = page.locator('[data-testid="setup-seed-atoms"][data-state="read"]')
  await card.waitFor({ timeout: 30_000 })
  // Etap 14j: once every seed has its atom there is nothing to create, and the card says so (the checks below then
  // read that line only). The plan, the short wallet and the wallet window are for a day a seed is added.
  if (await page.getByTestId('seed-atoms-none').count()) return
  // No pin service here: the first document is refused and nothing can be signed.
  await page.getByTestId('seed-atoms-prepare').click()
  await expect(page.getByTestId('seed-atoms-pin-stopped')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('seed-atom-pin').first()).toContainText('no pin service is configured')
  await expect(page.getByTestId('seed-atoms-sign')).toHaveCount(0)
  // The stand-in: each seed's pin answers the URI derived from its address.
  const uriOf = new Map(SEED_ENTRIES.map((s) => [s.item.address, s.item.atomUri]))
  await page.route('**/api/admin/setup/pin-seed', async (route) => {
    const asked = (route.request().postDataJSON() as { address?: string } | null)?.address ?? ''
    const uri = uriOf.get(asked)
    await route.fulfill(uri
      ? { status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { uri } }) }
      : { status: 400, contentType: 'application/json', body: '{"success":false,"error":"not_a_seed"}' })
  })
  await page.getByTestId('seed-atoms-prepare').click()
  await page.getByTestId('seed-atoms-plan').or(page.getByTestId('seed-atoms-sim-failed')).first().waitFor({ timeout: 60_000 })
  await card.evaluate((node: HTMLElement) => {
    const mark = document.createElement('p')
    mark.setAttribute('data-shot-stand-in', '')
    mark.textContent = 'Stand-in: the pin service’s answers and the wallet’s balance (3 tTRUST) are given by the harness. The list, the simulation and the total are the contract’s.'
    mark.style.cssText = 'margin:0 0 12px;padding:6px 10px;border:1px dashed #F59E0B;border-radius:8px;color:#F59E0B;font:600 12px/1.4 ui-sans-serif,system-ui,sans-serif;'
    node.prepend(mark)
  })
}
/** Every document "pinned" under its derived URI, the total read, the creator left with no shares, and a refused signature. */
async function seedAtomsPlanChecks(page: Page) {
  if (await page.getByTestId('seed-atoms-none').count()) {
    await expect(page.getByTestId('seed-atoms-prepare')).toHaveCount(0)
    await expect(page.getByTestId('seed-atoms-sign')).toHaveCount(0)
    console.log(`seed atoms: ${(await page.getByTestId('seed-atoms-none').innerText()).trim()} (nothing to create: no plan, no signature)`)
    return
  }
  const missing = Number(await page.getByTestId('seed-atoms-count').getAttribute('data-missing'))
  expect(missing, 'seed tools with no atom').toBeGreaterThan(0)
  await expect(page.locator('[data-testid="seed-atom"][data-pin="match"]')).toHaveCount(missing)
  await expect(page.getByTestId('seed-atoms-sim-failed')).toHaveCount(0)
  const total = page.getByTestId('seed-atoms-total')
  await expect(total).toContainText(new RegExp(`^Creating ${missing} atoms? costs [\\d.]+ tTRUST in all, plus gas: [\\d.]+ tTRUST each`))
  await expect(total).toContainText('no fee because nothing is deposited')
  await expect(page.getByTestId('seed-atoms-sim-shares')).toHaveAttribute('data-shares', '0')
  const said = (await total.innerText()).replace(/\s+/g, ' ').trim()
  const sign = page.getByTestId('seed-atoms-sign')
  await expect(sign).toHaveText(`Sign: create ${missing} ${missing === 1 ? 'atom' : 'atoms'}`)
  await expect(page.getByTestId('seed-atoms-balance-short')).toHaveCount(0)
  // The wallet window is where the harness stops: its wallet signs nothing, and the page says nothing was sent.
  await expect(sign).toBeEnabled()
  await sign.click()
  await expect(page.getByTestId('seed-atoms-error')).toHaveText('Not signed. Nothing was sent.', { timeout: 30_000 })
  await expect(page.getByTestId('seed-atoms-done')).toHaveCount(0)
  console.log(`seed atoms: ${said} | signature refused by the harness wallet: nothing sent`)
  await expect(page.locator('[data-shot-stand-in]')).toBeVisible()
  await pageFitsViewport(page)
}
// ── Etap 14k: the predicate workshop ─────────────────────────────────────────────────────────────────────────────
/** An id "pasted" into an older version of the page: for a predicate no network holds. It must decide nothing. */
const WORKSHOP_SAVED_BEFORE = { key: 'testnet_termid_agentDelegatedTo', mainnetKey: 'mainnet_termid_agentDelegatedTo', id: `0x${'ab'.repeat(32)}` }
const WORKSHOP_SECTION_ORDER = ['core', 'ontology', 'ours', 'safety', 'elsewhere', 'later']
const MAINNET_CHAIN_HEX = '0x483' // 1155

async function showWorkshop(page: Page, network: 'testnet' | 'mainnet', wallet: MockWalletOptions = {}) {
  await installMockWallet(page, { account: ADMIN_WALLET, ...wallet })
  await page.evaluate(([a, b, id]) => { window.localStorage.setItem(a!, id!); window.localStorage.setItem(b!, id!) }, [WORKSHOP_SAVED_BEFORE.key, WORKSHOP_SAVED_BEFORE.mainnetKey, WORKSHOP_SAVED_BEFORE.id])
  await page.reload({ waitUntil: 'domcontentloaded' })
  if (wallet.chainHex) {
    // A wallet on another chain: the top bar offers "Switch to Intuition Testnet" ("Switch network" on a phone) where the wallet's button would be.
    const switchTo = page.getByRole('button', { name: /Switch (to Intuition Testnet|network)/ }).first()
    const modal = page.getByTestId('connect-wallet-modal')
    await expect(async () => {
      if (await switchTo.isVisible()) return
      if (!(await modal.isVisible())) {
        await page.getByRole('button', { name: /Connect Wallet/ }).first().click({ timeout: 3_000 })
        await expect(modal).toBeVisible({ timeout: 3_000 })
      }
      await modal.getByTestId('connect-here').first().click({ timeout: 3_000 })
      await expect(switchTo).toBeVisible({ timeout: 5_000 })
    }).toPass({ timeout: WAIT_CAP * 3 })
  } else await connectFromTopBar(page)
  await page.locator('[data-testid="workshop"][data-status="read"]').waitFor({ timeout: 60_000 })
  if (network === 'mainnet') await page.getByTestId('workshop-tab-mainnet').click()
  await page.locator(`[data-testid="workshop"][data-network="${network}"]`).waitFor({ timeout: WAIT_CAP })
  await page.getByTestId('workshop-entry').first().waitFor({ timeout: WAIT_CAP })
}

async function workshopChecks(page: Page, network: 'testnet' | 'mainnet') {
  await expect(page.getByTestId('workshop-read')).toHaveAttribute('data-status', 'read')
  const readLine = (await page.getByTestId('workshop-read-line').innerText()).trim()
  expect(readLine).toMatch(network === 'testnet' ? /^Read from Intuition Testnet’s MultiVault 0x2Ece8D4d….+ at block \d+, \d{4}-\d\d-\d\d \d\d:\d\d:\d\d UTC\.$/ : /^Read from Intuition mainnet’s MultiVault 0x6E35cF57….+ at block \d+, \d{4}-\d\d-\d\d \d\d:\d\d:\d\d UTC\.$/)
  // The six sections, in the brief's order.
  expect(await page.getByTestId('workshop-section').evaluateAll((els) => els.map((e) => e.getAttribute('data-section')))).toEqual(WORKSHOP_SECTION_ORDER)
  // The core: "is skilled in" and every trust context of the registry, each with a status from the contract.
  const core = page.locator('[data-testid="workshop-section"][data-section="core"]')
  await expect(core.getByTestId('workshop-entry')).toHaveCount(TRUST_CONTEXTS.length + 1)
  // Etap 14l, Part B: the four contexts of Etap 14e are their documents, held on both networks, with the document's own image.
  for (const c of CONTEXTS_V2) {
    const row = core.locator(`[data-testid="workshop-entry"][data-entry="context:${c.name}"]`)
    await expect(row.getByTestId('workshop-expected-id')).toHaveText(contextV2Id(c))
    await expect(row).toHaveAttribute('data-state', 'held')
    await expect(row).toHaveAttribute('data-both', 'both')
    await expect(row.getByTestId('workshop-replaces')).toHaveText(`A document since Etap 14l. Until then this trust context was the plain word “${c.replaces}”, listed under “In use elsewhere”.`)
    // The image is the document's own, drawn from the page's data: a 1024 x 1024 picture, nothing fetched for it.
    const img = row.getByTestId('workshop-image').locator('img')
    await expect(img).toHaveAttribute('src', /^data:image\/jpeg;base64,/)
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => `${el.naturalWidth}x${el.naturalHeight}`)).toBe('1024x1024')
  }
  // The plain words they were: "In use elsewhere (ARP's tree)", read only, held on both networks, nothing to create.
  const elsewhere = page.locator('[data-testid="workshop-section"][data-section="elsewhere"]')
  await expect(elsewhere.getByTestId('workshop-entry')).toHaveCount(FORMER_CONTEXT_ATOMS.length)
  for (const f of FORMER_CONTEXT_ATOMS) {
    const row = elsewhere.locator(`[data-testid="workshop-entry"][data-entry="former:${f.word}"]`)
    await expect(row.getByTestId('workshop-expected-id')).toHaveText(f.termId)
    await expect(row).toHaveAttribute('data-state', 'held')
  }
  await expect(elsewhere.getByTestId('workshop-create-open')).toHaveCount(0)
  const documentStates = await core.locator('[data-testid="workshop-entry"]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-entry')}=${e.getAttribute('data-state')}`))
  await expect(page.locator('[data-testid="workshop-entry"][data-state="unread"]')).toHaveCount(0)
  const skilled = core.locator('[data-testid="workshop-entry"][data-entry="isSkilledIn"]')
  await expect(skilled).toHaveAttribute('data-state', 'held')
  await expect(skilled).toHaveAttribute('data-both', 'both')
  await expect(skilled.getByTestId('workshop-expected-id')).toHaveText(IS_SKILLED_IN.termId)
  await expect(core.locator('[data-testid="workshop-entry"][data-state="held"]')).toHaveCount(TRUST_CONTEXTS.length + 1)
  // The format found on chain, read now: the three canonical predicates are pinned documents, the core's predicate a plain word.
  const formats = await page.getByTestId('workshop-format-probe').evaluateAll((els) => Object.fromEntries(els.map((e) => [e.getAttribute('data-entry'), e.getAttribute('data-format')])))
  expect(formats).toEqual({ trusts: 'pinned', personOpposesAgent: 'pinned', resolvedTo: 'pinned', isSkilledIn: 'word', 'context:AI / Coding': 'pinned' })
  // No status from a label, and none from this browser: the predicate whose id was "pasted" is still not on the network,
  // and the id is listed under "Saved in this browser before".
  await expect(page.getByText('Registered', { exact: true })).toHaveCount(0)
  const pasted = page.locator('[data-testid="workshop-section"][data-section="later"] [data-testid="workshop-entry"][data-entry="agentDelegatedTo"]')
  await expect(pasted).toHaveAttribute('data-state', 'missing')
  await expect(pasted).not.toContainText(WORKSHOP_SAVED_BEFORE.id)
  const saved = page.getByTestId('workshop-saved')
  await expect(saved).toContainText('Saved in this browser before')
  await expect(saved.getByTestId('workshop-saved-row')).toHaveCount(2)
  await expect(saved).toContainText(WORKSHOP_SAVED_BEFORE.id)
  // An atom that only shares a label is its own line, never this atom.
  const different = await page.getByTestId('workshop-different').allInnerTexts()
  for (const line of different) expect(line).toMatch(/^A different atom has (this label|the older label “[^”]+”): 0x[0-9a-f]{64}/)
  // Reuse first: a missing entry lists the atoms with its label, or says there is none, before "Create it".
  const missing = page.locator('[data-testid="workshop-entry"][data-state="missing"]')
  expect(await missing.count(), 'entries with no atom on this network').toBeGreaterThan(0)
  await expect(missing.getByTestId('workshop-reuse')).toHaveCount(await missing.count())
  await expect(missing.getByTestId('workshop-create-open')).toHaveCount(await missing.count())
  const counts = await page.getByTestId('workshop-section-count').allInnerTexts()
  const use = await page.getByTestId('workshop-use-this').count()
  console.log(`workshop ${network}: the core: ${documentStates.join(', ')}`)
  console.log(`workshop ${network}: ${readLine} | ${counts.join(' | ')} | different atoms with a label: ${different.length} | "Use this one": ${use} | formats: ${JSON.stringify(formats)}`)
  await pageFitsViewport(page)
}

async function workshopCreatePanel(page: Page) {
  const panel = page.getByTestId('workshop-reuse').filter({ has: page.getByTestId('workshop-create') })
  // Nothing was opened (testnet holds every atom of the ontology section since 2026-12-19): the picture is that section, complete.
  if (await panel.count() === 0) return withoutFixedChrome(page.locator('[data-testid="workshop-section"][data-section="ontology"]'))
  return withoutFixedChrome(panel.first())
}

/** Testnet: the first atom of Intuition's ontology that mainnet holds and testnet does not, created from the same data. */
async function workshopCreateTestnet(page: Page) {
  await showWorkshop(page, 'testnet')
  const entry = page.locator('[data-testid="workshop-section"][data-section="ontology"] [data-testid="workshop-entry"][data-state="missing"][data-both="mainnet-only"]').first()
  // Once testnet holds every one of them there is nothing to create here: the check says so and reads nothing more.
  if (await entry.count() === 0) return
  await expect(entry.getByTestId('workshop-same-data')).toContainText('Intuition mainnet holds this exact atom. Created here from the same data, it gets the same id.')
  await entry.getByTestId('workshop-create-open').click()
  await entry.getByTestId('workshop-prepare').click()
  await entry.getByTestId('workshop-plan').or(entry.getByTestId('workshop-sim-failed')).first().waitFor({ timeout: 60_000 })
}
async function workshopCreateTestnetChecks(page: Page) {
  const panel = page.getByTestId('workshop-create')
  if (await panel.count() === 0) {
    console.log('workshop create, testnet: testnet holds every atom of the ontology section (nothing to create: no plan, no signature)')
    return
  }
  await expect(panel.getByTestId('workshop-sim-failed')).toHaveCount(0)
  await expect(panel.getByTestId('workshop-pin')).toHaveCount(0) // the document is pinned already: mainnet's atom is the same data
  const total = panel.getByTestId('workshop-total')
  await expect(total).toContainText(/^Creating this atom on Intuition Testnet costs [\d.]+ tTRUST, plus gas: the contract’s creation cost\. Nothing is deposited, so there is no fee\.$/)
  await expect(panel.getByTestId('workshop-sim-shares')).toHaveAttribute('data-shares', '0')
  const said = (await total.innerText()).trim()
  const short = panel.getByTestId('workshop-balance-short')
  if (await short.count()) {
    // The admin wallet's real balance is under the total: the faucet stands where the sign button would be.
    await expect(short.getByTestId('get-ttrust')).toBeVisible()
    await expect(panel.getByTestId('workshop-sign')).toHaveCount(0)
    console.log(`workshop create, testnet (${await panel.getAttribute('data-entry')}): ${said} | the wallet is short: faucet offered, nothing to sign`)
    return
  }
  const sign = panel.getByTestId('workshop-sign')
  await expect(sign).toHaveText('Sign on Intuition Testnet (chain 13579): create 1 atom')
  await expect(sign).toBeEnabled()
  await sign.click()
  await expect(panel.getByTestId('workshop-error')).toHaveText('Not signed. Nothing was sent.', { timeout: 30_000 })
  await expect(panel.getByTestId('workshop-done')).toHaveCount(0)
  console.log(`workshop create, testnet (${await panel.getAttribute('data-entry')}): ${said} | signature refused by the harness wallet: nothing sent`)
}

/** Mainnet: a "For later" predicate (a new document), with the pin service's answer stood in. */
async function workshopCreateMainnet(page: Page, walletOnMainnet: boolean) {
  await showWorkshop(page, 'mainnet', walletOnMainnet ? { chainHex: MAINNET_CHAIN_HEX } : {})
  const entry = page.locator('[data-testid="workshop-section"][data-section="later"] [data-testid="workshop-entry"][data-entry="agentDelegatedTo"]')
  await expect(entry).toHaveAttribute('data-state', 'missing')
  await entry.getByTestId('workshop-create-open').click()
  // No pin service here: the document is refused and nothing is simulated or signed.
  await entry.getByTestId('workshop-prepare').click()
  await expect(entry.getByTestId('workshop-pin')).toHaveAttribute('data-pin', 'error', { timeout: 30_000 })
  await expect(entry.getByTestId('workshop-pin')).toContainText('No pin service is configured')
  await expect(entry.getByTestId('workshop-plan')).toHaveCount(0)
  // The stand-in: the pin answers the address derived from the entry's document.
  const delegated = workshopEntry('agentDelegatedTo')!
  await page.route('**/api/admin/predicates/pin', async (route) => {
    const asked = (route.request().postDataJSON() as { key?: string } | null)?.key
    await route.fulfill(asked === delegated.key
      ? { status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { uri: delegated.payload.data } }) }
      : { status: 400, contentType: 'application/json', body: '{"success":false,"error":"not_a_document_entry"}' })
  })
  await entry.getByTestId('workshop-prepare').click()
  await entry.getByTestId('workshop-plan').or(entry.getByTestId('workshop-sim-failed')).first().waitFor({ timeout: 60_000 })
  if (walletOnMainnet && await entry.getByTestId('workshop-sign').count()) await entry.getByTestId('workshop-sign').click()
  await entry.getByTestId('workshop-create').evaluate((node: HTMLElement, onMainnet: boolean) => {
    const mark = document.createElement('p')
    mark.setAttribute('data-shot-stand-in', '')
    mark.textContent = onMainnet
      ? 'Stand-in: the pin service’s answer, and a wallet that answers mainnet’s chain id (it has no key). The simulation and the total are mainnet’s contract’s.'
      : 'Stand-in: the pin service’s answer is given by the harness. The simulation and the total are mainnet’s contract’s; the wallet is on testnet.'
    mark.style.cssText = 'margin:0 0 12px;padding:6px 10px;border:1px dashed #F59E0B;border-radius:8px;color:#F59E0B;font:600 12px/1.4 ui-sans-serif,system-ui,sans-serif;'
    node.prepend(mark)
  }, walletOnMainnet)
}
async function workshopMainnetChecks(page: Page, walletOnMainnet: boolean) {
  const panel = page.getByTestId('workshop-create')
  await expect(panel).toHaveAttribute('data-network', 'mainnet')
  await expect(panel.getByTestId('workshop-pin')).toHaveAttribute('data-pin', 'match')
  await expect(panel.getByTestId('workshop-sim-failed')).toHaveCount(0)
  const total = panel.getByTestId('workshop-total')
  await expect(total).toContainText(/^Creating this atom on Intuition mainnet costs [\d.]+ TRUST, plus gas: the contract’s creation cost\. Nothing is deposited, so there is no fee\.$/)
  await expect(panel.getByTestId('workshop-sim-shares')).toHaveAttribute('data-shares', '0')
  await expect(panel.getByTestId('get-ttrust')).toHaveCount(0) // no faucet on mainnet
  const said = (await total.innerText()).trim()
  await expect(page.locator('[data-shot-stand-in]')).toBeVisible()
  if (!walletOnMainnet) {
    // A wallet on another chain is offered no sign button at all.
    await expect(panel.getByTestId('workshop-sign')).toHaveCount(0)
    await expect(panel.getByTestId('workshop-confirm')).toHaveCount(0)
    await expect(panel.getByTestId('workshop-wrong-chain')).toHaveText('Your wallet is on Intuition Testnet (chain 13579). The sign button appears when it is on Intuition mainnet (chain 1155).')
    console.log(`workshop create, mainnet, wallet on testnet: ${said} | no sign button`)
    return
  }
  // The confirm names the network and the cost; only its button reaches the wallet, which refuses.
  const confirm = panel.getByTestId('workshop-confirm')
  await expect(confirm).toContainText('Confirm: this is mainnet')
  const cost = (await total.getAttribute('data-total-wei'))!
  const shown = said.match(/costs ([\d.]+) TRUST/)![1]
  expect(BigInt(cost), 'the total is the contract’s').toBeGreaterThan(0n)
  await expect(confirm).toContainText(`You are about to create “delegated to” on Intuition mainnet (chain 1155). It costs ${shown} TRUST plus gas`)
  const yes = panel.getByTestId('workshop-confirm-yes')
  await expect(yes).toHaveText(`Yes, create it on Intuition mainnet for ${shown} TRUST`)
  await yes.click()
  await expect(panel.getByTestId('workshop-error')).toHaveText('Not signed. Nothing was sent.', { timeout: 30_000 })
  await expect(panel.getByTestId('workshop-done')).toHaveCount(0)
  console.log(`workshop create, mainnet, wallet answering chain 1155: ${said} | confirm shown | signature refused by the harness wallet: nothing sent`)
}
/** What the testnet MultiVault answered until 2026-12-15 23:42 UTC (block 9974186): the harness's "last seen". */
const SETUP_SEEN_BEFORE = { minDepositWei: '1000000000000000', atomCostWei: '1000000000001000', tripleCostWei: '1000000000002000', seenAt: '2026-12-15T12:00:00.000Z' }
/**
 * The contract's minimums on /admin/setup (Etap 14g): three values read now with the time read; a browser that
 * saw other values is told which changed, from what to what, until the owner marks them as seen. A read that
 * failed is "couldn't check" with no number.
 */
async function setupContractChecks(page: Page): Promise<string> {
  const state = page.getByTestId('setup-contract-state')
  const tone = await state.getAttribute('data-tone')
  if (tone === 'unknown') {
    await expect(state).toContainText("couldn't check")
    await expect(page.getByTestId('setup-contract-values')).toHaveCount(0)
    return "couldn't check"
  }
  const values = page.getByTestId('setup-contract-values')
  await expect(values.locator('dt')).toHaveText(['Minimum deposit', 'Creating an atom', 'Creating a triple'])
  for (const amount of await values.locator('dd').allInnerTexts()) expect(amount).toMatch(/^\d+(\.\d+)? tTRUST$/)
  await expect(state).toContainText(/Read from the contract \d{4}-\d\d-\d\dT/)
  const now = (await values.innerText()).replace(/\s+/g, ' ')
  const changes = page.getByTestId('setup-contract-changes')
  if (tone === 'warn') {
    await expect(state).toContainText('Changed since you last looked')
    await expect(state).toContainText('Last seen in this browser 2026-12-15T12:00:00.000Z.')
    expect(await changes.locator('li').count(), 'each changed value has its line').toBeGreaterThanOrEqual(1)
    for (const line of await changes.locator('li').allInnerTexts()) expect(line).toMatch(/^.+: [\d.]+ → [\d.]+ tTRUST$/)
    const said = (await changes.locator('li').allInnerTexts()).join(' | ')
    // Only the owner dismisses it: after "Mark these as seen" the same values are no longer a change.
    await page.getByTestId('setup-contract-mark-seen').click()
    await expect(state).toHaveAttribute('data-tone', 'ok')
    await expect(changes).toHaveCount(0)
    await expect(state).toContainText('The same as this browser saw')
    return `changed (${said}), then seen: ${now}`
  }
  // The contract answers the old values again: nothing to say.
  await expect(changes).toHaveCount(0)
  return `same as seen: ${now}`
}
async function adminSetupChecks(page: Page) {
  await onePurposeLine(page)
  const contractSaid = await setupContractChecks(page)
  const lines: string[] = []
  for (const name of ['pinger', 'upstash', 'pinning', 'walletconnect', 'github']) {
    const state = page.getByTestId(`setup-${name}-state`)
    const tone = await state.getAttribute('data-tone')
    expect(tone, `${name}: a state, not the spinner`).toMatch(/^(ok|warn|unknown)$/)
    const text = (await state.innerText()).replace(/\s+/g, ' ').trim()
    // A check that could not be made says so and is never green.
    if (tone === 'unknown') expect(text, name).toContain("couldn't check")
    if (text.includes("couldn't check")) expect(tone, name).toBe('unknown')
    lines.push(`${name}: ${text}`)
  }
  const pinger = page.getByTestId('setup-pinger-state')
  if ((await pinger.getAttribute('data-tone')) === 'warn') {
    await expect(pinger).toContainText('No pinger seems to be running')
    await expect(page.getByTestId('setup-pinger-how')).toContainText('GET https://agentscore-gilt.vercel.app/api/v1/stats')
    await expect(page.getByTestId('setup-pinger-how')).toContainText('GET https://agentscore-gilt.vercel.app/api/v1/agents/page')
    await expect(page.getByTestId('setup-pinger-how')).toContainText('Every 10 minutes.')
  } else {
    await expect(page.getByTestId('setup-pinger-how')).toHaveCount(0)
  }
  if ((await page.getByTestId('setup-upstash-state').innerText()).startsWith('not connected')) {
    await expect(page.getByTestId('setup-upstash-state')).toContainText('The snapshot is off and gateCalls7d is null.')
    await expect(page.getByTestId('setup-upstash-steps').locator('li')).toHaveCount(3)
  }
  if ((await page.getByTestId('setup-pinning-state').innerText()).startsWith('none set')) {
    await expect(page.getByTestId('setup-pinning-state')).toContainText('New items cannot be created. Items with an atom work.')
    await expect(page.getByTestId('setup-test-pin-result')).toContainText('No pin service is configured, so nothing was pinned.')
    await expect(page.getByTestId('setup-test-pin-result')).not.toContainText('match')
  }
  await expect(page.getByTestId('setup-test-pin')).toBeEnabled()
  await expect(page.getByTestId('setup-checked-at')).toHaveText(/^Checked \d{4}-\d\d-\d\dT/)
  // Names and states only: nothing on the page looks like a token or a key.
  const all = await page.getByTestId('setup-admin').innerText()
  expect(all, 'no value of a variable on the page').not.toMatch(/eyJ[A-Za-z0-9_-]{10,}|Bearer |upstash\.io|[A-Za-z0-9_-]{32,}/)
  // Etap 14h: the seed tools with no atom, the contract's answer; nothing to sign before the documents are pinned.
  const seeds = page.getByTestId('setup-seed-atoms')
  await expect(seeds).not.toHaveAttribute('data-state', 'reading', { timeout: WAIT_CAP })
  let seedsSaid = "couldn't check"
  if ((await seeds.getAttribute('data-state')) === 'read' && await page.getByTestId('seed-atoms-none').count()) {
    // Etap 14j: every seed has its atom (the owner created the missing ones): one line, and nothing to prepare or sign.
    await expect(page.getByTestId('seed-atoms-prepare')).toHaveCount(0)
    await expect(page.getByTestId('seed-atoms-sign')).toHaveCount(0)
    seedsSaid = (await page.getByTestId('seed-atoms-none').innerText()).trim()
  } else if ((await seeds.getAttribute('data-state')) === 'read') {
    const count = page.getByTestId('seed-atoms-count')
    await expect(count).toHaveAttribute('data-all', String(SEED_ENTRIES.length))
    const missing = Number(await count.getAttribute('data-missing'))
    await expect(page.getByTestId('seed-atom')).toHaveCount(missing)
    await expect(page.getByTestId('seed-atoms-prepare')).toBeEnabled()
    await expect(page.getByTestId('seed-atoms-sign')).toHaveCount(0)
    seedsSaid = (await count.innerText()).trim()
  } else {
    await expect(page.getByTestId('seed-atoms-unread')).toContainText("couldn't check")
  }
  // Where "last seen" is kept: this harness has no store, so it is this browser, and the page says so.
  if ((await page.getByTestId('setup-contract-state').getAttribute('data-tone')) !== 'unknown') await expect(page.getByTestId('setup-contract-where')).toHaveAttribute('data-where', 'browser')
  console.log(`admin setup: ${lines.join(' | ')} | contract: ${contractSaid} | seeds: ${seedsSaid}`)
  await pageFitsViewport(page)
  await phoneEndOfPage(page, page.getByTestId('setup-refresh'))
}

async function adminFeesUnread(page: Page) {
  await expect(page.getByTestId('fees-unread')).toContainText('Can’t read the fee right now.')
  await expect(page.getByTestId('fee-fixed')).toHaveCount(0)
  await expect(page.getByTestId('fee-sign')).toBeDisabled()
}

/**
 * The badge as a README shows it: an <img>, drawn large on a plain ground (test-side only — the
 * harness shoots pages, and the badge is an image).
 */
async function showBadge(page: Page, src: string) {
  await page.getByTestId('check-form').waitFor({ timeout: WAIT_CAP })
  await page.evaluate((src) => {
    const box = document.createElement('div')
    box.setAttribute('data-testid', 'shot-badge')
    box.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;padding:24px;background:#0d1117;'
    const img = document.createElement('img')
    img.src = src
    img.alt = ''
    img.style.cssText = 'display:block;height:40px;max-width:calc(100vw - 48px);'
    box.appendChild(img)
    document.body.appendChild(box)
  }, src)
  await expect.poll(() => page.locator('[data-testid="shot-badge"] img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), { timeout: WAIT_CAP }).toBe(true)
}

/** The badge route answers an SVG image whose words are its accessible name, with the cache it promises. */
async function badgeSays(page: Page, src: string, words: RegExp, cacheControl: string) {
  const res = await page.request.get(src)
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toBe('image/svg+xml; charset=utf-8')
  expect(res.headers()['cache-control']).toBe(cacheControl)
  const label = (await res.text()).match(/aria-label="([^"]*)"/)?.[1] ?? ''
  expect(label, 'the badge\'s words').toMatch(words)
}

/** No footer link or button is the top element anywhere on screen while the agent modal is open. */
async function modalCoversFooter(page: Page) {
  const onTop = await page.evaluate(() => {
    const footer = document.querySelector('[data-testid="site-footer"]')
    if (!footer) return ['no footer']
    return [...footer.querySelectorAll('a, button')].filter((el) => {
      const b = el.getBoundingClientRect()
      if (b.width === 0 || b.bottom <= 0 || b.top >= window.innerHeight) return false
      const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
      return top === el || el.contains(top)
    }).map((el) => (el.textContent ?? '').trim())
  })
  expect(onTop, 'footer links painted over the open modal').toEqual([])
}

/** Etap 9: open the registry section ("Registry agents: nobody has spoken yet") if the list is in sections and it is closed. */
async function openUntrusted(page: Page) {
  const toggle = page.getByTestId('agents-untrusted-toggle')
  if ((await toggle.count()) === 0) return
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await clickUntil(toggle, () => expect(toggle).toHaveAttribute('aria-expanded', 'true', { timeout: 2_000 }))
  }
}

/**
 * Etap 9, three sections since Etap 10b: "People have spoken (N + items)" with N agent cards, every
 * one of them trusted, and the items somebody has spoken about; "Tools people use" (the seeds
 * nobody has spoken about); then the registry's agents, collapsed. The header's counts stay the
 * agents' full totals: N + M = the results line's count.
 */
async function twoSections(page: Page) {
  const trusted = page.getByTestId('agents-trusted')
  if ((await trusted.count()) === 0) return // who trusts some row wasn't read: one list, no claim
  const n = Number(await trusted.getAttribute('data-count'))
  const spokenItems = Number(await trusted.getAttribute('data-items'))
  await expect(trusted.locator('h2')).toHaveText(`People have spoken (${n + spokenItems})`)
  await expect(trusted.getByTestId('item-tile')).toHaveCount(spokenItems)
  // The three sections, in the plan's order.
  const order = await page.locator('[data-testid="agents-trusted"], [data-testid="items-quiet"], [data-testid="agents-untrusted"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.testid))
  expect(order, 'people → tools → registry').toEqual(['agents-trusted', 'items-quiet', 'agents-untrusted'])
  await expect(trusted.locator('[data-term-id]')).toHaveCount(n)
  const lines = await trusted.getByTestId('row-people').allInnerTexts()
  for (const l of lines) expect(l, 'a row says what people say of it').toMatch(/^((Disputed\b.*)?\d+ (person says|people say) it (works|didn’t work)|Its builder says it works)/)
  // Only AgentScore's own row may speak of its builder (2026-12-30).
  for (const row of await trusted.getByTestId('item-tile').filter({ hasText: 'Its builder says it works' }).all()) await expect(row).toHaveAttribute('data-address', /^github\.com\/kryptoremontier\/agentscore$/i)
  const untrusted = page.getByTestId('agents-untrusted')
  const m = (await untrusted.count()) ? Number(await untrusted.getAttribute('data-count')) : 0
  if (m > 0) {
    await expect(page.getByTestId('agents-untrusted-toggle')).toHaveText(`Registry agents: nobody has spoken yet (${m})`)
    await expect(page.getByTestId('agents-untrusted-toggle')).toHaveAttribute('aria-expanded', 'false')
    await expect(untrusted.locator('[data-term-id]'), 'collapsed').toHaveCount(0)
  }
  const total = Number(await page.getByTestId('agents-status').getAttribute('data-total'))
  expect(n + m, 'the two sections are the whole list, and the status line counts all of it').toBe(total)
  // No money on a row: no backing number, no shares, no wallets (Etap 18).
  const rows = await page.locator('[data-testid="agent-row"], [data-testid="item-tile"]').allInnerTexts()
  for (const r of rows) expect(r).not.toMatch(/tTRUST|backing|shares|wallets?\b/i)
  await expect(page.getByTestId('list-column').getByTestId('backing-score')).toHaveCount(0)
}

/** The second section, opened: its rows are there, none of them trusted. */
async function untrustedOpened(page: Page) {
  const untrusted = page.getByTestId('agents-untrusted')
  if ((await untrusted.count()) === 0) return
  const m = Number(await untrusted.getAttribute('data-count'))
  await expect(untrusted.locator('[data-term-id]')).toHaveCount(Math.min(m, 48))
  const lines = await untrusted.getByTestId('row-people').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.state))
  expect(lines.every((s) => s === 'none'), 'every row there: nobody trusts it yet').toBe(true)
}

async function oneAttestCta(page: Page) {
  const ctas = page.locator('[data-testid="attest-cta"]')
  await expect(ctas, 'attest CTAs in the DOM').toHaveCount(1)
  await expect(ctas.first(), 'the one attest CTA is visible').toBeVisible()
}

/** We never push a side: the two answers have the map's words, one look and one size (2026-12-30). */
async function sidesWeighTheSame(page: Page) {
  const [trust, against] = [page.getByTestId('attest-cta').first(), page.getByTestId('against-cta').first()]
  await expect(trust).toHaveText('Trust: it worked')
  await expect(against).toHaveText('Against: it didn’t')
  const look = (el: Element) => {
    const s = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    return [s.color, s.backgroundColor, s.borderColor, s.borderWidth, s.fontSize, s.fontWeight, s.boxShadow, Math.round(r.width), Math.round(r.height), Math.round(r.top)].join(' | ')
  }
  await page.mouse.move(0, 0)
  await expect.poll(async () => (await trust.evaluate(look)) === (await against.evaluate(look)), { message: 'Trust and Against look the same' }).toBe(true)
}

/**
 * Etap 12f: on an agent page and the modal the pair is Trust and Against — under the people on
 * desktop, in the bar at the bottom on a phone ("Used X? Did it work?" first, an opaque ground, standing on the nav).
 */
async function sayPair(page: Page, project: string) {
  const against = page.locator('[data-testid="against-cta"]')
  await expect(against, 'Against CTAs in the DOM').toHaveCount(1)
  await sidesWeighTheSame(page)
  if (project === 'mobile') {
    const bar = page.getByTestId('say-bar')
    await expect(bar.getByTestId('say-bar-ask')).toHaveText(/^Used .+\? Did it work\?$/)
    await expect(bar.getByTestId('attest-cta')).toBeVisible()
    await expect(bar.getByTestId('against-cta')).toBeVisible()
    const fit = await bar.evaluate((el) => {
      const nav = document.querySelector('[data-testid="bottom-nav"]')!.getBoundingClientRect()
      const r = el.getBoundingClientRect()
      return { gap: Math.round(nav.top - r.bottom), ground: getComputedStyle(el).backgroundColor }
    })
    expect(fit.gap, 'the bar stands on the nav').toBe(0)
    expect(fit.ground, 'an opaque ground: no page text shows through').toMatch(/^rgb\(/)
  } else {
    const head = page.locator('[data-testid="people-block"] [data-testid="people-say"]')
    await expect(head.getByTestId('attest-cta')).toBeVisible()
    await expect(head.getByTestId('against-cta')).toBeVisible()
  }
}

/**
 * Etap 5a: the profile tells the modal's story — its stat row (attesters, domains, tTRUST attested,
 * reports) and Backers line read exactly as the /agents modal's for the same agent. Runs on the
 * profile, then opens the modal in the same page.
 */
async function statRowMatchesModal(page: Page, key: keyof typeof AGENTS) {
  const rowOf = async (root: Locator) => {
    await expect(root.getByTestId('backers-line')).toHaveText(BACKING_READ, { timeout: WAIT_CAP })
    await expect(root.locator('[data-testid="stat-box"] p', { hasText: /^—$/ })).toHaveCount(0, { timeout: WAIT_CAP })
    const boxes = (await root.getByTestId('stat-box').allTextContents()).map((t) => t.replace(/\s+/g, ' ').trim())
    return { boxes, backers: ((await root.getByTestId('backers-line').textContent()) ?? '').trim() }
  }
  const profile = await rowOf(page.getByTestId('stat-row'))
  await page.goto(`${ROUTES.agents}?open=${AGENTS[key]}`, { waitUntil: 'domcontentloaded' })
  await modalReady(page)
  const modal = await rowOf(modalLocator(page).getByTestId('stat-row'))
  expect(profile, `${key}: the profile's stat row = the modal's`).toEqual(modal)
}

/**
 * Etap 5b: the list opens on "Most trusted" (`?sort=vouched`) — people first. The first cards are the
 * agents people trust, most people first; the top five are logged for the report.
 */
async function mostVouchedFirst(page: Page) {
  await listChoices(page)
  await expect(page.getByRole('combobox', { name: 'Sort' })).toHaveValue('vouched')
  await listChoices(page, false)
  const top = await page.locator('[data-term-id]').evaluateAll((cards) => cards.slice(0, 5).map((c) => ({
    name: (c.querySelector('[data-testid="row-name"]') as HTMLElement | null)?.innerText.trim() ?? '',
    line: (c.querySelector('[data-testid="row-people"]') as HTMLElement | null)?.innerText.trim() ?? '',
  })))
  console.log(`most trusted, top 5: ${JSON.stringify(top)}`)
  // Whoever people trust comes before anyone nobody trusts.
  const trusted = top.map((t) => / says? it /.test(t.line))
  expect(trusted.indexOf(false) === -1 || !trusted.slice(trusted.indexOf(false)).includes(true), 'a trusted agent after an untrusted one').toBe(true)
}

/** Wallet disconnected: the visible Attest CTA opens the connect modal; no native dialog fires. */
async function attestClickOpensConnectModal(page: Page) {
  await modalReady(page)
  const dialogs: string[] = []
  page.on('dialog', (d) => { dialogs.push(d.message()); void d.dismiss() })
  await page.locator('[data-testid="attest-cta"]').filter({ visible: true }).first().click()
  await expect(page.getByTestId('connect-wallet-modal')).toBeVisible({ timeout: WAIT_CAP })
  await expect(page.getByTestId('connect-wallet-modal')).toContainText('Connect a wallet to trust Luda.')
  expect(dialogs, 'no native browser dialog').toEqual([])
}

function modalLocator(page: Page) {
  return page.locator('div.fixed.inset-0.overflow-y-auto').filter({ has: page.getByTestId('agent-details') }).first()
}

/**
 * The modal is a fixed, internally-scrolling overlay — a page screenshot only
 * gets its first screen. Un-fix it (test-side styling only) so the element
 * screenshot has the modal's full height.
 *
 * Fixed chrome outside the modal (site header, bottom nav, the attest sticky bar) is hidden for
 * this capture and restored after it (window.__restoreShotChrome): Playwright scrolls a tall
 * element to the viewport top, where the fixed header painted over the modal's first 80 px — the
 * "header over the modal title" in earlier PNGs was that, not the page (Etap 5a; at normal scroll
 * the modal's scroll container starts below the header — modalTitleClearsHeader).
 */
async function unfixModal(page: Page): Promise<Locator> {
  const modal = modalLocator(page)
  if ((await modal.count()) === 0) throw new Error('modal not open')
  await modal.evaluate((el: HTMLElement) => {
    const hidden: HTMLElement[] = []
    for (const node of document.body.querySelectorAll<HTMLElement>('*')) {
      if (el.contains(node) || node.contains(el)) continue
      const pos = getComputedStyle(node).position
      if (pos === 'fixed' || pos === 'sticky') {
        node.setAttribute('data-shot-hidden', '')
        hidden.push(node)
      }
    }
    // !important on the element AND its descendants, transitions off: `transition-all` (the navbar,
    // the sticky bar's button) would otherwise keep them visible through the capture.
    const style = document.createElement('style')
    style.textContent = '[data-shot-hidden], [data-shot-hidden] * { visibility: hidden !important; transition: none !important; }'
    document.head.appendChild(style)
    ;(window as unknown as { __restoreShotChrome?: () => void }).__restoreShotChrome = () => {
      style.remove()
      for (const n of hidden) n.removeAttribute('data-shot-hidden')
    }
  })
  await modal.evaluate((el: HTMLElement) => {
    Object.assign(el.style, {
      position: 'absolute', inset: 'auto', top: getComputedStyle(el).top, left: '0', width: '100%',
      height: 'auto', overflow: 'visible', backgroundAttachment: 'scroll',
    })
    document.body.style.overflow = ''
    window.scrollTo(0, 0)
  })
  return modal
}

/**
 * Elements inside `root` that reach past the viewport's left or right edge (a phone
 * would clip them or scroll sideways). Only the outermost offender of a subtree is
 * listed. `[]` = everything fits.
 */
async function pastViewportEdges(root: Locator): Promise<string[]> {
  return root.evaluate((el) => {
    const w = window.innerWidth
    const over = (r: DOMRect) => r.width > 0 && (r.left < -0.5 || r.right > w + 0.5)
    const out: string[] = []
    for (const node of el.querySelectorAll('*')) {
      const r = node.getBoundingClientRect()
      if (!over(r)) continue
      const parent = node.parentElement
      if (parent && parent !== el && over(parent.getBoundingClientRect())) continue
      out.push(`<${node.tagName.toLowerCase()}> ${Math.round(r.left)}..${Math.round(r.right)} px "${(node.textContent ?? '').trim().slice(0, 40)}"`)
    }
    return out.slice(0, 8)
  })
}

/**
 * Etap 5a: at normal scroll the open modal's title sits below the fixed site header — nothing of
 * the header covers it.
 */
async function modalTitleClearsHeader(page: Page) {
  const title = modalLocator(page).locator('h2, h3').first()
  const titleBox = (await title.boundingBox())!
  const headerBottom = await page.evaluate(() => {
    const nav = [...document.querySelectorAll<HTMLElement>('nav')].find((n) => getComputedStyle(n).position === 'fixed' && n.getBoundingClientRect().top <= 0)
    return nav ? nav.getBoundingClientRect().bottom : 0
  })
  expect(titleBox.y, `modal title (top ${Math.round(titleBox.y)} px) below the header (bottom ${Math.round(headerBottom)} px)`).toBeGreaterThanOrEqual(headerBottom)
}

/**
 * Etap 5a, phones: inside the ATTESTED section no text overlaps other text (the domain icon ran
 * into the attester count: "⛓1attester"), and every domain name shows — not truncated to nothing.
 */
async function peopleTextNoOverlap(scope: Locator) {
  // Etap 12f: the People block — the same rule, and nothing cut; since Etap 18 its full record too, once its row is open.
  await openRows(scope)
  const sections = scope.locator('[data-testid="people-block"], [data-testid="people-record"]')
  for (const section of await sections.all()) {
  const problems = await section.evaluate((root) => {
    const boxes: Array<{ t: string; r: DOMRect }> = []
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? '').trim()
      if (!text) continue
      const range = document.createRange()
      range.selectNodeContents(n)
      for (const r of range.getClientRects()) if (r.width > 0 && r.height > 0) boxes.push({ t: text.slice(0, 24), r })
    }
    const out: string[] = []
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i].r, b = boxes[j].r
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (ox > 1 && oy > 1) out.push(`"${boxes[i].t}" overlaps "${boxes[j].t}"`)
      }
    }
    for (const name of root.querySelectorAll<HTMLElement>('[data-testid="people-context"], [data-testid="person-name"]')) {
      if (name.getBoundingClientRect().width < 20 || name.scrollWidth > name.clientWidth + 1) out.push(`cut: "${name.textContent ?? ''}"`)
    }
    return out.slice(0, 8)
  })
  expect(problems, 'People block: overlapping or cut text').toEqual([])
  await amountSmallerThanCounts(section)
  }
}

/**
 * Etap 12f: a tTRUST amount is never drawn larger than a people count — the amount line is smaller than the
 * people line and every trust context's count, and it is muted.
 */
async function amountSmallerThanCounts(scope: Locator) {
  const sizes = await scope.evaluate((root) => {
    const px = (el: Element) => parseFloat(getComputedStyle(el).fontSize)
    const all = (id: string) => [...root.querySelectorAll(`[data-testid="${id}"]`)].map(px)
    const own = (id: string) => (root.matches(`[data-testid="${id}"]`) ? [px(root)] : [])
    return { line: [...all('people-line'), ...own('people-line')], counts: all('people-group-count'), amounts: all('people-amount') }
  })
  const smallestCount = Math.min(...sizes.line, ...sizes.counts)
  // Etap 18: nothing is under 14 px, so an amount and a count can be the same size; the people line never is.
  for (const a of sizes.amounts) expect(a, `an amount (${a}px) drawn larger than a people count (${smallestCount}px)`).toBeLessThanOrEqual(smallestCount)
  for (const l of sizes.line) for (const a of sizes.amounts) expect(a, 'an amount drawn as large as the people line').toBeLessThan(l)
}

/**
 * Etap 12f: a seal shows the whole name and the whole trust context — nothing in it is cut with "…" (an
 * ellipsis by CSS, or text wider than its box). The short address's own "…" is the address, not a cut.
 */
async function sealsWhole(scope: Locator) {
  const row = scope.locator('[data-testid="seal-row"][data-size="lg"]').first()
  if ((await row.count()) === 0) return
  const cut = await row.evaluate((root) => {
    const out: string[] = []
    for (const el of root.querySelectorAll<HTMLElement>('[data-testid="person-name"], [data-testid="seal-contexts"] span, [data-testid="seal-open"]')) {
      const cs = getComputedStyle(el)
      if (cs.textOverflow === 'ellipsis' || el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) out.push(el.textContent ?? '')
    }
    return out
  })
  expect(cut, 'a seal cuts a name or a trust context').toEqual([])
}

/** Etap 5a, phones: the profile never scrolls sideways, nothing in it reaches past the viewport, ATTESTED reads clean. */
async function profileFitsPhone(page: Page, project: string) {
  if (project !== 'mobile') return
  const width = page.viewportSize()!.width
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'the page scrolls sideways').toBeLessThanOrEqual(width)
  // Past the edge AND visible: overflow a clipping ancestor hides (the footer's decorative glow) is not seen.
  const visiblyPast = await page.evaluate(() => {
    const w = window.innerWidth
    const past = (r: DOMRect) => r.width > 0 && (r.left < -0.5 || r.right > w + 0.5)
    const clipped = (el: Element) => {
      for (let a = el.parentElement; a; a = a.parentElement) {
        const ox = getComputedStyle(a).overflowX
        if ((ox === 'hidden' || ox === 'clip') && !past(a.getBoundingClientRect())) return true
      }
      return false
    }
    const out: string[] = []
    for (const node of document.body.querySelectorAll('*')) {
      const r = node.getBoundingClientRect()
      if (!past(r) || clipped(node)) continue
      const p = node.parentElement
      if (p && past(p.getBoundingClientRect()) && !clipped(p)) continue
      out.push(`<${node.tagName.toLowerCase()}> ${Math.round(r.left)}..${Math.round(r.right)} px "${(node.textContent ?? '').trim().slice(0, 40)}"`)
    }
    return out.slice(0, 8)
  })
  expect(visiblyPast, `elements past the ${width} px viewport`).toEqual([])
  await peopleTextNoOverlap(page.locator('main'))
  await sealsWhole(page.locator('main'))
  // Etap 12f: the bar at the bottom ("Used it?" Trust · Against) is held to the Etap 12b rule, to the end of the page.
  await phoneEndOfPage(page)
}

/**
 * Phones only (4b-list §6 #1, #5): every modal tab is on screen, at least 44 px tall and
 * clickable (clicking selects it), and on every tab no element reaches past the viewport.
 */
async function modalFitsPhone(page: Page, project: string) {
  if (project !== 'mobile') return
  const modal = modalLocator(page)
  await peopleTextNoOverlap(modal)
  await sealsWhole(modal)
  const width = page.viewportSize()!.width
  const tabs = modal.getByRole('tab')
  await expect(tabs).toHaveCount(4)
  for (const tab of await tabs.all()) {
    const name = (await tab.textContent())?.trim()
    await tab.scrollIntoViewIfNeeded()
    await expect(tab, `tab "${name}" visible`).toBeVisible()
    const box = (await tab.boundingBox())!
    expect(box.x, `tab "${name}" starts on screen`).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width, `tab "${name}" ends on screen`).toBeLessThanOrEqual(width)
    expect(box.height, `tab "${name}" is a ≥44 px target`).toBeGreaterThanOrEqual(44)
    await tab.click()
    await expect(tab, `tab "${name}" selected after a click`).toHaveAttribute('aria-selected', 'true')
    await settle(page).catch(() => {}) // measure the tab's loaded content where it loads in time
    expect(await pastViewportEdges(modal), `tab "${name}": elements past the ${width} px viewport`).toEqual([])
  }
}

/**
 * The list view carries the grid card's information (Etap 4b-finish commit 4): for Dackie,
 * Luda and OPEN CLAW the list row and the grid card print the same attester line, and the
 * list row shows the whole name inside the viewport (it used to collapse to one character).
 * Runs in list view (the shot's state), then switches to the grid.
 */
async function gridListParity(page: Page, _project: string) {
  const ids = Object.values(AGENTS)
  const lines = (sel: string) => page.evaluate(({ ids, sel }) => ids.map((id) => {
    const row = document.querySelector(`${sel}[data-term-id="${id}"]`)
    const line = row?.querySelector('[data-testid="row-people"]') as HTMLElement | null
    return line ? `${line.dataset.state}: ${line.innerText.trim()}` : 'no row'
  }), { ids, sel })

  const inList = await lines('[data-row="list"]')
  const names = await page.evaluate((ids) => ids.map((id) => {
    const p = document.querySelector(`[data-row="list"][data-term-id="${id}"] [data-testid="row-name"]`) as HTMLElement | null
    if (!p) return 'no row'
    const r = p.getBoundingClientRect()
    return p.scrollWidth <= p.clientWidth + 1 && r.left >= 0 && r.right <= window.innerWidth ? 'whole' : `cut: ${Math.round(r.width)} px wide, text ${p.scrollWidth} px`
  }), ids)
  expect(names, 'list rows show the whole name').toEqual(ids.map(() => 'whole'))

  await listChoices(page)
  await page.getByRole('button', { name: 'Grid', exact: true }).click()
  await expect(page.locator('[data-row="list"]')).toHaveCount(0)
  const inGrid = await lines('[data-row="grid"]')
  expect(inList, 'the same line in one column and in two').toEqual(inGrid)
  for (const l of inList) expect(l, 'a read answer, not the loading state').not.toMatch(/^(loading|no row)/)
}

/**
 * The first card is on the first screen (Etap 4b-finish commit 5; 4b-list §6 #4): with the page
 * scrolled to the top, the first card's name ends above the fold — the viewport's bottom, or
 * the top of a fixed bar covering it (the phone's bottom nav).
 */
async function firstCardAboveFold(page: Page, _project: string) {
  const r = await page.evaluate(() => {
    window.scrollTo(0, 0)
    const card = document.querySelector('[data-testid="agent-row"], [data-testid="item-tile"]')
    const name = card?.querySelector('[data-testid="row-name"]')
    if (!card || !name) return null
    const bars = [...document.querySelectorAll('body *')].filter((el) => {
      const cs = getComputedStyle(el)
      const b = el.getBoundingClientRect()
      return cs.position === 'fixed' && b.height > 0 && b.height < 200 && b.bottom >= window.innerHeight - 1 && b.top > window.innerHeight / 2
    })
    const fold = Math.min(window.innerHeight, ...bars.map((el) => el.getBoundingClientRect().top))
    return { cardTop: Math.round(card.getBoundingClientRect().top), nameBottom: Math.round(name.getBoundingClientRect().bottom), fold: Math.round(fold) }
  })
  expect(r, 'a first card exists').not.toBeNull()
  expect(r!.cardTop, `first card starts on screen (fold at ${r!.fold} px)`).toBeGreaterThanOrEqual(0)
  expect(r!.nameBottom, `first card's name above the fold at ${r!.fold} px`).toBeLessThanOrEqual(r!.fold)
}

/**
 * The list (Etap 17 on a phone, Etap 18 at every width): the title says what people trust, what they have spoken about is first, then the search and
 * one Filters button, then the rest; the registry's total last. A search comes to the top with its results.
 */
async function listOrder(page: Page) {
  await expect(page.locator('h1')).toHaveText('What people trust')
  await expect(page.locator('[data-page-purpose]').first()).toBeVisible()
  await readable(page, 'the list')
  // The first screen answers "What do people trust?": the first row says who says what, whole.
  await expect(page.getByTestId('row-people').first()).toBeInViewport({ ratio: 1 })
  const y = async (l: Locator) => (await l.boundingBox())!.y
  const places = [page.getByTestId('agents-trusted'), page.getByTestId('list-search'), page.getByTestId('items-quiet'), page.getByTestId('agents-untrusted'), page.getByTestId('agents-status')]
  const tops = await Promise.all(places.map(y))
  expect(tops, 'spoken → search → tools → registry → its total').toEqual([...tops].sort((a, b) => a - b))
  await expect(page.locator('[data-testid="ready-lists"]:visible, [data-testid="browse-kind"]:visible, select:visible, [role="tablist"]:visible')).toHaveCount(0)
  await expect(page.getByTestId('browse-open')).toHaveText('Filters')
  // Typing in it: the field stays where the person is looking, and its results are right under it.
  const box = page.getByPlaceholder('Search a name or an address')
  await box.scrollIntoViewIfNeeded()
  await box.pressSequentially('luda')
  await expect(page.getByTestId('list-column')).toHaveAttribute('data-filtered', 'yes')
  await page.waitForTimeout(400)
  await expect(box).toBeInViewport({ ratio: 1 })
  expect(await y(box)).toBeGreaterThan(56) // under the header, not behind it
  await expect(page.getByTestId('agent-row').first()).toBeInViewport()
  expect(await y(box)).toBeLessThan(await y(page.getByTestId('agent-row').first()))
  await box.fill('')
  await expect(page.getByTestId('list-column')).toHaveAttribute('data-filtered', 'no')
  await page.waitForTimeout(400)
  await expect(box, 'and it stays there when the search is cleared').toBeInViewport({ ratio: 1 })
}

/**
 * Origin tab counts are the status line's corpus totals (one source, lib/agent-list.ts corpusTotals).
 * Etap 6: the line prints the total ("272 agents, live"); its per-origin counts ride on data-*.
 */
async function originTabsMatchHeader(page: Page, _project: string) {
  await listChoices(page)
  const status = page.getByTestId('agents-status')
  const a = await status.getAttribute('data-agentscore')
  const e = await status.getAttribute('data-erc8004')
  expect(await status.getAttribute('data-total'), 'status line total = AgentScore + ERC-8004').toBe(String(Number(a) + Number(e)))
  expect(await status.innerText()).toMatch(new RegExp(`^${Number(a) + Number(e)} agents, `))
  const count = async (name: RegExp) => (await page.getByRole('tablist', { name: 'Origin' }).getByRole('tab', { name }).innerText()).match(/(\d+)\s*$/)?.[1]
  expect(await count(/^AgentScore/), 'AgentScore tab = header').toBe(a)
  expect(await count(/^ERC-8004/), 'ERC-8004 tab = header').toBe(e)
  expect(await count(/^All/), 'All tab = AgentScore + ERC-8004').toBe(String(Number(a) + Number(e)))
}

/**
 * The quality dropdown lists "All" and all six buckets, always; a bucket with no rows is
 * disabled and shows its 0 — never hidden.
 */
async function qualityDropdownListsEveryBucket(page: Page, _project: string) {
  await listChoices(page)
  const options = await page.getByRole('combobox', { name: 'Backing level' }).locator('option').evaluateAll((els) =>
    els.map((o) => ({ value: (o as HTMLOptionElement).value, text: o.textContent ?? '', disabled: (o as HTMLOptionElement).disabled })))
  expect(options.map((o) => o.value)).toEqual(['all', 'excellent', 'good', 'moderate', 'low', 'critical', 'unrated'])
  for (const o of options) {
    const n = Number(o.text.match(/\((\d+)\)$/)?.[1])
    expect(Number.isInteger(n), `"${o.text}" shows its count`).toBe(true)
    expect(o.disabled, `"${o.text}" disabled exactly when empty`).toBe(o.value !== 'all' && n === 0)
  }
}


// ─── Etap 12: one product, two honest warnings, backing in two plain lines ──────────────────────────

/** A route that left the menu: answered by a redirect to where it lives now (never a 404). */
async function redirectedTo(page: Page, url: RegExp, scrolledTo?: string) {
  await expect(page).toHaveURL(url)
  if (scrolledTo) {
    const box = await page.getByTestId(scrolledTo).boundingBox()
    console.log(`redirect ${page.url()}: "${scrolledTo}" at y=${box?.y}`)
    expect(box, `${scrolledTo} is on the page`).not.toBeNull()
  }
}

/** /archive: every frozen section, one line and one link each; the footer's one "Archive" link opens it. */
async function archiveChecks(page: Page) {
  const rows = page.getByTestId('archive-section')
  await expect(rows).toHaveCount(9)
  const names = await rows.locator('p.font-semibold').allInnerTexts()
  expect(names).toEqual(['Skills', 'Declared topics', 'Claims', 'Create claim', 'Evaluators', 'Leaderboard', 'IntuForge', 'Older documentation', 'Register an agent or a skill'])
  for (let i = 0; i < 9; i++) await expect(rows.nth(i).locator('a')).toHaveCount(1)
  await expect(page.getByTestId('footer-more').getByRole('link', { name: 'Archive', exact: true })).toHaveAttribute('href', '/archive')
  await pageFitsViewport(page)
}

async function standInWarningsCardReady(page: Page) {
  await standInCardReady(page)
  await openRow(page, 'row-events')
  await page.getByTestId('honest-warnings').waitFor({ timeout: WAIT_CAP })
}
/** STAND-IN. Both warnings on the card, each only because it is true; the people count is untouched. */
async function standInWarningsCard(page: Page) {
  const lines = page.getByTestId('check-result').getByTestId('honest-warning')
  await expect(lines).toHaveCount(2)
  const text = (await lines.allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim())
  expect(text.some((t) => /The share price is 12% below its peak: early holders have redeemed\./.test(t)), text.join(' | ')).toBe(true)
  expect(text.some((t) => /One wallet holds 72% of this side\./.test(t)), text.join(' | ')).toBe(true)
  await expect(page.getByTestId('people-line')).toHaveText('Disputed. 3 people say it works. 2 say it didn’t.')
  console.log(`STAND-IN, warnings on the card: ${text.join(' | ')}`)
}

async function openStandInTrustDialog(page: Page) {
  await installMockWallet(page)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await itemCardReady(page)
  const modal = page.getByTestId('connect-wallet-modal')
  await clickUntil(page.getByTestId('attest-cta').first(), () => expect(modal).toBeVisible({ timeout: 2_000 }))
  await modal.getByTestId('connect-here').first().click()
  const dialog = await standInTrustDialog(page)
  await dialog.waitFor({ timeout: WAIT_CAP })
  await dialog.getByTestId('honest-warnings').waitFor({ timeout: WAIT_CAP * 2 })
  await markStandIn(dialog)
  // The dialog scrolls inside itself on a phone: the warnings are what this shot is of.
  await dialog.getByTestId('honest-warnings').scrollIntoViewIfNeeded()
}
async function standInTrustDialog(page: Page): Promise<Locator> {
  const dialog = page.getByTestId('trust-dialog')
  await expect(dialog.getByTestId('trust-dialog-address')).toHaveText(STAND_IN_ITEMS.disputed, { timeout: WAIT_CAP })
  return dialog
}
/**
 * The dialog scrolls inside itself, and since Etap 14 Run B its picker carries a line per context, so the
 * warnings sit below the first screen of it. Scroll the dialog (never the page) so they are in the middle
 * of the capture, right before it is taken.
 */
async function standInWarningsTarget(page: Page): Promise<Locator> {
  const dialog = await standInTrustDialog(page)
  await dialog.getByTestId('honest-warnings').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  return dialog
}
/** STAND-IN. The dialog before signing: the warnings of the side and context being signed, nothing more. */
async function standInWarningsDialog(page: Page) {
  const dialog = await standInTrustDialog(page)
  const lines = dialog.getByTestId('honest-warning')
  await expect(lines).toHaveCount(2)
  await expect(lines.nth(0)).toContainText(/below its peak|One wallet holds/)
  const text = (await dialog.getByTestId('honest-warnings').innerText()).replace(/\s+/g, ' ')
  expect(text, 'no market words in the warnings').not.toMatch(/\bstak|\bsell|\bbuy|bonding curve|\bprofit|\byield/i)
  console.log(`STAND-IN, warnings in the dialog: ${text}`)
}

async function backingReady(page: Page) {
  await modalReady(page)
  await openRow(page, 'row-backing')
  await expect(page.getByTestId('backing-line')).toHaveText(BACKING_LINE, { timeout: WAIT_CAP })
}
async function backingTarget(page: Page): Promise<Locator> {
  const el = page.getByTestId('backing-lines')
  await el.scrollIntoViewIfNeeded()
  return el
}
const BACKING_LINE = /^Backing: (\d+(\.\d+)? tTRUST by \d+ wallets?|none yet\.)$/
/** A visitor: one plain line, no Buy, no Sell, no curve, no PnL anywhere in the modal. */
async function backingLineChecks(page: Page) {
  await expect(page.getByTestId('backing-line')).toHaveText(BACKING_LINE)
  await expect(page.getByTestId('your-backing')).toHaveCount(0)
  const modal = modalLocator(page)
  const text = await modal.innerText()
  expect(text, 'no market panel in the modal').not.toMatch(/\bBuy\b|\bSell\b|Bonding Curve|\bPnL\b|Your Position|Your Holdings/)
  console.log(`backing, OPEN CLAW: ${await page.getByTestId('backing-line').innerText()}`)
}
async function showBacking(page: Page, opts: Omit<MockWalletOptions, 'account'> = {}) {
  await installMockWallet(page, { account: ADMIN_WALLET, ...opts })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await backingReady(page)
  await connectFromTopBar(page)
  await page.getByTestId('your-backing').first().waitFor({ timeout: 20_000 })
}
/** A wallet with a backing position: its amount (the contract's previewRedeem) and Redeem backing, on. */
async function backingRedeemChecks(page: Page) {
  const row = page.getByTestId('your-backing').first()
  await expect(row).toContainText(/Your backing: \d+(\.\d+)? tTRUST/)
  await expect(row.getByTestId('redeem-backing')).toBeEnabled()
  await expect(row).toContainText('What the contract pays if you redeem now, after its fees. Read live.')
  console.log(`backing, admin wallet on OPEN CLAW: ${(await row.innerText()).replace(/\s+/g, ' ')}`)
}
/** The preview read failed: no amount, and Redeem backing is off. */
async function backingPreviewFailedChecks(page: Page) {
  const row = page.getByTestId('your-backing').first()
  await expect(row).toContainText('Your backing: — tTRUST')
  await expect(row.getByTestId('redeem-backing')).toBeDisabled()
  await expect(row).toContainText('Couldn’t read what the contract would pay right now, so Redeem backing is off.')
}
async function openRedeemConfirm(page: Page) {
  await clickUntil(page.getByTestId('redeem-backing').first(), () => expect(page.getByTestId('redeem-backing-preview')).toBeVisible({ timeout: 2_000 }))
}
/** Redeem backing opens the confirm step: the shares, what the contract pays now, and a button that asks the wallet (nothing is signed here). */
async function redeemConfirmChecks(page: Page) {
  await expect(page.getByTestId('redeem-backing-preview')).toContainText(/The contract pays now\s*\d+(\.\d+)? tTRUST/)
  await expect(page.getByRole('button', { name: 'Confirm: Redeem backing' })).toBeEnabled()
  console.log(`redeem backing, confirm: ${(await page.getByTestId('redeem-backing-preview').innerText()).replace(/\s+/g, ' ')}`)
}

// ─── Etap 12e: a wallet connected, and what a render error leaves ──────────────────────────────

/**
 * The harness's switch for components/shared/BlockBoundary.tsx Tripwire: the boundary of this name throws on
 * its next render. Tripped on a page that is already interactive, never while React attaches to the server's HTML.
 */
async function tripwire(page: Page, name: string) {
  await page.evaluate((n) => {
    (window as unknown as Record<string, unknown>).__agentscoreTripwire = n
    window.dispatchEvent(new Event('agentscore:tripwire'))
  }, name)
  // `next dev` re-throws a caught render error to the window, and /agents has a development-only box for
  // window errors that covers the top of the page: put it away, the shot is of the page.
  const box = page.getByRole('button', { name: 'Dismiss', exact: true })
  if (await box.waitFor({ state: 'visible', timeout: 2_500 }).then(() => true, () => false)) await box.evaluate((el: HTMLElement) => el.click()).catch(() => undefined) // the side menu covers the button on desktop
}
/** Lets go of the wire, so "Try again" can draw the block. */
async function untrip(page: Page) {
  await page.evaluate(() => { delete (window as unknown as Record<string, unknown>).__agentscoreTripwire })
}

/** The page with this wallet presented and connected (read-only: it signs nothing), optionally with a wire tripped then. */
async function withWallet(page: Page, account: string, ready: (page: Page) => Promise<void>, wire?: string) {
  await installMockWallet(page, { account })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await hydrated(page)
  await ready(page)
  await connectFromTopBar(page)
  // The wallet's own reads (its shares, its previews, its sides) start now: give them their time, then settle.
  await page.waitForTimeout(3_000)
  await settle(page)
  if (wire) await tripwire(page, wire)
}

/** Drawn, with the wallet connected: no error screen, and no block replaced by "couldn't read". */
async function walletPageChecks(page: Page, kind: 'agents' | 'check' | 'modal') {
  await expect(page.getByTestId('wallet-button').first()).toBeVisible()
  if (kind === 'agents') {
    await expect(page.locator('[data-term-id]').first()).toBeVisible({ timeout: WAIT_CAP })
    await expect(page.getByTestId('agents-trusted').or(page.getByTestId('results-line')).filter({ visible: true }).first()).toBeVisible()
  } else if (kind === 'check') {
    const card = page.getByTestId('check-result')
    await expect(card).toBeVisible()
    await expect(card.getByTestId('attest-cta').first()).toBeVisible()
    await expect(card.getByTestId('against-cta').first()).toBeVisible()
  } else {
    await expect(modalLocator(page)).toBeVisible()
    await expect(page.getByTestId('backing-line')).toHaveText(BACKING_LINE, { timeout: WAIT_CAP })
    // Both wallets back the agent whose modal is open, on curve 1, from before Etap 10a: the row is read live.
    const row = page.getByTestId('your-backing').first()
    await expect(row).toContainText(/Your backing: \d+(\.\d+)? tTRUST/, { timeout: 20_000 })
    await expect(row.getByTestId('redeem-backing')).toBeEnabled()
    console.log(`wallet modal: ${(await row.innerText()).replace(/\s+/g, ' ')}`)
  }
  await expect(page.getByTestId('crash-screen')).toHaveCount(0)
  await expect(page.getByTestId('block-unread')).toHaveCount(0)
  await expect(page.getByTestId('agent-modal-unread')).toHaveCount(0)
  await expect(page.getByText('Something went wrong')).toHaveCount(0)
}

const BLOCK_UNREAD_NOTE = 'This is our page failing to show it, not an empty record. The rest of the page is unaffected.'

/** The backing block threw: its place says so; the modal around it and the list under it are there. */
async function blockUnreadBacking(page: Page) {
  await openRow(page, 'row-backing')
  const block = page.locator('[data-testid="block-unread"][data-block="backing"]')
  await expect(block).toBeVisible({ timeout: WAIT_CAP })
  await expect(block).toContainText('Couldn’t read the backing right now.')
  await expect(block).toContainText(BLOCK_UNREAD_NOTE)
  await expect(block.getByTestId('block-unread-ref')).toHaveText(/^harness tripwire: backing · ref [0-9a-f]{8}$/)
  const modal = modalLocator(page)
  await expect(modal.getByRole('heading', { level: 2 }).first()).toBeVisible()
  await expect(modal.getByTestId('people-line').first()).toBeVisible()
  await expect(page.getByTestId('crash-screen')).toHaveCount(0)
  await expect(page.getByTestId('agent-modal-unread')).toHaveCount(0)
  // Try again, with the wire let go: the block draws, with the wallet's own backing row.
  await untrip(page)
  await block.getByTestId('block-unread-retry').click({ timeout: WAIT_CAP })
  await expect(page.getByTestId('backing-line')).toHaveText(BACKING_LINE, { timeout: WAIT_CAP })
  await expect(page.getByTestId('your-backing').first()).toContainText(/Your backing: \d+(\.\d+)? tTRUST/, { timeout: 20_000 })
  await expect(page.getByTestId('block-unread')).toHaveCount(0)
}

/** The modal itself threw: a line with Try again and Close in its place; Close gives the list back, scrollable. */
async function blockUnreadModal(page: Page) {
  const unread = page.getByTestId('agent-modal-unread')
  await expect(unread).toContainText('Couldn’t read this agent’s details right now.')
  await expect(unread.getByTestId('block-unread-ref')).toHaveText(/^harness tripwire: agent-modal · ref [0-9a-f]{8}$/)
  await expect(page.getByTestId('crash-screen')).toHaveCount(0)
  await unread.getByTestId('agent-modal-unread-close').click({ timeout: WAIT_CAP })
  await expect(unread).toHaveCount(0)
  await agentsListReady(page)
  await expect(page.locator('[data-term-id]').first()).toBeVisible({ timeout: WAIT_CAP })
  expect(await page.evaluate(() => document.body.style.overflow), 'the page under the modal scrolls again').toBe('')
}

/** "Your early Trust" threw on Luda's card: its place says so; the card, its people and both buttons are there. */
async function blockUnreadYourTrust(page: Page) {
  const block = page.locator('[data-testid="block-unread"][data-block="your-trust"]')
  await expect(block).toBeVisible({ timeout: WAIT_CAP })
  await expect(block).toContainText('Couldn’t read your trust right now.')
  await expect(block).toContainText(BLOCK_UNREAD_NOTE)
  const card = page.getByTestId('check-result')
  await expect(card.getByTestId('people-line')).toHaveText(/says? it works/i)
  await expect(card.getByTestId('attest-cta').first()).toBeVisible()
  await expect(card.getByTestId('against-cta').first()).toBeVisible()
  await expect(page.getByTestId('crash-screen')).toHaveCount(0)
  await untrip(page)
  await block.getByTestId('block-unread-retry').click({ timeout: WAIT_CAP })
  await openRow(page, 'your-trust')
  await expect(page.getByTestId('your-trust-row').first()).toBeVisible({ timeout: 20_000 })
  await expect(page.getByTestId('block-unread')).toHaveCount(0)
}

/** What the page logged with console.error, per page (the crash screen's check reads it). */
const crashLogs = new WeakMap<Page, string[]>()
function watchCrashLog(page: Page) {
  const lines: string[] = []
  crashLogs.set(page, lines)
  page.on('console', (m) => { if (m.type() === 'error') lines.push(m.text()) })
}

/**
 * The page's own error screen: the friendly text and the two buttons, and under them, small, what was
 * caught: the message, the page, the components, a reference. The same went to console.error with the
 * component stack. Try again draws the page; the bars around the page were never gone.
 */
async function crashScreenChecks(page: Page, project: string) {
  const screen = page.getByTestId('crash-screen')
  await expect(screen).toContainText('Something went wrong')
  await expect(screen).toContainText('An unexpected error occurred. Please try refreshing the page.')
  await expect(screen.getByTestId('crash-retry')).toBeVisible()
  await expect(screen.getByTestId('crash-home')).toBeVisible()
  const digest = (await screen.getByTestId('crash-digest').locator('pre').innerText()).split('\n')
  console.log(`crash screen digest: ${digest.join(' | ')}`)
  expect(digest[0]).toBe('harness tripwire: page')
  expect(digest[1]).toMatch(/^at \/check · \d{4}-\d\d-\d\d \d\d:\d\d UTC$/)
  expect(digest.find((l) => l.startsWith('in ')), 'the components it happened in').toMatch(/^in DevTripwire < Boundary < ErrorBoundary/)
  expect(digest.find((l) => l.startsWith('stack ')), 'where in the scripts').toMatch(/^stack \S+:\d+:\d+/)
  expect(digest[digest.length - 1]).toMatch(/^ref [0-9a-f]{8}$/)
  // Small, and under the buttons.
  const fontSize = await screen.getByTestId('crash-digest').locator('pre').evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  expect(fontSize).toBeLessThanOrEqual(11)
  const buttons = await screen.getByTestId('crash-retry').boundingBox()
  const lines = await screen.getByTestId('crash-digest').boundingBox()
  expect(lines!.y).toBeGreaterThan(buttons!.y + buttons!.height)
  await pageFitsViewport(page)
  // Logged: the message with its reference, the stack and the component stack.
  const logged = (crashLogs.get(page) ?? []).find((l) => l.startsWith('[crash '))
  expect(logged, 'console.error has the crash').toBeTruthy()
  expect(logged).toMatch(/^\[crash [0-9a-f]{8}\] harness tripwire: page/)
  expect(logged).toContain('stack:')
  expect(logged).toMatch(/component stack:\s+at DevTripwire/)
  // The bars are outside the boundary: the person can still leave the page.
  if (project === 'mobile') await expect(page.getByTestId('bottom-nav')).toBeVisible()
  await untrip(page)
  await screen.getByTestId('crash-retry').click({ timeout: WAIT_CAP })
  await expect(page.getByTestId('check-form')).toBeVisible({ timeout: WAIT_CAP })
  await expect(screen).toHaveCount(0)
}


// ─── Etap 12g: the four design decisions ──────────────────────────────────────

/** Every tab of the open modal, one after the other: no green or red outside the Trust / Against words. */
async function modalTabsSideColours(page: Page) {
  const modal = modalLocator(page)
  await openRows(modal)
  for (const tab of ['Overview', 'Backers', 'Activity', 'Timeline']) {
    await openModalTab(page, tab)
    await onlySideWordsAreGreenOrRed(page, modal, `the modal's ${tab} tab`)
  }
  await openModalTab(page, 'Timeline') // the tab the modal opens on
}

/** Clicks a tab of the modal's tab card and waits until it is selected and its content left "Loading". */
async function openModalTab(page: Page, name: string) {
  const tab = modalLocator(page).getByRole('tab', { name, exact: true })
  await clickUntil(tab, () => expect(tab).toHaveAttribute('aria-selected', 'true', { timeout: 2_000 }))
  await expect(modalTabCard(page).getByText(/^Loading/)).toHaveCount(0, { timeout: WAIT_CAP })
}

/** The card that holds the modal's tabs and the open tab's content. */
function modalTabCard(page: Page) {
  return modalLocator(page).getByTestId('modal-tabs-card')
}

function backingPanel(page: Page) {
  return modalLocator(page).getByTestId('community-sentiment')
}

async function backingPanelReady(page: Page) {
  await backingReady(page)
  await openRow(page, 'row-history')
  // The older tabs open on Timeline; the panel is on Overview.
  await openModalTab(page, 'Overview')
  await backingPanel(page).waitFor({ timeout: WAIT_CAP })
  // The amounts were read: no "—" left in the panel.
  await expect(backingPanel(page).getByText('—')).toHaveCount(0, { timeout: WAIT_CAP })
}

/** The panel is neutral: plain labels, two greys, no green or red anywhere in the modal's tabs. */
async function backingPanelChecks(page: Page) {
  const panel = backingPanel(page)
  await expect(panel.getByText(/Support$/).first()).toBeVisible()
  await expect(panel.getByText(/Oppose$/).first()).toBeVisible()
  await onlySideWordsAreGreenOrRed(page, panel, 'the backing panel')
  await modalTabsSideColours(page)
}

/** Scrolls so that the page's own text runs under the fixed header. */
async function scrollUnderHeader(page: Page) {
  await page.evaluate(() => window.scrollTo(0, 420))
  await page.waitForFunction(() => window.scrollY > 300, null, { timeout: WAIT_CAP })
  await page.waitForTimeout(600) // the header's shadow transition
}

/**
 * The header is one opaque ground (rgb, never rgba or transparent), scrolled or not, and what the
 * browser hits in its middle is the header itself: no page text shows through it.
 */
async function headerOpaque(page: Page) {
  const header = page.getByTestId('top-header')
  for (const y of [0, 420]) {
    await page.evaluate((top) => window.scrollTo(0, top), y)
    await page.waitForTimeout(300)
    const ground = await header.evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(ground, `the header's ground at scroll ${y}`).toMatch(/^rgb\(/)
    const inside = await header.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const points = [0.25, 0.5, 0.75].map((f) => document.elementFromPoint(r.left + r.width * f, r.top + r.height / 2))
      return points.every((p) => p != null && el.contains(p))
    })
    expect(inside, `at scroll ${y} the header is on top of the page`).toBe(true)
  }
}

/** /domains: every backing number is plain and muted, and nothing there is green or red outside the side words. */
async function domainsPlainNumbers(page: Page) {
  const numbers = page.getByTestId('backing-number')
  const n = await numbers.count()
  for (let i = 0; i < n; i++) {
    const style = await numbers.nth(i).evaluate((el) => ({ color: getComputedStyle(el).color, bg: getComputedStyle(el).backgroundColor, text: el.textContent ?? '' }))
    expect(style.color, `backing number ${style.text}`).toBe('rgb(122, 131, 141)')
    expect(style.bg, `backing number ${style.text} has no pill`).toBe('rgba(0, 0, 0, 0)')
  }
  await onlySideWordsAreGreenOrRed(page, page.locator('main').first(), '/domains')
}

/** The list's answer failing for the search: `/api/v1/agents/page` answers 503 from here on (the harness's failure). */
async function failListRead(page: Page) {
  await page.route('**/api/v1/agents/page', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: '{"success":false,"error":"harness: list read fails"}' }))
}

/**
 * ⌘K on the list, after it is interactive; ready when the search has the list's answer (or says it couldn't
 * read it), and, with a query typed, when its skill and claim reads answered.
 */
async function openSearch(page: Page, opts: { listReadFails?: boolean; query?: string } = {}) {
  await agentsListReady(page)
  if (opts.listReadFails) await failListRead(page)
  const modal = page.getByTestId('search-modal')
  // The shortcut, not a click: a click on the list could open a card's modal.
  await expect(async () => {
    await page.keyboard.press('Control+k')
    await expect(modal).toBeVisible({ timeout: 2_000 })
  }).toPass({ timeout: WAIT_CAP * 2 })
  // The list's own read: the dev server can be compiling another shot's page meanwhile (10.1 s on 2026-12-30).
  await expect(page.locator('[data-testid="search-modal"]:not([data-state="loading"])')).toBeVisible({ timeout: WAIT_CAP * 2 })
  if (opts.query) {
    await page.getByTestId('search-input').fill(opts.query)
    await page.waitForTimeout(400) // the 250 ms debounce
  }
  await expect(modal.getByText('Searching...')).toHaveCount(0, { timeout: WAIT_CAP })
}

const SEARCH_PEOPLE = /^(Nobody has said anything yet|(\d+ (person trusts it|people trust it)|No one trusts it)( · \d+ against)?|No one trusts it · no one is against it)$/
/** Etap 4a's fixtures: /agents hides them, so the search does. */
const FIXTURE_NAMES = /^(SchemaTest-\d+|XYZ|Trust Test Agent.*)$/i
const FEE_PROXY_SHORT = /0x2f76/i

/** What every search shot holds to: no fixture, no FeeProxy as an author, the people wording, nothing cut, the placeholder whole. */
async function searchRowsChecks(page: Page) {
  const modal = page.getByTestId('search-modal')
  const names = (await modal.getByTestId('search-row-name').allInnerTexts()).map((n) => n.trim())
  for (const n of names) expect(n, 'a fixture /agents hides').not.toMatch(FIXTURE_NAMES)
  for (const by of await modal.getByTestId('search-by').allInnerTexts()) expect(by, 'the FeeProxy is nobody\'s author').not.toMatch(FEE_PROXY_SHORT)
  await expect(modal, 'the FeeProxy is nobody\'s author').not.toContainText(FEE_PROXY_SHORT)
  for (const l of await modal.getByTestId('search-people').allInnerTexts()) expect(l, 'the 12f wording').toMatch(SEARCH_PEOPLE)
  // No backing score: no number beside a name.
  await expect(modal.locator('button .font-mono'), 'no backing score beside a name').toHaveCount(0)
  // Nothing ends in "…": no text in a row is clipped (it wraps), and the placeholder fits its box.
  const clipped = await modal.locator('[data-testid="search-row"] *').evaluateAll((els) => els
    .filter((el) => { const cs = getComputedStyle(el); return cs.textOverflow === 'ellipsis' || (el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'visible') })
    .map((el) => (el.textContent ?? '').trim().slice(0, 40)))
  expect(clipped, 'a row\'s text is cut').toEqual([])
  const fits = await page.getByTestId('search-input').evaluate((el) => {
    const input = el as HTMLInputElement
    const cs = getComputedStyle(input, '::placeholder')
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
    const own = getComputedStyle(input)
    const room = input.clientWidth - parseFloat(own.paddingLeft) - parseFloat(own.paddingRight)
    return { text: input.placeholder, width: ctx.measureText(input.placeholder).width, room }
  })
  expect(fits.text).toBe('Search an agent, a tool or an address')
  expect(fits.width, `the placeholder fits (${Math.round(fits.width)} of ${Math.round(fits.room)} px)`).toBeLessThanOrEqual(fits.room)
  await onlySideWordsAreGreenOrRed(page, modal, 'the search')
}

/** The empty query, on today's data: "People have spoken" with Luda and ARP first. */
async function searchChecks(page: Page) {
  const modal = page.getByTestId('search-modal')
  const headings = await modal.getByTestId('search-section-heading').allInnerTexts()
  expect(headings[0]?.toLowerCase()).toBe('people have spoken')
  const spoken = (await modal.getByTestId('search-section-spoken').getByTestId('search-row-name').allInnerTexts()).map((n) => n.trim())
  // The list's own "People have spoken (N)" under the search: the same rows, Luda first (most people, then the list's order).
  const listHeading = await page.getByText(/^People have spoken \(\d+\)$/).first().innerText()
  const listCount = Number(listHeading.match(/\((\d+)\)/)![1])
  expect(spoken.length, `as many as the list's "${listHeading}"`).toBe(Math.min(listCount, 8))
  expect(spoken[0], 'Luda first').toBe('Luda')
  expect(spoken, 'ARP among them').toContain('github.com/intuition-box/ARP')
  if (spoken.length < 3) expect(headings[1]?.toLowerCase(), 'fewer than 3: the seed tools follow').toBe('tools people use')
  else expect(headings, '3 or more: no tools section').not.toContain('Tools people use')
  const lines = await modal.getByTestId('search-people').allInnerTexts()
  expect(lines.length, 'a people line next to the names').toBeGreaterThan(0)
  // Luda's registrant is a person, never the FeeProxy.
  await expect(modal.getByTestId('search-section-spoken').getByTestId('search-by').first()).toBeVisible()
  await searchRowsChecks(page)
}

/** A typed query that only Etap 4a's fixtures would match: nothing of them is listed. */
async function searchTypedChecks(page: Page) {
  await searchRowsChecks(page)
}

async function searchUnreadChecks(page: Page) {
  const modal = page.getByTestId('search-modal')
  await expect(modal.getByTestId('search-unread')).toHaveText('Couldn’t read the list right now.')
  await expect(modal.getByTestId('search-row'), 'nothing is listed as if it were the list').toHaveCount(0)
  await expect(modal, 'never a zero').not.toContainText(/\b0 (people|person)\b|Nobody has said/)
}


// ─── Etap 14 ─────────────────────────────────────────────────────────────────────────────────────

/** /profile before a wallet: its h1 and the connect prompt. */
async function youPageOpen(page: Page) {
  await page.getByTestId('you-page').waitFor({ timeout: WAIT_CAP })
}
/** /profile with the wallet connected: its blocks (or the empty sentence) drawn, every amount read or unread. */
async function youReady(page: Page) {
  await page.getByTestId('you-blocks').waitFor({ timeout: WAIT_CAP * 2 })
  await expect(page.locator('[data-testid="you-row"][data-state="reading"]')).toHaveCount(0, { timeout: WAIT_CAP * 2 })
  await settle(page)
}
/**
 * The evaluator wallet's five rows of Etap 12e: A, B and D were fully redeemed (absent); C, Code Helper AI's
 * own vault, is backing an agent; E, against "Code Helper AI include Web Search Tool", is an older claim.
 * Every amount read from the contract, every Redeem on. Nothing said yet: the sentence and its link.
 */
async function youEvaluatorChecks(page: Page) {
  await onePurposeLine(page)
  const rows = page.getByTestId('you-row')
  await expect(rows).toHaveCount(2)
  const backing = page.locator('[data-testid="you-row"][data-block="backing"]')
  await expect(backing).toHaveCount(1)
  await expect(backing).toHaveAttribute('data-vault', '0x60b8fa47d7165f07a475321a86a16f8e00e7d65c743647f6baa27f70f63df025')
  await expect(backing).toContainText('Code Helper AI')
  const archive = page.locator('[data-testid="you-row"][data-block="archive"]')
  await expect(archive).toHaveCount(1)
  await expect(archive).toHaveAttribute('data-side', 'against')
  await expect(archive).toHaveAttribute('data-vault', '0x88224a38ab619dd868bcda92658ee5770b3ad5e8490431eea4eb70f743509751')
  for (const row of [backing, archive]) {
    await expect(row).toHaveAttribute('data-state', 'ok')
    await expect(row.getByTestId('you-redeem-now')).toHaveAttribute('data-state', 'ok')
    await expect(row.getByTestId('you-redeem-now')).toContainText(/\d+(\.\d+)? tTRUST/)
    await expect(row.getByTestId('you-redeem-open')).toBeEnabled()
  }
  await expect(page.getByTestId('you-said-none')).toContainText('You haven’t said anything yet:')
  await expect(page.getByTestId('you-public-record')).toHaveAttribute('href', /^\/profile\/0x/)
  for (const word of ['Buy', 'Sell', 'PnL', 'profit']) await expect(page.locator('main').getByText(new RegExp(`\\b${word}\\b`))).toHaveCount(0)
  console.log(`you (evaluator): ${(await page.getByTestId('you-blocks').innerText()).replace(/\s+/g, ' ').slice(0, 600)}`)
  await pageFitsViewport(page)
  await phoneEndOfPage(page)
  await onlySideWordsAreGreenOrRed(page, page.locator('main').first(), 'You')
}
/** A wallet that holds nothing: the sentence, the way to /check, and no block. */
async function youEmptyChecks(page: Page) {
  await onePurposeLine(page)
  const empty = page.getByTestId('you-empty')
  await expect(empty).toContainText('You haven’t said anything yet: check something you used.')
  await expect(empty.getByTestId('you-empty-check')).toHaveAttribute('href', '/check')
  await expect(page.getByTestId('low-on-ttrust')).toHaveCount(0) // Etap 14j: the harness account holds 1 tTRUST: no line
  await expect(page.getByTestId('you-row')).toHaveCount(0)
  await pageFitsViewport(page)
  await phoneEndOfPage(page)
}
/** Etap 14h: the "First 100" mark with its number, a link to its answer on /how; never green or red. */
async function firstMarkIs(within: Locator, number: number) {
  const mark = within.getByTestId('first-mark').first()
  await expect(mark, 'the mark arrives with its own read').toBeVisible({ timeout: WAIT_CAP * 2 })
  await expect(mark).toHaveText(`First 100 · #${number}`)
  await expect(mark).toHaveAttribute('data-number', String(number))
  await expect(mark).toHaveAttribute('href', '/how#first-mark')
}
/** You, the owner's test wallet: what it said, and its mark under the wallet line. */
async function youOwnerChecks(page: Page) {
  await onePurposeLine(page)
  expect(await page.locator('[data-testid="you-row"][data-block="said"]').count(), 'the owner\'s test wallet has said something').toBeGreaterThan(0)
  await firstMarkIs(page.locator('main').first(), 1)
  await expect(page.getByTestId('first-on-the-way')).toHaveCount(0)
  console.log(`you (owner): ${(await page.getByTestId('first-mark').first().innerText()).trim()}`)
  await pageFitsViewport(page)
  await phoneEndOfPage(page)
  await onlySideWordsAreGreenOrRed(page, page.locator('main').first(), 'You')
}
/** A person's public record: what they said and when; a record, not a rank; no amount anywhere. */
async function recordChecks(page: Page) {
  await onePurposeLine(page)
  await expect(page.getByTestId('record-not-rank')).toHaveText('This is a record, not a rank.')
  const lines = page.getByTestId('record-line')
  expect(await lines.count(), 'the owner\'s test wallet has said something').toBeGreaterThan(0)
  for (const t of await lines.allInnerTexts()) expect(t).toMatch(/(Trust|Against)/)
  for (const t of await page.getByTestId('record-when').allInnerTexts()) expect(t).toMatch(/^since [A-Z][a-z]{2} \d{1,2}, \d{4}/)
  // Etap 17: this wallet owns AgentScore, and its record says so with a small neutral label. The product's name in it is not a score, nor is the repo's (said about on 2026-12-30).
  await builderMarkIsNeutral(page.locator('main').first())
  expect((await page.locator('main').first().innerText()).replace(/builds AgentScore|[\w.-]+\/agentscore/gi, '')).not.toMatch(/tTRUST|\b\d+(st|nd|rd|th) of\b|score/i)
  // Etap 14h: the first wallet whose statement came to count carries its mark, under its address.
  await firstMarkIs(page.locator('main').first(), 1)
  console.log(`record: ${(await page.getByTestId('record-list').innerText()).replace(/\s+/g, ' ').slice(0, 600)}`)
  await pageFitsViewport(page)
  await phoneEndOfPage(page)
  await onlySideWordsAreGreenOrRed(page, page.locator('main').first(), 'the public record')
}

// ─── Etap 14c: three labels, one way to browse ────────────────────────────────

type BrowseWant = { kind?: 'agent' | 'tool' | 'skill'; category?: string; context?: string; list?: string }

/** The list is drawn, the ready-made lists are there, and every card's category has arrived (or the read said it failed). */
async function browseReady(page: Page, want: BrowseWant) {
  await page.getByTestId('browse-open').waitFor({ timeout: WAIT_CAP * 2 })
  await page.getByTestId('results-line').or(page.getByTestId('list-filter-none')).or(page.getByTestId('agents-trusted')).filter({ visible: true }).first().waitFor({ timeout: WAIT_CAP * 2 })
  await expect(page.locator('[data-testid="category-label"][data-status="loading"]')).toHaveCount(0, { timeout: WAIT_CAP * 2 })
  for (const [k, v] of Object.entries(want)) if (v) await expect(page).toHaveURL(new RegExp(`[?&]${k}=${v}\\b`))
}

/** What the filters show: every card under a category says that category; a kind, that kind; the line says the filters show N. */
async function browseChecks(page: Page, project: string, want: BrowseWant) {
  // The three rows are in the one sheet, with what is chosen pressed.
  await listChoices(page)
  const rows = page.getByTestId('browse-sheet')
  for (const id of ['browse-kind', 'browse-category', 'browse-context']) await expect(rows.getByTestId(id)).toBeVisible()
  await expect(rows.getByTestId('browse-kind').locator('p').first()).toHaveText('What it is')
  await expect(rows.getByTestId('browse-category').locator('p').first()).toHaveText('What it does')
  await expect(rows.getByTestId('browse-context').locator('p').first()).toHaveText('Trusted for')
  if (want.category) await expect(rows.locator(`[data-category="${want.category}"]`)).toHaveAttribute('aria-pressed', 'true')
  if (want.context) await expect(rows.locator(`[data-context="${want.context}"]`)).toHaveAttribute('aria-pressed', 'true')
  const cats = await rows.locator('[data-testid="browse-category"] [data-count]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-category')}=${e.getAttribute('data-count')}`))
  console.log(`browse ${JSON.stringify(want)} (${project}): categories ${cats.join(' ')}`)
  await listChoices(page, false)
  const labels = page.locator('[data-testid="category-label"]')
  const shown = await labels.evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => `${e.getAttribute('data-status')}:${e.getAttribute('data-category') ?? ''}`))
  expect(shown.length, 'every card says what it does (or that nothing is declared, or that the read failed)').toBeGreaterThan(0)
  for (const t of await labels.allInnerTexts()) expect(t.trim()).not.toBe('Other')
  if (want.category) for (const l of shown) expect(l, 'a card under a category declares it').toBe(`declared:${want.category}`)
  if (want.kind) for (const k of await page.getByTestId('kind-label').evaluateAll((els) => els.map((e) => e.getAttribute('data-kind')))) expect(k).toBe(want.kind)
  if (want.category || want.context) await expect(page.getByTestId('browse-results')).toHaveText(/^\d+ shown with these filters$/)
  // The status line keeps the full totals, after the list.
  await expect(page.getByTestId('agents-status')).toBeVisible()
  console.log(`browse ${JSON.stringify(want)}: ${shown.length} cards, ${[...new Set(shown)].join(' ')}`)
  await pageFitsViewport(page)
  await onlySideWordsAreGreenOrRed(page, page.locator('main').first(), 'the list with its filters')
}

/** A ready-made list: its chip is on, with its rule in one line; "Be the first" is grouped by category. */
async function readyListChecks(page: Page, list: string) {
  // The lists are in the sheet, and the chosen one says its rule under the Filters button.
  if (list !== 'disputed') await expect(page.locator(`[data-testid="ready-list-on"][data-list="${list}"]`)).toHaveText(/\.$/)
  await listChoices(page)
  const lists = page.locator('[data-testid="ready-lists"]:visible')
  await expect(lists).toHaveCount(1)
  const chip = lists.locator(`[data-testid="ready-list"][data-list="${list}"]`)
  if (list === 'disputed' && (await chip.count()) === 0) {
    // Offered only when something is Disputed: the address still works and says what it shows.
    await expect(page.getByTestId('list-filter-none').or(page.getByTestId('results-line')).first()).toBeVisible()
    console.log('list disputed: nothing is Disputed, so the list is not offered')
  } else {
    await expect(chip).toHaveAttribute('aria-pressed', 'true')
    await expect(chip.getByTestId('ready-list-rule')).toHaveText(/\.$/) // every list with its rule under its name
  }
  for (const rule of await lists.getByTestId('ready-list-rule').allInnerTexts()) expect(rule.trim().length).toBeGreaterThan(10)
  await listChoices(page, false)
  if (list === 'first') {
    const groups = await page.getByTestId('be-first-group').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-category')}=${e.getAttribute('data-count')}`))
    expect(groups.length, 'Be the first is grouped by category').toBeGreaterThan(0)
    console.log(`list first: ${groups.join(' ')}`)
  }
  console.log(`list ${list}: ${(await page.getByTestId('results-line').innerText().catch(() => 'empty')).trim()}`)
  await pageFitsViewport(page)
  await onlySideWordsAreGreenOrRed(page, page.locator('main').first(), `ready-made list ${list}`)
}

/** The one sheet with the three rows. */
async function openBrowseSheet(page: Page) {
  await browseReady(page, { kind: 'tool', category: 'coding' })
  await listChoices(page)
}
async function browseSheetChecks(page: Page) {
  const sheet = page.getByTestId('browse-sheet')
  for (const id of ['browse-kind', 'browse-category', 'browse-context']) await expect(sheet.getByTestId(id)).toBeVisible()
  await expect(sheet.getByTestId('browse-show')).toHaveText(/^Show \d+$/)
  // Nothing (the bottom nav above all) stands over the sheet's two buttons.
  for (const id of ['browse-show', 'browse-clear']) {
    const onTop = await sheet.getByTestId(id).evaluate((el) => {
      const r = el.getBoundingClientRect()
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      return !!top && (top === el || el.contains(top))
    })
    expect(onTop, `${id} is not covered`).toBe(true)
  }
  const box = await sheet.boundingBox()
  const vp = page.viewportSize()!
  expect(box && box.y >= 0 && box.y + box.height <= vp.height + 1, 'the sheet fits the screen').toBe(true)
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
}

/** "What we read about it": kind, category with where it was read (or that it was not), whether the atom exists, one report link. */
async function checkReadChecks(page: Page, atom: boolean) {
  const read = page.getByTestId('check-read')
  await expect(read).toHaveAttribute('aria-label', 'What we read about it')
  await expect(read.getByTestId('check-read-kind')).toHaveText(/^(Agent|Tool|Skill)$/)
  const status = await read.getByTestId('category-label').getAttribute('data-status')
  // Etap 14d: on a seed our label wins: "from AgentScore’s list". Etap 14j: the shot with no atom is no longer a
  // seed (every seed has its atom): what it declares is read from GitHub, or the card says it couldn't read it.
  if (atom) {
    expect(status, 'a seed always has a category').toBe('declared')
    await expect(read.getByTestId('category-label')).toHaveAttribute('data-source', 'list')
    await expect(read.getByTestId('check-read-source')).toHaveText('from AgentScore’s list')
  } else {
    expect(['declared', 'none', 'unread'], 'one of the three states').toContain(status)
  }
  if (status === 'declared') await expect(read.getByTestId('check-read-source')).toHaveText(/^from (its GitHub topics|its npm keywords|its PyPI classifiers|its ERC-8004 OASF data|AgentScore’s list)$/)
  else await expect(read.getByTestId('category-label')).toHaveText(status === 'none' ? 'No category declared' : 'Couldn’t read its category')
  await expect(read.getByTestId('check-read-atom')).toHaveAttribute('data-atom', String(atom))
  await expect(page.getByTestId('check-read-wrong'), 'the card\'s last row').toHaveText('Something is wrong here')
  await expect(read.locator('input, select, textarea')).toHaveCount(0)
  console.log(`check-read ${atom ? 'atom' : 'no atom'}: ${(await read.innerText()).replace(/\s+/g, ' ')}`)
  await pageFitsViewport(page)
}

/** The list under a kind filter: its tab selected, and the results line says how many of that kind. */
async function kindListReady(page: Page, kind: 'agent' | 'tool' | 'skill') {
  await expect(page).toHaveURL(new RegExp(`[?&]kind=${kind}\\b`), { timeout: WAIT_CAP })
  await expect(page.getByTestId('browse-open')).toContainText('· 1', { timeout: WAIT_CAP })
  if (kind === 'agent') await agentsListReady(page)
  else await expect(page.getByTestId('results-line')).toHaveText(new RegExp(`^\\d+ ${kind}s?$`), { timeout: WAIT_CAP })
}
/** Every card on the list says its kind, and it is the filter's; registry agents only under All and Agents. The header keeps the totals. */
async function kindListChecks(page: Page, kind: 'agent' | 'tool' | 'skill') {
  const labels = page.getByTestId('kind-label')
  expect(await labels.count(), `something is listed under ${kind}`).toBeGreaterThan(0)
  for (const k of await labels.evaluateAll((els) => els.map((e) => e.getAttribute('data-kind')))) expect(k).toBe(kind)
  if (kind !== 'agent') await expect(page.locator('[data-term-id]')).toHaveCount(0)
  await listChoices(page)
  await expect(page.getByRole('tab', { name: /^All \d+/ })).toBeVisible() // the origin tab keeps the full total
  await listChoices(page, false)
  await expect(page).toHaveURL(new RegExp(`[?&]kind=${kind}\\b`))
  await pageFitsViewport(page)
}
/** "Add what you use": one box that asks /check, one sentence, three lines; the skill line names a form a real atom has. */
async function addWhatYouUseChecks(page: Page) {
  const add = page.getByTestId('add-what-you-use')
  await expect(add.locator('h2')).toHaveText('Add what you use')
  await expect(add).toContainText('Paste its address. If nobody has spoken about it, be the first.')
  await expect(add.getByTestId('add-form')).toHaveAttribute('action', '/check')
  await expect(add.getByTestId('add-line')).toHaveCount(3)
  await expect(add.locator('[data-kind="skill"]')).toContainText('github.com/anthropics/skills?skill=pdf')
  await pageFitsViewport(page)
}

/**
 * Each mapped page: exactly one h1 a person can see, and the line saying what the page is for
 * (`data-page-purpose`) after it (docs/SITE_MAP.md).
 */
async function onePurposeLine(page: Page) {
  const r = await page.evaluate(() => {
    const shown = (el: Element) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(el).visibility !== 'hidden' }
    const h1 = [...document.querySelectorAll('h1')].filter(shown)
    const purpose = [...document.querySelectorAll('[data-page-purpose]')].filter(shown)
    const after = h1.length === 1 && purpose.length === 1 ? !!(h1[0].compareDocumentPosition(purpose[0]) & Node.DOCUMENT_POSITION_FOLLOWING) : false
    return { h1: h1.length, purpose: purpose.length, after, text: purpose[0]?.textContent?.trim() ?? '' }
  })
  expect(r.h1, 'one h1').toBe(1)
  expect(r.purpose, 'one line saying what the page is for').toBe(1)
  expect(r.after, 'the line is under the h1').toBe(true)
  expect(r.text.length, 'the line says something').toBeGreaterThan(10)
}

/** The mapped pages, one visit each: one h1, one purpose line (no picture; the pages' reads are the shots'). */
const PURPOSE_PAGES = [
  ROUTES.landing, ROUTES.check, ROUTES.agents, '/docs', ROUTES.gate(), GATE_SHOTS.allow, ROUTES.domains, `${ROUTES.domains}?context=crypto-onchain`,
  ROUTES.profile, ROUTES.record(OWNER_WALLET_12E), ROUTES.checkCard(AGENTS.luda), ROUTES.agentProfile(AGENTS.luda),
  ROUTES.archive, ROUTES.claims, ROUTES.evaluators, ROUTES.intuforge, '/explore/intuforge/register',
  ROUTES.how, ROUTES.topics, `${ROUTES.domains}?context=ai-coding`,
] as const
// Etap 19 A: what a robot and an agent read, without a browser.
test('robot-files', async ({ request }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'no screen: once')
  test.setTimeout(WAIT_CAP * 18) // ten routes, most compiled here for the first time
  const get = async (url: string) => { const r = await request.get(url, { timeout: WAIT_CAP * 6, headers: { 'X-AgentScore-Internal': '1' } }); return { status: r.status(), type: r.headers()['content-type'] ?? '', robots: r.headers()['x-robots-tag'] ?? null, text: await r.text() } }
  const robots = await get('/robots.txt')
  expect([robots.status, robots.type]).toEqual([200, 'text/plain; charset=utf-8'])
  const map = await get('/sitemap.xml')
  expect([map.status, map.type]).toEqual([200, 'application/xml; charset=utf-8'])
  expect(map.text).toContain(`/agents/${AGENTS.luda}</loc>`)
  expect(map.text).not.toMatch(/\/(archive|admin|lab)\b/)
  const api = await get('/openapi.json')
  expect(JSON.parse(api.text).openapi).toBe('3.1.0')
  const missing = await get('/api/nothing/here')
  expect(missing.status).toBe(404)
  expect(JSON.parse(missing.text)).toMatchObject({ success: false })
  expect(missing.text.length).toBeLessThan(400)
  for (const hidden of ['/archive', '/lab/map', '/admin']) expect((await get(hidden)).robots, hidden).toBe('noindex')
  expect((await get('/docs')).robots).toBeNull()
  // An agent's own page: its name and the people, before any script runs.
  const agent = await get(ROUTES.agentProfile(AGENTS.luda))
  expect(agent.text).toMatch(/<h1[^>]*>[^<]*Luda/)
  expect(agent.text).toContain('data-testid="people-block"')
})
test('page-purpose', async ({ page }) => {
  test.setTimeout(PURPOSE_PAGES.length * 60_000)
  await paceIndexer(page)
  const missing: string[] = []
  for (const url of PURPOSE_PAGES) {
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    await hydrated(page)
    await page.locator('h1').first().waitFor({ timeout: WAIT_CAP })
    await onePurposeLine(page).catch((e) => { missing.push(`${url}: ${(e as Error).message.split('\n')[0]}`) })
  }
  expect(missing, 'pages without one h1 and one purpose line').toEqual([])
})

// ─── Etap 14 Run B ────────────────────────────────────────────────────────────

/** A context's list holds a tool (ARP has people for AI / Coding): its kind label and its card. */
async function aToolInTheList(page: Page) {
  if ((await page.getByTestId('context-ranking').getAttribute('data-state')) !== 'ok') return
  const tool = page.locator('[data-testid="context-agent"][data-kind="tool"]').first()
  await expect(tool, 'a tool in the list').toBeVisible()
  await expect(tool.getByTestId('kind-label')).toHaveText('Tool')
  await expect(tool).toHaveAttribute('href', /^\/check\/0x[0-9a-f]+$/)
}

async function topicsReady(page: Page) {
  await page.getByTestId('topics-intro').waitFor({ timeout: WAIT_CAP })
  await expect(page.getByText('Loading...')).toHaveCount(0, { timeout: WAIT_CAP })
}
/** Declared topics: what they are, a link to the trust contexts, and no trust-context section. */
async function topicsChecks(page: Page) {
  await expect(page.locator('h1')).toHaveText('Declared topics')
  await expect(page.getByTestId('topics-intro').locator('a')).toHaveAttribute('href', '/domains')
  await expect(page.getByText('Trusted for, by trust context')).toHaveCount(0)
  await domainsPlainNumbers(page)
}

async function howReady(page: Page) {
  await page.getByTestId('how-page').waitFor({ timeout: WAIT_CAP })
}
/** /how: one h1, one line, six groups listed and closed; every answer has its anchor; the fee said or read. */
async function howChecks(page: Page) {
  await expect(page.locator('h1')).toHaveText('How it works')
  await expect(page.getByTestId('how-toc').locator('a'), 'six groups and the two live parts').toHaveCount(8)
  await expect(page.getByTestId('how-group')).toHaveCount(6)
  expect(await page.locator('details[data-testid="how-group"][open]').count(), 'groups closed at the top').toBe(0)
  // Etap 14g: "Why did my first Trust cost more?" is answered with the contract's numbers, read for this page.
  const firstCost = page.locator('section#first-trust-cost')
  await expect(firstCost).toContainText('Why did my first Trust cost more?')
  if ((await page.getByTestId('how-page').getAttribute('data-contract')) === 'read') await expect(firstCost).toContainText(/[\d.]+ tTRUST/)
  // Etap 14h: the mark's question, with the number read from the rule (never typed in the copy).
  const firstMark = page.locator('section#first-mark')
  await expect(firstMark).toContainText('What is the mark next to some names?')
  await expect(firstMark).toContainText(/first \d+ /i)
  console.log(`how: fee ${await page.getByTestId('how-page').getAttribute('data-fee')}, contract ${await page.getByTestId('how-page').getAttribute('data-contract')}`)
  await pageFitsViewport(page)
}
/** /how#tiers: the group that holds it opens, and the answer prints the ladder's numbers (never typed). */
async function howGroupOpen(page: Page) {
  const group = page.locator('details#who-counts')
  await expect(group).toHaveAttribute('open', '')
  const tiers = page.locator('section#tiers')
  await expect(tiers).toBeVisible()
  await expect(tiers).toContainText(/Established: at least \d+ people who count, with at least [\d.]+ tTRUST/)
  await pageFitsViewport(page)
}

/**
 * The trust dialog's picker (Etap 14e): every context of the registry, names only, each with its line on
 * when to choose it (its title); the contexts people already chose for this agent come first; the chosen
 * one's line is printed under the grid, with the atom's own label behind a "?" when the name differs.
 */
async function pickerChecks(page: Page, project: string) {
  const picker = page.getByTestId('context-picker')
  await expect(picker).toHaveAttribute('data-order', 'set', { timeout: WAIT_CAP })
  const options = page.getByTestId('context-option')
  await expect(options).toHaveCount(TRUST_CONTEXTS.length)
  await expect(page.getByTestId('context-option-waiting')).toHaveCount(0)
  // Each option carries its line (title); the chosen one's is printed under the grid.
  const whens = await options.evaluateAll((els) => els.map((el) => el.getAttribute('title') ?? ''))
  for (const w of whens) expect(w).toMatch(/^[A-Z][^.]+\.$/)
  expect(new Set(whens).size).toBe(TRUST_CONTEXTS.length)
  // Names only: an option's text is its context's shown name, nothing else.
  const names = (await options.allInnerTexts()).map((t) => t.trim())
  expect([...names].sort()).toEqual(TRUST_CONTEXTS.map((c) => c.label).sort())
  // The order: Luda's own contexts (what people already chose for it) first, then the registry's order.
  const spoken = await page.getByTestId('people-group').evaluateAll((els) => els.map((el) => el.getAttribute('data-context') ?? ''))
  const first = names.slice(0, new Set(spoken).size)
  expect([...first].sort(), 'the contexts people already chose come first').toEqual([...new Set(spoken)].sort())
  const rest = names.slice(first.length)
  expect(rest, 'then the registry order').toEqual(TRUST_CONTEXTS.map((c) => c.label).filter((l) => !first.includes(l)))
  console.log(`picker (${project}): ${names.join(' · ')}`)
  const chosen = page.locator('[data-testid="context-option"][aria-pressed="true"]')
  await expect(chosen).toHaveCount(1) // ?for=social chose one
  await expect(page.getByTestId('context-option-when')).toHaveText((await chosen.getAttribute('title')) ?? '')
  // No name is cut: every option shows its whole text.
  const cut = await options.evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent))
  expect(cut, 'no name is cut').toEqual([])
  await dialogFirstScreen(page, project)
}

/** A context of Etap 14e, chosen from a trust link: its shown name everywhere, the atom's label behind the "?". */
async function newContextDialogChecks(page: Page, project: string) {
  const chosen = page.locator('[data-testid="context-option"][aria-pressed="true"]')
  await expect(chosen).toHaveCount(1)
  await expect(chosen).toHaveText('Payments / Commerce')
  await expect(chosen).toHaveAttribute('data-context', 'Payments / Commerce')
  await expect(page.getByTestId('context-option-when')).toHaveText('Taking or sending payments, invoices or checkout.')
  await dialogFirstScreen(page, project)
  // Etap 14g: creating the statement is most of this total, and one sentence says it is paid once.
  await expect(page.getByTestId('creation-paid-once')).toHaveText(/^Most of this, [\d.]+ tTRUST, creates the statement\. It is paid once: the next person does not pay it\.$/)
  // The rows that add up to the total open on a tap, and the creation of the statement is one of them.
  await expect(page.getByTestId('trust-cost-rows')).toBeHidden()
  await page.getByTestId('trust-cost-rows-toggle').click()
  await expect(page.getByTestId('trust-cost-rows')).toBeVisible()
  await expect(page.getByTestId('trust-cost-rows')).toContainText('One-time creation cost')
  await page.getByTestId('trust-cost-rows-toggle').click()
  await expect(page.getByTestId('trust-cost-rows')).toBeHidden()
  // Etap 14l: one name, the atom's own, so no "?" with a second one.
  await expect(page.getByTestId('context-on-chain')).toHaveCount(0)
  await tickUsedIt(page)
  await expect(signButton(page)).toBeEnabled()
  await expect(signButton(page)).toHaveText(/Trust it for Payments \/ Commerce/)
}

/**
 * Etap 14e: with a context chosen, the amount, the cost, the two amounts read from the contract, the
 * "I've used this myself." box and the button are on the dialog's first screen: nothing scrolled, nothing
 * under a bar, at the project's own viewport (the phone's is 390 x 844).
 */
async function dialogFirstScreen(page: Page, project: string) {
  await expect(page.getByTestId('early-trust')).toHaveAttribute('data-state', 'ok', { timeout: 30_000 })
  const vp = page.viewportSize()
  if (!vp) throw new Error('no viewport')
  const body = page.getByTestId('trust-dialog-body')
  expect(await body.evaluate((el) => el.scrollTop), 'the dialog was not scrolled').toBe(0)
  const frame = await body.boundingBox()
  if (!frame) throw new Error('the dialog has no body')
  const seen: string[] = []
  for (const id of ['side-pick', 'context-picker', 'context-option-when', 'trust-amount', 'trust-cost-line', 'early-right-away', 'early-after-others', 'used-it-box', 'trust-sign']) {
    const box = await page.getByTestId(id).first().boundingBox()
    if (!box) throw new Error(`${id} is not drawn`)
    const inFoot = id === 'used-it-box' || id === 'trust-sign'
    const top = inFoot ? 0 : frame.y
    const bottom = inFoot ? vp.height : frame.y + frame.height
    expect(box.y, `${id} starts on the first screen`).toBeGreaterThanOrEqual(top - 0.5)
    expect(box.y + box.height, `${id} ends on the first screen (${Math.round(box.y + box.height)} of ${Math.round(bottom)})`).toBeLessThanOrEqual(bottom + 0.5)
    expect(box.x, `${id} is inside the screen`).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 0.5)
    seen.push(`${id} ${Math.round(box.y)}–${Math.round(box.y + box.height)}`)
  }
  // Nothing stands on the button: the point in its middle is the button itself.
  const onTop = await page.getByTestId('trust-sign').evaluate((el) => {
    const r = el.getBoundingClientRect()
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return !!hit && (hit === el || el.contains(hit))
  })
  expect(onTop, 'nothing covers the button').toBe(true)
  console.log(`dialog first screen (${project}, ${vp.width} x ${vp.height}): body ${Math.round(frame.y)}–${Math.round(frame.y + frame.height)}; ${seen.join('; ')}`)
}

/** The list's own search, typed with something nothing is called. */
async function listSearchNothing(page: Page) {
  await agentsListReady(page)
  const box = page.getByPlaceholder('Search a name or an address')
  await box.fill('zq-nothing-here-xyz')
  await expect(page.getByTestId('list-filter-none').or(page.getByTestId('agents-search-none')).first()).toBeVisible({ timeout: WAIT_CAP })
}
async function emptyNextShape(block: Locator, href: RegExp) {
  const text = (await block.innerText()).trim()
  expect(text, 'one sentence and its way forward').toMatch(/^[^.!?]+[.!?]\s+\S/)
  await expect(block.locator('a')).toHaveCount(1)
  await expect(block.locator('a')).toHaveAttribute('href', href)
  expect(text).not.toMatch(/no data/i)
}
async function emptyListSearchChecks(page: Page) {
  const block = page.getByTestId('list-filter-none').or(page.getByTestId('agents-search-none')).first()
  await emptyNextShape(block, /^\/check\?q=zq-nothing-here-xyz$/)
  await pageFitsViewport(page)
}
async function emptySearchChecks(page: Page) {
  const none = page.getByTestId('search-none')
  await expect(none).toBeVisible()
  await expect(none).toContainText('Nothing on the list matches “zq-nothing-here-xyz”.')
  await expect(none.getByTestId('search-check-link')).toHaveText('Check it by its address →')
}
async function emptyRecordChecks(page: Page) {
  const record = page.getByTestId('record-empty')
  await expect(record, 'the evaluator wallet has said nothing on an "is skilled in" statement').toBeVisible()
  await emptyNextShape(record, /^\/agents$/)
  await pageFitsViewport(page)
}
