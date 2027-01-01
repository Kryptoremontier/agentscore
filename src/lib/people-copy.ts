/**
 * People-first copy (Etap 5b; Etap 8a: Intuition's own words) — every human-facing string about
 * trust and backing on the agent surfaces (card, list row, modal, profile, landing, /check,
 * /domains), in one module: no string is duplicated across components (REPO_MAP §7 rule 2).
 *
 * Intuition's consumer app talks about people, things and trust ("24.1k people trust them",
 * "Choose a trust context"); so does AgentScore. One verb: "trust". To trust an agent for a trust
 * context (UI) = an attestation (protocol): the triple <agent> — is skilled in — <context> with a
 * deposit from your wallet; only distinct wallets with live shares count. "Trust context" (UI) =
 * one of the canonical domain buckets (`area` / `domain` in code and on the API). Backing is a
 * stake on the agent's own atom vault: capital on the agent itself, never called trust.
 *
 * Tier labels: Unverified · Established · Verified — `unverified` / `trusted` / `verified` on the
 * API, unchanged ("Trusted" as a tier name fought the verb: "1 person trusts it · not Trusted").
 * API field names, query params, tool names and enum values never change with this copy.
 *
 * Vocabulary (Etap 10a; docs/NEW_CORE_PLAN.md §2, the owner's decision): where Intuition has a
 * word, it is used; where it has none, plain English that fits it. `WORDS` below holds each one
 * once. The positive side is "Trust" (Intuition's FOR vault), the negative side "Against"
 * (AGAINST; on screen from Etap 11), taking it back is "Redeem", what an agent is trusted for is
 * a "trust context", a person's own block is "Your early Trust", and the rule about arriving
 * first is "Rewards of being early" (in the person's own dialog only). The words in
 * `WORDS_NOT_ON_AGENT_SCREENS` appear in no string of this module and nowhere in the trust
 * dialog or "Your early Trust"; "stake" and "signal" belong to developer docs and to the backing
 * screens, which are not trust.
 */

import { formatTTrust } from './format'
import { INTUITION_HUB_URL, TESTNET_FAUCET_URL } from './intuition-links'
import { plural, pluralize as count } from './plural'
import { COUNTS_AFTER_DAYS } from './trust-age'
import type { ItemKind, ItemUnusableReason } from './item-address'

/** "1 person" / "2 people". */
export const people = (n: number) => count(n, 'person', 'people')

// ─── Vocabulary (Etap 10a, plan §2) ───────────────────────────────────────────

/** Intuition's words, each written once. A word that changes is one edit here. */
export const WORDS = {
  /** The positive side: Intuition's FOR vault; its consumer app says "Trust". */
  trust: 'Trust',
  /** The negative side: Intuition's AGAINST (counter) vault. On screen from Etap 11. */
  against: 'Against',
  /** Taking it back: Intuition's "redeem". */
  redeem: 'Redeem',
  /** What an agent is trusted for (an `area` / `domain` on the API). */
  trustContext: 'trust context',
  /** The person's own block. */
  yourEarlyTrust: 'Your early Trust',
  /** The rule about arriving first — in the person's own dialog, nowhere else. */
  rewardsOfBeingEarly: 'Rewards of being early',
} as const

/** On no agent screen (plan §2). Tests read this module, the trust dialog and "Your early Trust" against the list. */
export const WORDS_NOT_ON_AGENT_SCREENS = ['stake', 'sell', 'buy', 'bonding curve', 'market', 'investment', 'returns', 'profit', 'yield', 'APY'] as const

// ─── Trusting: the action ────────────────────────────────────────────────────

/** The page's one primary CTA (desktop section button, phone sticky bar). */
export const VOUCH_CTA = 'Trust this agent'
/** The card's inline CTA after its people line. */
export const VOUCH_SHORT = WORDS.trust
/** Screen-reader name of a card's CTA, and the trust dialog's title. */
export const vouchFor = (agentName: string) => `Trust ${agentName}`
/** Why the wallet-connect modal opened, and the dialog's disconnected step. */
export const connectToVouch = (agentName: string) => `Connect a wallet to trust ${agentName}.`
/** A wallet's own name stands as it is written ("imToken"); ours opens a sentence. */
const opened = (name: string) => (name === 'your wallet' ? 'Your wallet' : name)
/** The wallet dialog (components/wallet/ConnectModal.tsx): it answers every tap, and stays open until the wallet does. */
/** What tTRUST is: on /how, and over the wallets before anybody connects one (Etap 20 A). */
export const WHAT_IS_TTRUST = 'Intuition’s testnet token, free from the Intuition Hub. Nothing here is real money.'
/** The answer on /how about the cost. */
export const COST_HREF = '/how#what-does-it-cost'
export const WALLET_DIALOG = {
  title: 'Connect a wallet',
  cost: 'What does it cost?',
  /** A wallet in this browser that gives no name of its own. */
  here: 'Wallet in this browser',
  hereNote: 'In this browser',
  /** How a sentence names that one. */
  yours: 'your wallet',
  later: { coinbaseWalletSDK: 'Its app or browser extension', walletConnect: 'Any wallet app on your phone' } as Record<string, string>,
  /** WalletConnect is named only when it is offered under the line. */
  none: (walletConnect: boolean) => `No wallet in this browser. On a phone, open this page inside your wallet’s own browser${walletConnect ? ', or use WalletConnect' : ''}.`,
  copy: 'Copy this page’s address', copied: 'Address copied', copyRefused: 'Couldn’t copy. The address is at the top of your browser.',
  waiting: (name: string) => `Waiting for ${name}. Say yes there, or pick another way.`,
  opening: (name: string) => `Opening ${name}…`,
  refused: (name: string) => `${opened(name)} was told no, so nothing is connected. Try again, or pick another way.`,
  busy: (name: string) => `${opened(name)} is already asking you. Open it and answer there.`,
  gone: (name: string) => `${opened(name)} didn’t answer in this browser. Pick another way.`,
  failed: (name: string) => `${opened(name)} didn’t connect. Try again, or pick another way.`,
  notLoaded: (name: string) => `Couldn’t open ${name}. Check your connection and try again.`,
}
export const VOUCH_WRONG_NETWORK = 'Your wallet is on another network. Trust lives on Intuition Testnet.'
export const VOUCH_AREA_LABEL = 'Trust context' // WORDS.trustContext, as a label
export const VOUCH_PICK_AREA = 'Choose a trust context'
/** The dialog's confirm button once a trust context is chosen. */
export const vouchIn = (areaLabel: string) => `Trust it for ${areaLabel}`
/** Under the amount, when it is below the default (Etap 9b): the promise holds only from the default up. */
/** The FeeProxy fee couldn't be read: the dialog stops; nothing is guessed (Etap 9b). */
export const FEE_UNREAD = 'Can’t read the fee right now. Try again in a minute.'
export const FEE_RETRY = 'Try again'
/** Before the first wallet window: the whole cost, the fee read live from the contract. */
export const trustCostLine = (amount: string, fee: string, total: string) => `${behindIt(amount)} · fee ${fee} tTRUST · total ${total} tTRUST, plus gas`
/** "0.04 tTRUST behind it" — the amount a person puts behind their Trust. */
export const behindIt = (amount: string) => `${amount} tTRUST behind it`
/** The dialog's amount field, and the rows of its cost breakdown. */
export const TRUST_AMOUNT_LABEL = 'Amount (tTRUST)'
export const COST_ROW = {
  amount: 'Behind it',
  creation: 'One-time creation cost',
  fixedFee: 'Fixed fee',
  percentageFee: 'Percentage fee',
  total: 'Total charged',
} as const
/** On a phone the rows are folded under the cost line; this opens and closes them. */
export const COST_ROWS_TOGGLE = { show: 'What’s in the total', hide: 'Hide the rows' } as const
export const TRUST_NO_FUNDS = 'Not enough tTRUST for the amount and the fees.'
export const TRUST_AMOUNT_INVALID = 'The amount must be greater than zero.'
/**
 * The contract's own minimum deposit, read from it (Etap 14g): an amount under it is refused by the
 * contract, so the dialog says so and offers nothing to sign. The number is the contract's, never ours.
 */
export const trustBelowMinimum = (minimum: string) => `The contract takes no less than ${minimum} tTRUST. Choose a larger amount.`
/** The minimum deposit and the creation costs couldn't be read: nothing is shown, nothing is signed. */
export const MINIMUMS_UNREAD = 'Couldn’t read the contract’s minimum deposit and creation costs right now, so nothing was signed. Try again in a minute.'
/**
 * When creating what does not exist yet is most of the total: one plain sentence, with the amount
 * the contract charges for it (read). `withItem` = the tool's own entry is created too.
 */
export const creationPaidOnce = (creation: string, withItem: boolean) =>
  `Most of this, ${creation} tTRUST, ${withItem ? 'lists it and creates the statement' : 'creates the statement'}. It is paid once: the next person does not pay it.`
export const trustBelowDefault = (defaultAmount: string) => `Below ${defaultAmount}, three people may not reach Verified.`
/** The cost preview's note when this deposit creates the claim on-chain. */
export const firstVouchNote = (areaLabel: string, txCount: number) =>
  `First to trust this agent for ${areaLabel} — includes a one-time on-chain setup (${count(txCount, 'transaction', 'transactions')}).`
/** "You trusted it for 📚 Knowledge / Productivity · 0.04 tTRUST behind it". */
export const VOUCH_SUCCESS = 'You trusted it for'
export const VOUCH_INDEXING = 'New trust may take a minute to show up here (indexing).'
/** The read-back under the button: "You trust Luda for …" — VOUCHED_FOR, the name, VOUCHED_FOR_CONTEXT, the contexts. */
export const VOUCHED_FOR = 'You trust'
export const VOUCHED_FOR_CONTEXT = 'for'
/** The dialog's no-tTRUST step. */
export const NEED_TTRUST = 'You need a little testnet tTRUST to trust an agent — it’s free.'

// ─── Not enough tTRUST, and the way to the faucet (Etap 14j) ─────────────────
// Before any signature that carries value, the wallet's balance is compared with the total the
// contract asks plus gas (lib/enough-balance.ts). Short: this line and the faucet's button stand
// where the sign button was. Not read: no signature either.

/** In place of the sign button: what the wallet has (rounded down) and what this needs with gas (rounded up). */
export const walletShort = (have: string, need: string) => `Your wallet has ${have} tTRUST. This needs about ${need}.`
/** The one button to Intuition's own testnet faucet (lib/intuition-links.ts); never drawn on mainnet. */
export const GET_FREE_TTRUST = 'Get free tTRUST'
export const GET_FREE_TTRUST_TITLE = 'Opens Intuition’s testnet faucet in a new tab'
/** The balance (or the chain's gas price) could not be read: nothing is offered to sign. */
export const BALANCE_UNREAD = 'Couldn’t read your balance right now'
export const BALANCE_RETRY = 'Try again'
/** The You page and the wallet menu, when the balance is under the cheapest Trust (the contract's minimum deposit plus fee). */
export const LOW_ON_TTRUST = 'Low on tTRUST'

// ─── Your early Trust (Etap 9c; Etap 10a: Intuition's words, thesis P7) ──────
// The block only the person sees: their Trust in this agent, one row per trust context, with what
// they put in, what the contract pays if they redeem now, their place among the people who trust
// it, who pays a gain, and "Redeem". No market words in this block (a test reads it).

export const YOUR_TRUST_HEADING = WORDS.yourEarlyTrust
/** Who pays (thesis P7, the owner's sentence), and what redeeming does to the count. */
export const EARLY_WHO_PAYS = 'A gain is paid from the deposits of people who came later; when early people redeem, later positions are worth less.'
export const REDEEM_STOPS_COUNTING = 'If you redeem, you stop counting here.'
export const YOUR_TRUST_NOTE = `${EARLY_WHO_PAYS} ${REDEEM_STOPS_COUNTING}`
export const YOUR_TRUST_UNREAD = 'Can’t read your trust right now. Try again in a minute.'
export const REDEEM = WORDS.redeem
export const REDEEM_HELPER = 'Take your trust back at any time.'
export const REDEEM_KEEP = 'Keep it'
/** "1st", "2nd", "3rd", "4th", "11th", "21st". */
export function ordinal(n: number): string {
  const tens = n % 100
  const suffix = tens >= 11 && tens <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th'
  return `${n}${suffix}`
}
/** A row's first line: what this wallet put in and has not taken out, in tTRUST. */
export const youPutIn = (amount: string) => `You put in ${amount}.`
/** …and what the contract pays for it now (its own preview, after its fees). */
export const ifYouRedeemNow = (amount: string) => `If you redeem now: ${amount}, after fees.`
/** In place of an amount that could not be read. Never a number. */
export const EARLY_UNREAD = 'We couldn’t read this right now.'
/** A row's second line: the person's place among the people who trust it for this context. */
export const yourPlace = (place: number, of: number) => `You were ${ordinal(place)} of ${of}.`
export const trustingSince = (ms: number) => `Since ${dayOf(ms)}.`
/** The live preview in the confirm step, read from the contract before signing. */
export const redeemPreview = (amount: string) => `You get back ${amount}, plus gas.`
export const REDEEM_PREVIEW_READING = 'Reading what comes back…'
export const REDEEM_PREVIEW_FAILED = 'Can’t read what comes back right now. Try again in a minute.'
export const REDEEM_RETRY = 'Try again'
export const redeemSign = (contextLabel: string) => `Redeem my trust for ${contextLabel}`
export const REDEEM_PENDING = 'Confirm in your wallet. Do not close this window.'
export const REDEEM_CANCELLED = 'You cancelled in your wallet. Nothing changed.'
export const REDEEM_FAILED = 'The redemption didn’t go through. Nothing changed.'
export const redeemDone = (contextLabel: string) => `Done. You no longer trust it for ${contextLabel}.`
export const REDEEM_COUNTING = 'Reading who trusts it now…'
export const REDEEM_COUNT_UNREAD = 'Couldn’t read who trusts it now. The page will catch up.'
export const REDEEM_INDEXING = 'The count may take a minute to catch up (indexing).'

// ─── Before signing a Trust: being early (Etap 10a) ───────────────────────────
// Only in the person's own dialog. Never on a card, a badge or the builder's block.

/** "You’d be the 4th person." */
export const youdBeNth = (n: number) => `You’d be the ${ordinal(n)} person.`
export const EARLY_RULE = `${WORDS.rewardsOfBeingEarly}: if more people follow, your Trust can grow. If earlier people redeem, it shrinks.`
export const EARLY_RIGHT_AWAY = 'If you redeem right away'
export const EARLY_AFTER_OTHERS = 'If everyone before you redeems first'
export const EARLY_READING = 'Reading what comes back…'
export const EARLY_FAILED = `${EARLY_UNREAD} Try again in a minute.`
export const EARLY_RETRY = 'Try again'
/** After the Trust is confirmed: from when this person counts. */
export const youCountFrom = (ms: number) => `You count toward its tier from ${dayOf(ms)}.`
/** "just now" / "12 s ago" / "3 min ago" — how old a read is. */
export const readAgo = (seconds: number) => seconds < 5 ? 'just now' : seconds < 60 ? `${Math.floor(seconds)} s ago` : `${Math.floor(seconds / 60)} min ago`
/** After a redemption, from a new read: "Now: 1 person trusts it · Unverified · read 4 s ago". */
export const trustNowLine = (n: number, tierLabel: string, age: string, against = 0) => `Now: ${twoSidesShort(n, against)} · ${tierLabel} · read ${age}`

// ─── Who trusts it: the count and the trust contexts ─────────────────────────

/** "1 person trusts it" / "2 people trust it" (0: "0 people trust it"; most surfaces say NOBODY_VOUCHES). */
export const peopleVouch = (n: number) => `${people(n)} ${plural(n, 'trusts it', 'trust it')}`

/** "Trust context" / "trust contexts" — Intuition's word for what an agent is trusted for (an `area` on the API). */
export const trustContexts = (n: number) => count(n, 'trust context', 'trust contexts')

/** "for Knowledge / Productivity" when one trust context, "for 2 trust contexts" when more. */
export const forAreas = (areaLabels: readonly string[]) =>
  areaLabels.length === 1 ? `for ${areaLabels[0]}` : `for ${trustContexts(areaLabels.length)}`

/** The card's and the section's people line: "1 person trusts it for Knowledge / Productivity". */
export const peopleLine = (n: number, areaLabels: readonly string[]) => `${peopleVouch(n)} ${forAreas(areaLabels)}`

export const NOBODY_VOUCHES = 'Nobody trusts it yet'

// ─── Two sides on every surface (Etap 11) ─────────────────────────────────────

/** "1 person is against it" / "2 people are against it". */
export const peopleAgainst = (n: number) => `${people(n)} ${plural(n, 'is against it', 'are against it')}`
/**
 * The people line with both sides: "3 people trust it for AI / Coding · 1 person is against it".
 * Nobody against: the line as it always was. Nobody for: "Nobody trusts it yet · 1 person is against it".
 * The other side is never left out when it exists.
 */
export const twoSidesLine = (nFor: number, areaLabels: readonly string[], nAgainst: number) =>
  nAgainst === 0 ? peopleLine(nFor, areaLabels)
    : nFor === 0 ? `${NOBODY_VOUCHES} · ${peopleAgainst(nAgainst)}`
      : `${peopleLine(nFor, areaLabels)} · ${peopleAgainst(nAgainst)}`
/** The same without the trust contexts (the badge, a list tile's short line): "3 people trust it · 1 person is against it". */
export const twoSidesShort = (nFor: number, nAgainst: number) =>
  nAgainst === 0 ? peopleVouch(nFor)
    : nFor === 0 ? peopleAgainst(nAgainst)
      : `${peopleVouch(nFor)} · ${peopleAgainst(nAgainst)}`
/** The badge's middle part, short enough for a badge: "3 trust it · 1 against". */
export const badgeSides = (nFor: number, nAgainst: number) =>
  nAgainst === 0 ? peopleVouch(nFor)
    : nFor === 0 ? peopleAgainst(nAgainst)
      : `${nFor} ${plural(nFor, 'trusts', 'trust')} it · ${nAgainst} against`
/** The side next to a name in a list of people. */
export const SIDE_LABEL = { trust: 'Trust', against: 'Against' } as const
/** "Dec 1, 2026": a day with its year, for a date that can be a year old. */
export const dayYearOf = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
/** Next to a name: "1st · since Dec 1, 2026"; without a place when a start could not be read. */
export const sinceLine = (place: number | null, ms: number | null) =>
  ms === null ? 'since an unknown day' : place === null ? `since ${dayYearOf(ms)}` : `${ordinal(place)} · since ${dayYearOf(ms)}`
/** An amount under the dust floor: here, never counted. */
export const BELOW_FLOOR = 'under 0.01 tTRUST: not counted'
/** One wallet, one side: the wallets on both sides of a statement, said wherever people are listed. */
export const BOTH_SIDES_HEADING = 'On both sides'
export const BOTH_SIDES_RULE = 'One wallet, one side: a wallet on both sides of a statement is not counted on either.'
export const bothSidesFor = (areaLabels: readonly string[]) => `on both sides ${forAreas(areaLabels)}: not counted on either`
/** The people list's own heading and its accessible name. */
export const WHO_SAID_WHAT = 'Who said what'

// ─── The People block (Etap 12f): one way to show people on every surface ─────

/** The block's heading, on the agent page, the /agents modal, /check and an item's card. */
export const PEOPLE_HEADING = 'People'
/** The other side of the people line when nobody is there. */
export const NO_ONE_AGAINST = 'no one is against it'
export const NO_ONE_TRUSTS = 'No one trusts it'
/**
 * The line under "People", from the counts (everyone live, as every display count):
 *  - "1 person trusts it · no one is against it"
 *  - "3 people trust it · 1 person is against it"
 *  - "No one trusts it · 1 person is against it"
 *  - nobody on either side: "Nobody has said anything about this yet." (ITEM_NOBODY); with a wallet on
 *    both sides only (counted on neither), "No one trusts it · no one is against it".
 */
export const peopleBlockLine = (nFor: number, nAgainst: number, bothSides = 0) =>
  nFor === 0 && nAgainst === 0 && bothSides === 0 ? ITEM_NOBODY
    : `${nFor === 0 ? NO_ONE_TRUSTS : peopleVouch(nFor)} · ${nAgainst === 0 ? NO_ONE_AGAINST : peopleAgainst(nAgainst)}`

// ─── The card (Etap 18): the first phone screen answers "Can I use this?" ─────
// The main line and the small line under it are put together in lib/people-standing.ts; every word is here.

const says = (n: number) => `${people(n)} ${plural(n, 'says', 'say')}`
/** The card's one main line, from everyone live on each side: "3 people say it works. 1 says it didn’t." */
export const worksLine = (nFor: number, nAgainst: number) =>
  nAgainst === 0 ? `${says(nFor)} it works.`
    : nFor === 0 ? `${says(nAgainst)} it didn’t work.`
      : `${says(nFor)} it works. ${nAgainst} ${plural(nAgainst, 'says', 'say')} it didn’t.`
/** Only wallets on both sides of a statement: counted on neither, so nobody is quoted. */
export const bothSidesOnlyLine = (n: number) => `${people(n)} ${plural(n, 'is', 'are')} on both sides.`
/** A row of the list (Etap 18): the card's main line without its full stop, and for what. */
export const rowSays = (nFor: number, nAgainst: number, disputed: boolean) => (disputed ? disputedMain(worksLine(nFor, nAgainst)) : worksLine(nFor, nAgainst)).replace(/\.$/, '')
/** The same row when the only person who spoke about AgentScore itself is the one who builds it (lib/own-builder.ts). */
export const ROW_BUILDER_SAYS = 'Its builder says it works'
export const rowFor = (contexts: readonly string[]) => (contexts.length > 2 ? `for ${contexts[0]} and ${contexts.length - 1} more` : `for ${contexts.join(' and ')}`)
export const ROW_NOBODY = 'Nobody has said yet'
export const PEOPLE_UNREAD_MAIN = 'Couldn’t read who has spoken.'
export const PEOPLE_UNREAD_NOTE = 'That is not “nobody”. Try again in a moment.'
export const disputedMain = (line: string) => `${DISPUTED_LABEL}. ${line}`
/** "Counts from Jan 5." when one person is all there is; "1 counts from Jan 6, 2 from Jan 8." otherwise. */
export const COUNTS_FROM_ALONE = (day: string) => `Counts from ${day}.`
export const countsFromGroups = (groups: ReadonlyArray<{ n: number; day: string }>, side: 'trust' | 'against', bothSpoke: boolean) =>
  `${groups.map((g, i) => `${g.n}${i === 0 ? `${side === 'against' && bothSpoke ? ' against' : ''} ${plural(g.n, 'counts', 'count')}` : ''} from ${g.day}`).join(', ')}.`
export const countLaterLine = (n: number, day: string) => `${n} count later, the first from ${day}.`
export const startUnreadLine = (n: number) => `${n} ${plural(n, 'does', 'do')} not count yet: we couldn’t read since when.`
export const belowFloorLine = (n: number) => `${n} put in ${BELOW_FLOOR.replace(':', ` and ${plural(n, 'is', 'are')}`)}.`
/** What the next rung takes: "It takes 2 people for Established." */
export const takesPeople = (n: number, tierLabel: string) => `It takes ${n} people for ${tierLabel}.`
export const takesAmount = (tTrust: string, tierLabel: string) => `It takes ${tTrust} tTRUST put in between them for ${tierLabel}.`
export const tierFromSentence = (tierLabel: string, day: string) => `${tierLabel} from ${day}.`
/** The connected wallet's own line in the list of people. */
export const YOU_MARK = 'You'
/** The rows of the card: everything that is not the answer, one tap deeper. */
export const CARD_ROW = {
  registry: 'What its registry says',
  read: 'What we read about it',
  runsOn: 'What it runs on',
  reports: 'Reports from agents',
  events: 'Every event so far',
  when: 'When, and how much',
  builder: 'Built it? Link and badge',
  wrong: 'Something is wrong here',
  about: 'About it',
  problems: 'Problems people reported',
  backing: 'Backing',
  history: 'Backers and activity',
  details: 'Details',
} as const
/** An atom that is no listed agent and has no ERC-8004 identity we know: shown for what people said about it. */
export const AGENT_ON_CHAIN_ONLY = 'On Intuition, not in our list'
/** /agents/[id] before its name is known (the page's description for a robot). */
export const AGENT_PAGE_DESCRIPTION = 'Who trusts this agent, who is against it, and for what.'
/** Under an agent's name: what it is, and where it comes from. */
export const agentKindLine = (origin: string) => `Agent · ${origin}`
export const ROW_UNREAD = 'couldn’t read'
/** The row to its map: "Runs on 1 tool" when the number is known (the map's own number), else the row's name. */
export const runsOnRow = (n: number | null) => (n === null ? CARD_ROW.runsOn : n === 0 ? 'Runs on nothing else' : `Runs on ${n} ${plural(n, 'tool', 'tools')}`)
/** Over a registry's own words, when there is a warning: who warns. Never our own verdict. */
export const whoWarns = (who: string) => `${who} warns about this.`
export const REPOSITORY_WARNS = 'Its repository names another package.'
export const whoSaysNew = (who: string) => `${who} says this is new.`
export const moreWarnings = (n: number) => `${n} more ${plural(n, 'warning', 'warnings')}`
/** The folded line over a card: what was looked up, and the way to look up something else. */
export const CHECK_CHANGE = 'Change'
export const CHECK_CONFIG_LINK = 'Check a whole config'
export const LINK_COPY = 'Copy this page’s link'
/** The search (⌘K), Etap 12h: its box, its sections and its two honest states. */
export const SEARCH_PLACEHOLDER = 'Search an agent, a tool or an address'
export const SEARCH_SPOKEN = 'People have spoken'
export const SEARCH_TOOLS = 'Tools people use'
export const SEARCH_NOBODY_YET = 'Nobody has spoken yet'
export const SEARCH_SKILLS = 'Skills'
export const SEARCH_CLAIMS = 'Claims'
export const SEARCH_UNREAD = 'Couldn’t read the list right now.'
export const searchNoResults = (q: string) => `Nothing on the list matches “${q}”.`
/** The search's way forward when nothing matches (Etap 14 Run B): the card by its address. */
export const SEARCH_CHECK_LINK = 'Check it by its address'
/** A row's "by": the wallet that registered it (never the FeeProxy). */
export const SEARCH_BY = 'by'
/** The search (⌘K) with nobody on either side (Etap 12g). */
export const SEARCH_NOBODY = 'Nobody has said anything yet'
/**
 * The search (⌘K), next to a name (Etap 12g): the People block's counts in a short form, never a backing score.
 *  - "1 person trusts it" · "3 people trust it · 1 against" · "No one trusts it · 2 against"
 *  - nobody: "Nobody has said anything yet"; a wallet on both sides only: "No one trusts it · no one is against it".
 * A failed read has no line at all (the caller draws nothing), never a zero.
 */
export const searchPeopleLine = (nFor: number, nAgainst: number, bothSides = 0) =>
  nFor === 0 && nAgainst === 0 ? (bothSides === 0 ? SEARCH_NOBODY : `${NO_ONE_TRUSTS} · ${NO_ONE_AGAINST}`)
    : nAgainst === 0 ? peopleVouch(nFor)
    : `${nFor === 0 ? NO_ONE_TRUSTS : peopleVouch(nFor)} · ${nAgainst} against`
/**
 * The small line under a trust context's names: what the people put in, never larger than a count.
 * One side: "0.0307 tTRUST put in"; both: "Trust: 0.0307 tTRUST put in · Against: 0.0100 tTRUST put in".
 */
export const putInLine = (trust: string | null, against: string | null) =>
  trust !== null && against !== null ? `${WORDS.trust}: ${trust} tTRUST put in · ${WORDS.against}: ${against} tTRUST put in`
    : `${trust ?? against} tTRUST put in`
/** More names than are shown in one trust context. */
export const showAllPeople = (n: number) => `Show all ${n}`
export const SHOW_FEWER_PEOPLE = 'Show fewer'

/** The tier chip's subtitle under Verified: "1 of 3 people needed to verify"; "—" while loading. Never "0 of 3" (Etap 18): "3 people needed to verify". */
export const tierProgress = (n: number | null, needed: number) => (n === 0 ? `${needed} people needed to verify` : `${n ?? '—'} of ${needed} people needed to verify`)
export const TIER_UNREAD = 'Tier unavailable — couldn’t read who trusts it'

// ─── The 7 days (Etap 10a, thesis P7) ─────────────────────────────────────────

/** The rule in one line (tier tooltip, /docs, llms.txt). */
export const COUNTS_AFTER_RULE = `A person counts once they have trusted it for ${COUNTS_AFTER_DAYS} days.`
/** "Dec 13": the UTC day a date falls on. */
export const dayOf = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
/** Next to a person who does not count yet. null = the start of their position could not be read. */
export const countsFromLine = (ms: number | null) => (ms === null ? 'not counted yet' : `counts from ${dayOf(ms)}`)
/** "2 people not counted yet". */
export const notCountedYet = (n: number) => `${people(n)} not counted yet`
/** The chip's line while people wait: "3 people trust it · Verified from Dec 13". */
export const tierFromLine = (peopleHere: number, tierLabel: string, ms: number) => `${peopleVouch(peopleHere)} · ${tierLabel} from ${dayOf(ms)}`
/**
 * The tier chip's subtitle, one derivation for the chip, the story card and the share image.
 *  - somebody here will lift the tier: "3 people trust it · Verified from Dec 13";
 *  - somebody waits and changes nothing yet: "1 of 3 people needed to verify · 1 person not counted yet";
 *  - otherwise the progress line; nothing at Verified.
 */
export function tierNote(
  tier: {
    tier: keyof typeof TIER_LABEL; attesters: number; attestersPending?: number; pending?: { tier: keyof typeof TIER_LABEL; from: number } | null
    /** Etap 11: the other side. */
    disputed?: boolean; against?: number; disputedFrom?: number | null
  },
  needed: number,
): string | null {
  // Disputed: the chip says so, and the line says how many of the people who count are against it.
  if (tier.disputed) return againstOfCounted(tier.against ?? 0, tier.attesters + (tier.against ?? 0))
  const waiting = tier.attestersPending ?? 0
  // People against who are waiting will make it Disputed: said with its date, never left out.
  const soon = typeof tier.disputedFrom === 'number' ? disputedFromLine(tier.disputedFrom) : null
  if (tier.pending) return [tierFromLine(tier.attesters + waiting, TIER_LABEL[tier.pending.tier], tier.pending.from), soon].filter(Boolean).join(' · ')
  const base = tier.tier === 'verified' ? null : tierProgress(tier.attesters, needed)
  const line = waiting > 0 ? [base, notCountedYet(waiting)].filter(Boolean).join(' · ') : base
  return soon ? [line, soon].filter(Boolean).join(' · ') : line
}
/** Under a Disputed chip: "2 of 5 people who count are against it". */
export const againstOfCounted = (against: number, everyone: number) => `${against} of ${people(everyone)} who count ${plural(against, 'is', 'are')} against it`
/** "Disputed from Dec 15": people against who are here and do not count yet will make it so. */
export const disputedFromLine = (ms: number) => `Disputed from ${dayOf(ms)}`
/**
 * Tier labels on screen (Etap 8a). The API values stay `unverified` / `trusted` / `verified`; only
 * `trusted` reads differently — "Established" — because "Trusted" fought the verb ("1 person trusts
 * it · not Trusted"). The rule (thesis §6) is unchanged.
 */
export const TIER_LABEL = { unverified: 'Unverified', trusted: 'Established', verified: 'Verified' } as const
/**
 * Etap 11 — the fourth state on screen. Not an API tier value: the API says `tier: "unverified"`
 * with `disputed: true` (thesis §6 P3).
 */
export const DISPUTED_LABEL = 'Disputed'
/** What makes an item Disputed (thesis §6 P3), as the chip's "?" and /docs say it. */
export const DISPUTED_RULE_LINE = 'at least 2 people against, with 0.05 tTRUST behind them, and at least one in three of everyone who spoke'
export const DISPUTED_SENTENCE = `${DISPUTED_LABEL}: at least 2 people, with at least 0.05 tTRUST behind them, and at least one in three of everyone who spoke, are against it.`
/** Trust, on-chain — written once in /docs (For developers) and llms.txt. */
export const TRUST_ONCHAIN_MAPPING =
  'Trusting an agent for a trust context = the triple `<agent> — is skilled in — <context>` with a deposit from your wallet. Only distinct wallets with live shares count.'
/** One line per tier: what it takes. */
export const TIER_RULE = {
  verified: 'at least 3 people and 0.1 tTRUST',
  trusted: 'at least 2 people and 0.05 tTRUST',
  unverified: 'fewer than 2 people, or too little tTRUST',
} as const
/** The one line that maps the Established label to its API value (tier explainer, /docs, llms.txt). */
export const ESTABLISHED_MAPPING = `${TIER_LABEL.trusted} (\`trusted\` in the API): ${TIER_RULE.trusted}`
export const TIER_TOOLTIP =
  'The tier comes only from people who trust the agent: how many distinct wallets, and how much tTRUST is behind their trust. ' +
  `Verified: at least 3 people and 0.1 tTRUST. ${ESTABLISHED_MAPPING}. Otherwise Unverified. ` +
  `${DISPUTED_SENTENCE} ` +
  `${COUNTS_AFTER_RULE} Backing the agent never changes it; one wallet can never lift it or make it Disputed.`

// ─── Sections ────────────────────────────────────────────────────────────────

export const WHO_VOUCHES_HEADING = 'Who trusts it, and for what'
export const WHO_VOUCHES_UNREAD = 'Couldn’t read who trusts it right now — this is not an empty record.'
/** The row's expander: the wallets behind that trust context. */
export const WHO = 'who'

export const EMPTY_VOUCH_TITLE = 'Unverified — nobody trusts it yet'
export const EMPTY_VOUCH_BODY =
  'Nobody has trusted this agent for any trust context yet. Be the first — choose a trust context, put a little tTRUST behind it, with your wallet on it.'

export const SAYS_IT_DOES_HEADING = 'Says it does'
export const SAYS_IT_DOES_NOTE = '— self-declared, nobody has trusted it for this yet'
export const SAYS_IT_DOES_UNREAD = 'Couldn’t read what it says it does right now — this is not an empty record.'

export const BACKERS_HEADING = 'Backers'
/** Backing, in one line (Etap 8a): what it is and what it never does. */
export const BACKING_EXPLAINER = 'Capital on the agent itself. It never changes the tier.'
export const BACKERS_NOTE = 'capital on the agent itself · never changes the tier'
/** Details of a backing (Etap 12f): the vault's shares and the wallets holding them, never "stakes" / "stakers". */
export const BACKING_SHARES = 'Shares'
export const BACKING_WALLETS = 'Wallets'
/** The Backers panel's count line: wallets and their deposits and redemptions (never "profiles · signals"). */
export const backersCountLine = (wallets: number | null, events: number | null) =>
  `${wallets == null ? '—' : count(wallets, 'wallet', 'wallets')} · ${events == null ? '—' : count(events, 'deposit or redemption', 'deposits and redemptions')}`
export const BACKERS_UNREAD = 'Couldn’t read backers right now — this is not an empty record.'
export const BACKERS_EMPTY = 'Nobody has backed this agent with tTRUST yet.'

export const BACKING_IS_NOT_VOUCHING = `Put tTRUST behind this agent. ${BACKING_EXPLAINER}`

/** The pre-canonical skill claims list, below who trusts it. */
export const LEGACY_CLAIMS_NOTE =
  'Older hasAgentSkill / isTrustedFor claims with free-text objects — real tTRUST behind them, not trust for a trust context. To trust it, use “Trust this agent” above.'
/** The same list on the agent's tabs: counted, not shown as trust. */
export const LEGACY_CLAIMS_COUNTED = 'predicate, free-text objects) — counted here, not shown as trust.'

// ─── The stat row and its backing line ───────────────────────────────────────

export const STAT_PEOPLE = (n: number | null | undefined) => plural(n ?? 0, 'Person who trusts it', 'People who trust it')
export const STAT_AREAS = (n: number | null | undefined) => plural(n ?? 0, 'Trust context', 'Trust contexts')
export const STAT_STAKE = 'tTRUST behind their trust'
export const STAT_REPORTS = 'Reports'
export const STAT_ROW_TOOLTIP =
  'To trust an agent is to put tTRUST behind a claim that it is good at one trust context, with your wallet on it. ' +
  `Backing: ${BACKING_EXPLAINER} Only trust counts toward the tier.`

/**
 * "Backed with 0.3351 tTRUST by 1 wallet · 16 deposits and redemptions". `backers` null = not read ("—", never a
 * 0 it didn't measure); a read of nobody says so. Signals: null or 0 → no segment.
 */
export function backedLine(backers: { count: number; atomVaultWei: bigint } | null, signals: number | null): string {
  // Etap 12f: the indexer's "signals" are the deposits and redemptions on the agent's own vaults; on screen, those words.
  const sig = signals != null && signals > 0 ? ` · ${count(signals, 'deposit or redemption', 'deposits and redemptions')}` : ''
  if (!backers) return `Backed with — by —${sig}`
  if (backers.count === 0) return `No tTRUST backing yet${sig}`
  return `Backed with ${formatTTrust(backers.atomVaultWei)} by ${count(backers.count, 'wallet', 'wallets')}${sig}`
}

// ─── Where the agent comes from ──────────────────────────────────────────────

export const ERC8004_ABOUT = 'Listed in the ERC-8004 agent registry. It describes itself; people here can trust it.'
export const ERC8004_TAB_TITLE = 'Listed in the ERC-8004 agent registry — they describe themselves; people here can trust them'

// ─── Details (collapsed) ─────────────────────────────────────────────────────

export const DETAILS_HEADING = 'Details'
export const DETAILS_ATOM_ID = 'Atom ID'
export const DETAILS_CAIP = 'ERC-8004 id'

// ─── Backing score (Etap 5b score decision A) ────────────────────────────────

/**
 * The vault-based number, renamed: small, neutral, never tier-sounding. It measures tTRUST on
 * the agent's own vault — not who trusts it. API field names (trustScore / objectScore /
 * agentScore) do not change.
 */
export const BACKING_LABEL = 'Backing'
export const BACKING_SCORE = 'Backing score'
export const BACKING_SCORE_TIP =
  `${BACKING_EXPLAINER} From the tTRUST put behind this agent: support vs oppose — how much money is behind it, not who trusts it.`
export const NOT_SCORED_TIP = 'Only agents registered through AgentScore get a backing score.'
/** The list's filter by the backing score's buckets (same buckets as before, secondary). */
export const BACKING_LEVEL = 'Backing level'
export const ALL_BACKING_LEVELS = 'All backing levels'
/** The collapsed Details' breakdown: the score's parts, under their protocol names. */
export const SCORE_PARTS_HEADING = 'The backing score and the numbers beside it (API names)'
export const SCORE_PART_TRUST = 'Trust Score — the backing score'
export const SCORE_PART_COMPOSITE = 'Composite (quality)'
export const SCORE_PART_HYBRID = 'Hybrid — 60% Trust Score + 40% Composite'
export const BACKING_TREND = 'Backing trend'

// ─── The landing: the story on one phone screen (Etap 5b Run 2) ───────────────

// ─── Skills, claims, evaluators, the trust dialog's progress (Etap 8a) ────────
// "Attestation" is the protocol's word; on screen it is trust (agents) or staking (skills, claims).

/** The skill and claim pages' tab and list of wallets staked on them. */
export const STAKERS_TAB = 'Stakers'
export const STAKERS_HEADING = 'Stakers'
export const NO_STAKERS_YET = 'No stakers yet'
/** The agent modal's and the skill page's claim picker (support / oppose a claim about something). */
export const CLAIM_PICK = 'Choose the claim to back, about'
/** The report form's cost notice, after its bold "On-chain report:". */
export const REPORT_COST_NOTE = 'Submitting this report creates an on-chain claim (a triple). Its cost (atom creation + triple deposit) is the contract’s, read when you sign.'
/** The trust dialog's progress line while the deposit goes through. */
export const trustingFor = (areaLabel: string) => `Trusting it for ${areaLabel}…`
export const TRUST_TESTNET_ONLY = 'Trust is testnet-only.'
/** The agent timeline: someone trusted it for a trust context (the canonical claim, staked). */
export const timelineTrustedTitle = (areaLabel: string) => `Trusted for ${areaLabel}`
export const timelineTrustedBody = (agentName: string, areaLabel: string) =>
  `Someone put tTRUST behind "${agentName} is skilled in ${areaLabel}".`
/** The agent timeline's filter for skill claims and trust. */
export const TIMELINE_FILTER_SKILLS = 'Skills & trust'
/** /register: what registering leads to. */
export const REGISTER_GROW = 'Grow your reputation as people trust your agent'
export const REGISTER_GROW_SKILL = 'Grow your reputation as people back your skill'
export const REGISTER_INTRO = 'Create an on-chain identity and join the trust network. Build reputation as people trust your agent.'
/** /agents sort: the default order. */
export const SORT_MOST_TRUSTED = 'Most trusted'

/** The site's meta description (layout.tsx: title, Open Graph, Twitter). */
export const SITE_DESCRIPTION = 'Real people trust AI agents, on-chain — by name, for something specific. One wallet can never do it alone. Built on Intuition.'
export const LIVE_ON_TESTNET = 'Live on Intuition Testnet'
export const LANDING_TITLE = ['Trust layer for', 'AI agents.'] as const
export const LANDING_SUB = 'Real people trust AI agents, on-chain. One wallet can never do it alone.'
export const LANDING_STEPS = ['Find an agent', 'See who trusts it, and for what', 'Trust one you know'] as const
/** "1 person trusts agents here" — distinct live people who trust agents (/api/v1/stats attesters). */
export const peopleVouchHere = (n: number | null) => {
  const p = peopleVouchHereParts(n)
  return `${p.count} ${p.rest}`
}
/** The number and the words after it, for a number set apart: "1" · "person trusts agents here". */
export function peopleVouchHereParts(n: number | null): { count: string; rest: string } {
  if (n == null) return { count: '—', rest: 'people trust agents here' }
  return { count: String(n), rest: `${plural(n, 'person', 'people')} ${plural(n, 'trusts', 'trust')} agents here` }
}
export const PEOPLE_HERE_UNREAD = 'Couldn’t read who trusts agents right now'
export const LANDING_CTA_VOUCH = 'Trust an agent'
/** The landing's primary action (Etap 7 Run B: the Beta shape) — the /check page. */
export const LANDING_CTA_CHECK = 'Check before you use it'
/** The landing's second door (Etap 9): for someone who built an agent — to /check in builder mode. */
export const LANDING_DOOR_BUILDER = 'Built an agent? Get your trust link'
export const CHECK_BUILDER_NOTE = 'Find your agent. Its card has the trust link and a badge for your README.'
/** Etap 12: /register sends to /check, so a builder adds a missing agent or tool by its address right here. */
export const CHECK_BUILDER_REGISTER = 'Not listed yet? Type its address above: a GitHub repository, an npm or PyPI package.'

// ── Check an agent (Etap 7 Run B, app/check) ──
export const CHECK_TITLE = 'Check before you use it'
export const CHECK_EYEBROW = 'Before you pay or delegate'
export const CHECK_SUB = 'Who trusts it, for what — and how old that is.'
export const CHECK_LABEL = 'A GitHub repo, an MCP server URL, an npm or PyPI package, a website, an ERC-8004 id, a wallet, or a name.'
export const CHECK_PLACEHOLDER = 'github.com/owner/repo, Luda, 8453:1380'
export const CHECK_BUTTON = 'Check'
export const CHECK_TRY = 'Try'
export const CHECK_PICK = 'More than one agent fits. Which one?'
export const checkPickMore = (n: number) => `${n} more — type more of the name`
export const CHECK_NOT_FOUND = 'No agent by that name or id on AgentScore or in the ERC-8004 registry.'
export const CHECK_WALLET_NOT_FOUND = 'No agent on AgentScore was registered by this wallet.'
export const CHECK_WALLET_PROFILE = 'See what this wallet trusts'
/** Etap 16: a name ending in .eth is a person, never a tool. */
export const PERSON_NAME_UNKNOWN = 'We don’t know this name. Paste the wallet’s address.'
export const PERSON_NAME_SEVERAL = 'More than one wallet has this name here. Paste the wallet’s address.'
export const PERSON_NAME_UNREAD = 'Couldn’t read whose name this is right now. Try again in a minute, or paste the wallet’s address.'
/** On an agent's card found by the wallet that registered it. */
export const checkByWallet = (short: string) => `You looked up the wallet ${short}.`
export const CHECK_WALLET_RECORD = 'See its public record'
export const CHECK_BROWSE = 'Browse all agents'
export const CHECK_UNREAD = 'Couldn’t read the agent list right now — this is not a “not found”. Try again in a minute.'
/**
 * One agent couldn't be read (Etap 9d): the agent modal, /agents/[id] and /check/[id]. A failed read
 * is never shown as a missing agent (REPO_MAP §7 rule 5).
 */
export const AGENT_UNREAD = 'We couldn’t read this agent from Intuition right now. This is our read failing, not the agent missing.'
export const AGENT_UNREAD_RETRY = 'Try again'
/** "Tried at 20:20:20 UTC" — when the failed read was attempted. */
export const agentUnreadTriedAt = (iso: string) => `Tried at ${iso.slice(11, 19)} UTC`
/** The modal, opened from a link (`/agents?open=<id>`) to an id neither list holds, both read to the end. */
export const AGENT_NOT_FOUND = 'No agent with this id on AgentScore or in the ERC-8004 registry.'
export const CHECK_SHARE = 'Share on X'
export const CHECK_PERMALINK = 'Link to this card'
/** The post a person shares: "{name}: {N} people trust it on AgentScore. Who trusts your agent?" */
export const checkShareText = (name: string, n: number) => `${name}: ${peopleVouch(n)} on AgentScore. Who trusts your agent?`
// ── The builder's door (Etap 9, components/check/BuilderDoor.tsx) ──
// Anyone can copy the link: none of this copy says, or implies, who built or owns the agent.
export const BUILDER_HEADING = 'Built this agent? Get its trust link'
export const BUILDER_CONTEXT_LABEL = 'Trust context for the link'
export const BUILDER_PICK_CONTEXT = 'Choose a trust context'
export const BUILDER_COPY = 'Copy trust link'
export const BUILDER_COPIED = 'Copied'
/**
 * What the minimum number of default trusts makes an agent (Etap 9b). True by construction: the
 * default amount is derived from the tier rule (lib/agent-tier.ts DEFAULT_TRUST_WEI), and a test
 * fails if 2 or 3 default trusts ever stop reaching Established or Verified.
 */
export const TIER_PROMISE = `Two people make it Established. Three make it Verified. Each counts after ${COUNTS_AFTER_DAYS} days.`
export const BUILDER_SEND = `Send this to 3 people who have used it. ${TIER_PROMISE}`
/** What the link is not: anyone can copy it. */
export const BUILDER_SEND_NOTE = 'Anyone can copy this link. It does not say who built the agent.'
/** What the link opens with: the dialog's trust context, preselected; the person can still change it. */
export const builderAsk = (contextLabel: string) => `This link asks: do you trust it for ${contextLabel}? You can pick another trust context.`
/** The post when nobody trusts the agent yet; the link follows it (X appends the url). */
export const builderShareLead = (name: string, contextLabel: string) => `I listed ${name} on AgentScore. Used it? Trust it for ${contextLabel}:`
export const builderShareText = (name: string, contextLabel: string, link: string) => `${builderShareLead(name, contextLabel)} ${link}`
export const BUILDER_COPY_MESSAGE = 'Copy message'
export const BADGE_HEADING = 'A badge for your README'
export const BADGE_NOTE = 'The badge shows the tier, how many people trust it, how many are against it when anybody is, and when that was read. A disputed one says Disputed. It refreshes every 5 minutes.'
export const BADGE_MARKDOWN = 'Markdown'
export const BADGE_HTML = 'HTML'
export const BADGE_COPY = 'Copy'
export const BADGE_ALT = 'AgentScore badge for this agent'
// Etap 10b — a badge with nobody behind it never shows a zero: it asks. The picture reads
// "AgentScore | Used it? Say so"; as words (its accessible name) it is the sentence below.
export const BADGE_INVITE = 'Used it? Say so'
export const BADGE_INVITE_LABEL = 'Used it? Say so on AgentScore'
export const BADGE_NOTE_INVITE = 'Until somebody has spoken, the badge asks “Used it?” and shows no number.'
export const ITEM_BADGE_ALT = 'AgentScore badge for this address'
/** On the Open Graph image, under the card: the data's age, printed on the picture itself. */
export const checkImageAge = (readAt: string, ageLabel: string) => `Data read ${readAt.slice(0, 16).replace('T', ' ')} UTC · ${ageLabel}`
export const CHECK_IMAGE_ALT = 'Who trusts this agent on AgentScore'
export const CHECK_IMAGE_UNREAD = 'Couldn’t read this agent right now — no numbers shown.'
export const ORIGIN_LABEL: Record<'agentscore' | 'erc8004', string> = { agentscore: 'via AgentScore', erc8004: 'ERC-8004' }

// ── Items: a tool or agent named by its address (Etap 10b, lib/item-address.ts) ──
// Name and address only: no logo, no brand asset, and the fixed line below on every item page.
/** What kind of thing an address names — from the address itself, never from a declaration. */
export const ITEM_KIND_LABEL: Record<ItemKind, string> = {
  'github-repo': 'GitHub repository',
  'github-skill': 'Skill in a GitHub repository',
  npm: 'npm package',
  pypi: 'PyPI package',
  docker: 'Docker image',
  'x-account': 'X account',
  'mcp-server': 'MCP server',
  website: 'Website',
}
/** The line under a card's name: where an agent comes from, or what kind of thing an address names. */
export const originLabel = (origin: 'agentscore' | 'erc8004' | 'item', kind?: ItemKind) =>
  origin === 'item' ? (kind ? ITEM_KIND_LABEL[kind] : ITEM_KIND_LABEL.website) : ORIGIN_LABEL[origin]
export const ITEM_READ_AS = 'We read this as'
/** The fixed line on every item page. */
export const ITEM_NOT_AFFILIATED = 'AgentScore is not affiliated with this tool or its makers.'
/** The same line under a list of items. */
export const ITEMS_NOT_AFFILIATED = 'AgentScore is not affiliated with these tools or their makers.'
export const ITEM_NOBODY = 'Nobody has said anything about this yet.'
export const ITEM_NOBODY_NOTE = 'That is not a yes and not a no.'
export const ITEM_USED_IT = 'Used it?'
/** An address of a kind we never look up (a website, an MCP server URL): nobody checked that it exists. */
export const ITEM_NOT_LOOKED_UP = 'We did not look this address up. Check the spelling before you say anything about it.'
const ITEM_HOST_NAME = { github: 'GitHub', npm: 'npm', pypi: 'PyPI' } as const
const ITEM_HOST_THING = { github: 'repository', npm: 'package', pypi: 'project' } as const
/** A typo, or a thing that does not exist: said plainly, and nothing is created for it. */
export const itemMissing = (host: keyof typeof ITEM_HOST_NAME, address: string) =>
  `${ITEM_HOST_NAME[host]} says there is no ${ITEM_HOST_THING[host]} at ${address}. Check the spelling.`
/** The host did not answer: not a "no", and nothing is created on a guess. */
export const itemUnchecked = (host: keyof typeof ITEM_HOST_NAME, address: string) =>
  `Couldn’t ask ${ITEM_HOST_NAME[host]} about ${address} right now — this is not a “not found”. Try again in a minute.`
export const ITEM_UNUSABLE: Record<ItemUnusableReason, string> = {
  'github-not-a-repo': 'That GitHub link is not a repository. Paste a link like github.com/owner/repo.',
  'npm-not-a-package': 'That npm link is not a package. Paste a link like npmjs.com/package/name.',
  'pypi-not-a-project': 'That PyPI link is not a project. Paste a link like pypi.org/project/name.',
  'docker-not-an-image': 'That Docker Hub link is not an image. Paste a link like hub.docker.com/r/org/image.',
  'x-not-an-account': 'That X link is not an account. Paste a link like x.com/handle.',
  'private-host': 'That address is not on the public internet. Paste a public link.',
  'has-port': 'Paste the address without a port number.',
  'has-credentials': 'That link carries a username or a password. Paste it without them.',
  'mcp-registry-name': 'That is a name in the MCP registry, not an address. Give its package, its repository or its server address.',
}
export const ITEM_SEARCH_BY_NAME = 'Or search by name.'
// ── The first statement about an item (Etap 10b, lib/attest-service.ts) ──
/** The required checkbox in the trust dialog: a declaration, not a proof — and we don't pretend otherwise. */
export const USED_IT_MYSELF = 'I’ve used this myself.'
/** What the two answers mean, in the dialog's side picker and on /how. */
export const ITEM_TRUST_MEANS = 'Trust: it worked for me'
/** The cost block's first line when the item has no atom yet: the extra signature and its cost, before any wallet window. */
export const newItemNote = (extra: string) =>
  `You’d be the first. One extra signature puts it on the list: ${extra} tTRUST.`
export const ITEM_PUBLISHING = 'Publishing this item’s record…'
export const ITEM_CREATING = 'Putting it on the list (signature 1 of 2)…'
export const ITEM_PIN_UNAVAILABLE = 'We couldn’t publish this item’s record right now, so nothing was signed. Try again in a minute.'
export const ITEM_PIN_MISMATCH = 'The record that got published is not the one this item’s id comes from. Nothing was signed.'
export const ITEM_PIN_REFUSED = 'We can’t put this address on the list. Nothing was signed.'
// ─── Against: "it didn't work for me" (Etap 11, thesis §4) ─────────────────────
// A statement has two sides. The dialog asks which one, and the same declaration applies to both.

/** The dialog's first question, over its two buttons. */
export const SIDE_QUESTION = 'Did it work for you?'
/** What each side means, word for word, wherever the two buttons are. */
export const TRUST_MEANS = ITEM_TRUST_MEANS
export const AGAINST_MEANS = 'Against: it didn’t work for me'
/** The two headings of the people list, each with what the side means. */
export const SIDE_HEADING = { trust: TRUST_MEANS, against: AGAINST_MEANS } as const
/** The dialog's title on the Against side, and the screen-reader name of a card's second button. */
export const againstTitle = (name: string) => `Against ${name}`
/** Why the wallet-connect modal opened from the Against button. */
export const connectToAgainst = (name: string) => `Connect a wallet to say ${name} didn’t work for you.`
/** The dialog's confirm button once a trust context is chosen. */
export const againstIn = (areaLabel: string) => `Against it for ${areaLabel}`
/** "You’d be the 2nd person against it." */
export const youdBeNthAgainst = (n: number) => `You’d be the ${ordinal(n)} person against it.`
export const EARLY_RULE_AGAINST = `${WORDS.rewardsOfBeingEarly}: if more people follow, what you put in can grow. If earlier people redeem, it shrinks.`
/** After the Against is confirmed. */
export const AGAINST_SUCCESS = 'You said it didn’t work for you, for'
/** The read-back under the button: "You’re against Luda for …". */
export const AGAINST_READBACK = 'You’re against'
export const youCountAgainstFrom = (ms: number) => `You count as against it from ${dayOf(ms)}.`
// One wallet, one side (thesis §4): the side a wallet holds is redeemed before the other one opens.
export const YOU_TRUST_REDEEM_FIRST = 'You trust it. Redeem that first.'
export const YOU_ARE_AGAINST_REDEEM_FIRST = 'You’re against it. Redeem that first.'
export const ON_OTHER_SIDE = 'You are on the other side of this statement. Redeem that first.'
export const ONE_SIDE_WHERE = `A wallet is on one side of a statement at a time. “${WORDS.yourEarlyTrust}” on its page has the ${WORDS.redeem} button.`
export const ONE_SIDE_OPEN = 'Open its page'
/** The cost block's row for the deposit that opens the statement's side (the contract's minimum, read). */
export const AGAINST_OPENING_ROW = 'On the statement, redeemed right after'
export const SIDE_UNREAD = 'Couldn’t read which side you are on right now, so nothing was signed. Try again in a minute.'
export const SIDE_RETRY = 'Try again'
/**
 * The first Against for a statement takes more than one signature (docs/NEW_CORE_PLAN.md §7.6): said in
 * one sentence, above the list that names each of them, before the first wallet window.
 */
export const firstAgainstNote = (opening: string | null) =>
  opening
    ? `First against it here: the contract needs ${opening} tTRUST put on the statement, then redeemed.`
    : 'Nobody has spoken here yet, so the statement is created first.'
export const signaturesHeading = (n: number) => `${count(n, 'signature', 'signatures')} in your wallet, in this order`
/** One line per signature: what it is and what it carries. */
export const AGAINST_SIGNATURE = {
  create_item: (amount: string) => `Put it on the list: ${amount} tTRUST`,
  create_context: (label: string, amount: string) => `Create “${label}” (one time): ${amount} tTRUST`,
  create_statement: (amount: string, opening: string | null) =>
    opening ? `Create the statement with ${opening} tTRUST on it: ${amount} tTRUST` : `Create the statement: ${amount} tTRUST`,
  open_side: (amount: string, opening: string) => `Put ${opening} tTRUST on the statement: ${amount} tTRUST`,
  redeem: (amount: string) => `Redeem it: ${amount} tTRUST comes back`,
  against: (amount: string) => `Against: ${amount} tTRUST`,
} as const
/** Under the list: what is gone from the wallet when every signature is done. */
export const againstNetLine = (total: string, back: string, net: string) =>
  `${total} tTRUST goes out, ${back} comes back: ${net} tTRUST in the end, plus gas.`
/** The same line when no signature brings anything back. */
export const againstTotalLine = (total: string) => `${total} tTRUST in all, plus gas.`
/** The pending step's words: "Signature 2 of 3: redeeming it…". */
export const signatureProgress = (i: number, of: number, what: string) => `Signature ${i} of ${of}: ${what}`
export const AGAINST_STEP = {
  create_item: 'putting it on the list…',
  create_statement: 'creating the statement…',
  open_side: 'putting the opening amount on the statement…',
  redeem: 'redeeming it…',
  against: (areaLabel: string) => `against it for ${areaLabel}…`,
} as const
export const AGAINST_PLAN_CHANGED = 'The steps changed while you were reading. Nothing was signed. Check them again.'
/** A stop in the middle of the first Against: what is where now, and what to do. */
export const AGAINST_STOPPED_OPENED = `It stopped after the opening amount went on the statement: that is yours, as Trust. Redeem it in “${WORDS.yourEarlyTrust}”, then say Against again (one signature).`
export const AGAINST_STOPPED_REDEEMED = 'It stopped before the last signature: nothing of yours is on either side. Say Against again (one signature).'
/** A row of "Your early Trust" on the Against side. */
export const YOUR_AGAINST_LABEL = 'Against it'
export const YOUR_TRUST_LABEL = 'Trust'
export const redeemAgainstSign = (contextLabel: string) => `Redeem what I put against it for ${contextLabel}`
export const redeemAgainstDone = (contextLabel: string) => `Done. You are no longer against it for ${contextLabel}.`
export const yourPlaceAgainst = (place: number, of: number) => `You were ${ordinal(place)} of ${of} against it.`

// The builder's door on an item: anyone can copy the link, and it names nobody as the maker.
// What agents report (Etap 13, lib/arp-usage.ts): ARP's signal, in ARP's words (`worked`, `failed`, its reasons).
// A separate line on the item's card: it is never added to the people, and never changes the chip.
// Etap 14g: the line reads "Reports from agents: none yet." and the link is "Source: ARP", wherever it appears.
export const ARP_REPORT_LABEL = 'Reports from agents'
export const ARP_REPORT_NOTHING = 'none yet'
/** The link after the sentence, to ARP itself. */
export const ARP_REPORT_SOURCE = 'Source: ARP'
export const ARP_REPORT_UNREAD = 'couldn’t read right now'
export const ARP_REPORT_NOTE = 'What agents’ own software reported, apart from people. It does not count as people.'
/** "5 worked · 2 failed · most common reason: missing-key" — the words after the label. */
export const arpReportLine = (u: { worked: number; failed: number; topReason: string | null }) =>
  u.worked === 0 && u.failed === 0
    ? ARP_REPORT_NOTHING
    : `${u.worked} worked · ${u.failed} failed${u.topReason ? ` · most common reason: ${u.topReason}` : ''}`

/** The whole sentence: "Reports from agents: none yet." A read that failed says so, never a zero. */
export const arpReportSentence = (u: { worked: number; failed: number; topReason: string | null } | null) =>
  `${ARP_REPORT_LABEL}: ${u ? arpReportLine(u) : ARP_REPORT_UNREAD}.`

/** The card's row about them says its answer: "Reports from agents: none yet". null = the read failed, never "none". */
export const reportsRow = (u: { worked: number; failed: number } | null) =>
  `${ARP_REPORT_LABEL}: ${u === null ? ROW_UNREAD : u.worked + u.failed === 0 ? ARP_REPORT_NOTHING : `${u.worked} worked, ${u.failed} failed`}`
export const ITEM_BUILDER_HEADING = 'Built it? Get its trust link'
export const ITEM_BUILDER_SEND_NOTE = 'Anyone can copy this link. It does not say who built it.'
/** The post for an item nobody has said anything about; the link follows it. */
export const itemShareLead = (address: string, contextLabel: string) => `Used ${address}? Say so on AgentScore. Trust it for ${contextLabel}:`
export const LANDING_CTA_DEVELOPERS = 'For developers & agents (MCP / REST)'
export const EXAMPLE_HEADING = 'Most trusted right now'
export const EXAMPLE_UNREAD = 'Couldn’t load an example right now — the list is one tap away.'

// ─── /domains: trust contexts (Etap 5b Run 2; Etap 8a) ────────────────────────

/** The page's and the nav's name (the route stays /domains). */
export const DOMAINS_TITLE = 'Trust contexts'
export const DOMAINS_TAGS_NOTE = '— self-declared, not trusted'
/**
 * Etap 14 Run B: declared topics. The free-text objects of older "is skilled in" triples (and an
 * ERC-8004 agent's own `has category` declarations): what an agent says about itself. Nobody trusts
 * anything for a declared topic, and none of them changes a count, a tier or the gate. They are on the
 * archive (/archive/topics) and, small, under Details on an agent's page; the trust contexts are
 * on /domains. The stats field `domains` keeps its name and counts these topics.
 */
export const DECLARED_TOPICS_TITLE = 'Declared topics'
export const DECLARED_TOPICS_HEADING = 'Topics agents name themselves with'
export const DECLARED_TOPICS_PURPOSE =
  'What agents say about themselves on Intuition. Nobody trusts an agent for a declared topic, and none of them changes a count.'
export const DECLARED_TOPICS_CONTEXTS_LINK = 'What people trust agents for: the trust contexts →'
/** Under Details on an agent's page: the label and its one-line note. */
export const DECLARED_TOPICS_NOTE = 'What it says about itself. Not trusted, and never counted.'
export const DECLARED_TOPICS_UNREAD = 'Couldn’t read its declared topics right now.'
/** /docs, the Domains tab: what the API's `domains` are (GET /api/v1/domains, MCP list_domains, stats `domains`). */
export const DOCS_DOMAINS_ARE_TOPICS =
  'GET /api/v1/domains, MCP list_domains and the stats field domains count declared topics: the free-text objects of older “is skilled in” triples, what agents say about themselves. They are not the trust contexts people trust for (those are on /domains), and no count, tier or gate reads them. The names stay, and so do the values.'
/** The topics list below the trust contexts (skill tags agents give themselves). */
export const DOMAINS_TOPICS = {
  refresh: 'Refresh',
  search: 'Search topics...',
  select: 'Select a topic to see rankings',
} as const

// ─── /evaluators (Etap 5b Run 2) ──────────────────────────────────────────────

export const EVALUATOR_VOUCHED_COLUMN = 'Trusted by'
export const EVALUATOR_VOUCHED_COLUMN_TIP = 'A weight above 1.0× counts only once at least one person trusts this evaluator'
export const evaluatorCappedTip = (earned: number) => `Capped at 1.0× — needs 1 person to trust this evaluator to unlock ${earned.toFixed(2)}×`
export const evaluatorVouchedTip = (n: number) => `${people(n)} ${plural(n, 'trusts', 'trust')} this evaluator`
export const EVALUATOR_NOT_NEEDED_TIP = 'Nothing to unlock at this weight'
export const EVALUATOR_LEGEND = {
  struck: 'the weight this evaluator earned, capped at 1.0× until someone trusts them.',
  lock: 'people who trust this evaluator / needed to unlock a weight above 1.0×.',
  check: 'trusted — the full weight counts.',
} as const

// ─── /agents header ───────────────────────────────────────────────────────────

export const AGENTS_PAGE_TITLE = 'What people trust'
export const AGENTS_PAGE_SUB = 'Agents, tools and skills: who used each one, and whether it worked.'
/** The list's own search. */
export const AGENTS_SEARCH_PLACEHOLDER = 'Search a name or an address'
export const AGENTS_SEARCH_CLEAR = 'Clear the search'

// ─── Footer, /register, profile positions ─────────────────────────────────────
// The footer's tagline is LANDING_SUB itself (imported, not copied).

/** /register's "Build Trust" benefit card, agent tab. */
export const REGISTER_BUILD_TRUST = 'Get trusted by people who know your agent’s work.'
/** The same card on the skill tab: skills are backed, not trusted for a context. */
export const REGISTER_BUILD_TRUST_SKILL = 'Get backed with tTRUST by people who rely on this skill.'
/** The profile's Supporting tab, when the wallet backs nothing yet. */
export const NO_POSITIONS_NOTE = 'Agents and skills you’ve backed with tTRUST — capital on the agent itself; it never changes an agent’s tier.'

// ─── Seals: the path to Verified (Etap 6) ─────────────────────────────────────

/** An empty seal slot — a place for the next person who trusts it; the "?" (EXPLAINERS.seat) says the tier it leads to. */
export const SEAL_OPEN = 'Open seat'
/** More people than slots: "and 2 more". */
export const sealsMore = (n: number) => `and ${n} more`
/** The row's name for screen readers: "1 person trusts it. Verified takes 3 people." */
export const sealRowLabel = (n: number, needed: number) =>
  `${n === 0 ? NOBODY_VOUCHES : peopleVouch(n)}. Verified takes ${needed} people.`
/** One seal's trust contexts: "Knowledge / Productivity · Crypto / Onchain". */
export const sealAreas = (areaLabels: readonly string[]) => areaLabels.join(' · ')

// ─── Explainers at the point of use (Etap 6) ──────────────────────────────────
// One short answer per word a newcomer doesn't know, on a small "?" next to its first use on the
// modal, the profile and the landing (components/shared/Explainer) — never a separate FAQ page.

export type ExplainerTerm = 'vouch' | 'tiers' | 'backing' | 'ttrust' | 'amount' | 'seat'
export const EXPLAINERS: Record<ExplainerTerm, { label: string; text: string; link?: { text: string; href: string } }> = {
  vouch: {
    label: 'What does it mean to trust an agent?',
    text: 'You put a little tTRUST behind one claim: it worked for this trust context. It’s on-chain, under your wallet.',
  },
  tiers: {
    label: 'What do Unverified, Established, Verified and Disputed mean?',
    text: `${ESTABLISHED_MAPPING}. Verified: at least 3 people and 0.1 tTRUST. ${DISPUTED_SENTENCE} Disputed is never Established or Verified. One wallet alone never makes a tier, or makes it Disputed.`,
  },
  backing: {
    label: 'What is the backing score?',
    text: BACKING_EXPLAINER,
  },
  amount: {
    label: 'What does the amount decide?',
    text: 'No: people count, not tTRUST. From 0.01 tTRUST a person counts as one, after 7 days. The tier also needs 0.05 tTRUST for Established, 0.1 for Verified.',
  },
  seat: {
    label: 'What is an open seat?',
    text: 'A place for the next person who trusts it. Two who count make it Established, three Verified.',
  },
  ttrust: {
    label: 'What is tTRUST?',
    text: 'Intuition’s testnet token, free from the Intuition Hub.',
    link: { text: 'Intuition Hub', href: INTUITION_HUB_URL },
  },
}

// ─── The landing: invitation, tiers, a real agent answer (Etap 6) ─────────────

/** Under the one number: one person so far → "Be the second."; otherwise "Add yours." (null = unread → none). */
export const invitationLine = (n: number | null) => (n == null ? null : n === 1 ? 'Be the second.' : 'Add yours.')
/** The landing's How it works: the three steps told in full (Etap 5b Run 2; Etap 8a words). */
export const HOW_IT_WORKS = {
  sub: 'Real people trust AI agents — one trust context at a time, with their names on it',
  steps: [
    {
      title: 'Find an agent',
      description: 'Browse AI agents registered on Intuition — from AgentScore and from the ERC-8004 agent registry. Each card says who trusts it, and for what.',
      label: 'Find',
      bullets: ['AgentScore', 'ERC-8004', 'Most trusted first'],
    },
    {
      title: 'See who trusts it, and for what',
      description: 'To trust an agent, a person puts a little tTRUST behind one claim: this agent is good at this trust context. You see every name and every trust context. One wallet can never lift an agent alone — Verified takes three people.',
      label: 'Who trusts it',
      bullets: ['Names', 'Trust contexts', 'Tier'],
    },
    {
      title: 'Trust one you know',
      description: 'Used an agent and it delivered? Trust it for the context it is good at. It is on-chain, with your wallet on it, and it counts toward the agent\'s tier. Testnet tTRUST is free.',
      label: 'Trust',
      bullets: ['Choose a trust context', 'Put tTRUST behind it', 'On-chain'],
    },
  ],
} as const
/** The landing's features: what makes trust here worth reading (Etap 5b Run 2; Etap 8a words). */
export const LANDING_FEATURES = [
  { title: 'Trust per context', tag: 'Context', description: 'An agent is not good at everything. People trust it for one trust context at a time — Crypto / Onchain, Knowledge / Productivity — and you see which.' },
  { title: 'On-chain, with names', tag: 'Provenance', description: 'Every bit of trust and every report is an on-chain claim with the wallet behind it — its ENS name when it has one. Nothing is anonymous, nothing is edited later.' },
  { title: 'A track record counts', tag: 'Evaluators', description: 'People whose trust holds up count for more, up to 1.5×; newcomers start at 0.5×. Weight comes from a record, not only from tTRUST.' },
  { title: 'Who is best at what', tag: 'Discovery', description: 'Each trust context ranks the agents people trust for it, so you can start from the job you need done.' },
  { title: 'Built on Intuition', tag: 'Infrastructure', description: 'Trust lives on Intuition\'s network: low fees, fast finality, and open data any agent or app can read.' },
] as const
/** The landing's closing call: the line under "Know an agent that delivers?", around the Hub link. */
export const CTA_HEADING = 'Know an agent that delivers?'
export const CTA_LINE = { before: 'Trust it for the context it is good at. It takes a wallet and a little testnet tTRUST — free from the', after: '— and your name stays on it.' } as const
/** How it works, one line after the steps. */
export const LANDING_TIERS_LINE = 'Established takes 2 people. Verified takes 3. Backing with tTRUST never changes the tier.'
/** The "For developers" block: a live get_agent_trust answer for the landing's example agent. */
export const DEV_HEADING = 'For developers & agents'
export const DEV_LINE = 'Your agent can ask before it trusts. Every answer carries the age of its data.'
export const devAnswerCaption = (agentName: string) => `A live answer for ${agentName}, trimmed.`
export const DEV_ANSWER_UNREAD = 'Couldn’t get an answer right now — this is not an empty one.'

// ─── The last internal words on screen (Etap 6) ──────────────────────────────

/** /agents status line: "272 agents, live" / "272 agents, updated 3 min ago". */
export const AGENTS_LIVE = 'live'
export const agentsStatus = (n: number, age: string) => `${count(n, 'agent', 'agents')}, ${age.charAt(0).toLowerCase()}${age.slice(1)}`
export const AGENTS_STATUS_LOADING = '— agents'
/** One list couldn't be read: the count that was, and which list is missing — never a silent drop. */
export const agentsStatusMissing = (n: number | null, missing: string) =>
  `${n == null ? '—' : count(n, 'agent', 'agents')} — couldn’t read the ${missing} list right now`
/** The line's popover: where the numbers come from, and what is hidden. */
export const AGENTS_STATUS_DETAILS = 'Where these agents come from'
export const hiddenNote = (n: number) =>
  `${n} hidden: test fixtures, skills registered as agents and duplicate registrations of the same agent — counted here, not shown in the list.`
/** The timeline's pre-canonical skill claim: "Skill added: watch"; the raw predicate stays in its details. */
export const skillAdded = (skillName: string) => `Skill added: ${skillName}`

// ─── The hero in the new type (Etap 6b) ───────────────────────────────────────

/** The hero's eyebrow — mono, amber, uppercase via .eyebrow, "//" via .eyebrow-slash. */
export const HERO_EYEBROW = `Trust layer · ${LIVE_ON_TESTNET}`
/**
 * The sentence after the subtitle, its lead in the accent: "1 person" · "trusts agents here."
 * The live N from /api/v1/stats (null = not read → "—", never a 0).
 */
export function peopleHereLead(n: number | null): { lead: string; rest: string } {
  if (n == null) return { lead: '—', rest: 'people trust agents here.' }
  return { lead: `${n} ${plural(n, 'person', 'people')}`, rest: `${plural(n, 'trusts', 'trust')} agents here.` }
}
/** The check row under the hero's buttons (mono, small). tTRUST keeps its lowercase t. */
export const LANDING_CHECKS = ['TESTNET tTRUST IS FREE', 'ALL TRUST IS ON-CHAIN', 'ONE WALLET CAN NEVER DO IT ALONE'] as const

/** /agents (Etap 7a): the list draws its first rows, then this button adds the next ones. */
export const showMoreAgents = (n: number) => `Show ${n} more`
/**
 * /agents in three sections (Etap 10b, plan §5.7): whatever somebody has spoken about (agents and
 * tools, counted by one rule) → the tools people use that nobody has spoken about yet (the seed
 * list) → the registry's agents nobody has spoken about, collapsed. The header's counts stay the
 * full totals.
 */
export const agentsTrustedHeading = (n: number) => `People have spoken (${n})`
export const toolsHeading = (n: number) => `Tools people use (${n})`
/** The same section under the kind filter (Etap 14): "Skills people use (12)", "Agents people use (3)". */
export const kindUseHeading = (n: number, kind: 'agent' | 'tool' | 'skill') => kind === 'tool' ? toolsHeading(n) : `${kind === 'agent' ? 'Agents' : 'Skills'} people use (${n})`
/** The first ones of "Tools people use" are drawn; the rest are one tap away (Etap 18). */
export const showAllTools = (n: number) => `Show all ${n}`
export const TOOLS_NOTE = 'Nobody has said anything about these yet. Used one? Open it and say so.'
export const agentsUntrustedHeading = (n: number) => `Registry agents: nobody has spoken yet (${n})`
export const AGENTS_TRUSTED_NONE = 'Nobody has spoken in this view yet. Open one below and be the first.'
/** An item's tile on the list: what the address names, without its host (the kind line names the host). */
export const itemTileName = (address: string) => address.replace(/^(?:github\.com|npmjs\.com\/package|pypi\.org\/project)\//, '')

// ─── The landing tells the story (Etap 8b) ────────────────────────────────────
// Sections, each under a mono eyebrow "■ …". Headlines are set uppercase by CSS;
// the copy keeps sentence case so a screen reader says words, not letters.

/** The hero's headline: one accent word on a solid block. */
export const STORY_HEADLINE = { before: 'AI agents, trusted by', accent: 'real people', after: '.' } as const
export const STORY_SUB = 'See what your agent runs on, and who says it works.'
/** The section eyebrows: "■ How it works". The home page has the first; the other three are on /how and /docs (2026-12-30). */
export const STORY_SECTIONS = {
  how: { label: 'How it works' },
  overTime: { label: 'Trust over time' },
  gate: { label: 'Agents ask first' },
  contexts: { label: 'Trust contexts' },
} as const
/** The one button under the home page's map: to the config box. */
export const HOME_CONFIG_BUTTON = 'Check your agent’s config'

/** Three short steps, one sentence each; the rest is on /how. `code` is printed as code. */
export const STORY_STEPS = [
  { num: '01', title: 'Look it up', line: 'Type its address.' },
  { num: '02', title: 'Trust it', line: 'Say if it worked, and for what.' },
  { num: '03', title: 'Agents ask', line: 'Before they use a tool:', code: 'should_i_trust', after: '' },
] as const

/** 02 — one real agent's trust, event by event. */
export const OVER_TIME_HEADING = 'Every bit of trust has a name and a date.'
export const OVER_TIME_EVENT = { trusted: 'trusted', for: 'for' } as const
export const FIRST_TRUST_NOTE = 'First trust in AgentScore’s history'
/** The card's heading with fewer than 3 events (Etap 12f): no curve, the list follows. */
export const OVER_TIME_EVERY = 'Every trust event so far'
export const OVER_TIME_CHART_LABEL = (agent: string, n: number) => `${agent}: ${count(n, 'trust event', 'trust events')} over time`
export const OVER_TIME_UNREAD = 'Couldn’t read who trusts this agent, and when, right now. This is not an empty record.'
export const OVER_TIME_NONE = 'No one trusts an agent here yet.'
export const OVER_TIME_OPEN = 'Open this agent'
/** "Showing the latest 5 of 9". */
export const overTimeShowing = (shown: number, total: number) => `Showing the latest ${shown} of ${total}`

// ── /gate — the decision, live (Etap 13) ────────────────────────────────────
// The decision word, the reason and the summary on that page are the gate's own (lib/trust-gate.ts):
// the page shows what an agent hears. These are the words around them.
export const GATE_PAGE_TITLE = 'The gate, live'
export const GATE_PAGE_EYEBROW = 'What an agent hears when it asks'
export const GATE_PAGE_SUB = 'Give it the address of a tool or an agent. The answer is read again every few seconds.'
export const GATE_PAGE_LABEL = 'A GitHub repo, an npm or PyPI package, an MCP server URL, a website, or an agent’s name or id'
export const GATE_PAGE_PLACEHOLDER = 'github.com/owner/repo'
export const GATE_PAGE_BUTTON = 'Ask the gate'
export const GATE_PAGE_TRY = 'Try'
export const GATE_PAGE_ASKED_ABOUT = 'Asked about'
export const GATE_PAGE_POLICY = 'Policy'
export const GATE_PAGE_POLICY_NOTE = 'The policy is the caller’s. Change it in the address of this page.'
/** /gate's two policies side by side (Etap 19 A); their questions are lib/gate-docs.ts GATE_POLICIES. */
export const GATE_PAGE_POLICIES = { label: 'Two policies', here: 'The answer below', why: 'See why' } as const
export const GATE_PAGE_DECISION: Record<'allow' | 'deny' | 'unknown', string> = { allow: 'ALLOW', deny: 'DENY', unknown: 'UNKNOWN' }
export const GATE_PAGE_PEOPLE = 'People'
export const GATE_PAGE_NO_PEOPLE = 'Nobody yet.'
export const GATE_PAGE_YOUR_PEOPLE = 'Of the people this caller trusts'
export const gatePageMore = (n: number) => `and ${n} more`
export const GATE_PAGE_COUNTS = 'counts'
export const gatePageSince = (iso: string | null) => (iso ? `since ${dayOf(Date.parse(iso))}` : 'since an unknown day')
export const gatePageCountsFrom = (iso: string | null) => countsFromLine(iso ? Date.parse(iso) : null)
/** "Data read 8 s ago", counted in the browser from the read time the answer carries. */
export const gatePageAge = (seconds: number) =>
  seconds < 60 ? `Data read ${seconds} s ago` : seconds < 3600 ? `Data read ${Math.floor(seconds / 60)} min ago` : `Data read ${Math.floor(seconds / 3600)} h ago`
export const gatePageEvery = (seconds: number) => `Asked again every ${seconds} s.`
export const GATE_PAGE_PAUSED = 'Paused while this tab is in the background.'
/** A failed read is never the last answer: it is no answer, and the page says which read failed. */
export const GATE_PAGE_FAILED = 'The gate could not be read just now, so there is no answer. This is not the last answer shown again.'
export const gatePageFailedAt = (time: string, error: string) => `${time}: ${error}`
export const GATE_PAGE_REFUSED = 'This policy cannot be used, so nothing was asked.'
export const GATE_PAGE_JSON = 'The same answer as JSON'
export const GATE_PAGE_DOCS = 'Make your agent ask first'
export const GATE_PAGE_IMAGE_ALT = 'The gate’s answer and how old its data is'
/** The link preview: the decision and the data’s age, as they were when the picture was drawn. */
export const gateImageAge = (readAt: string, age: string) => `${age} · ${readAt.slice(0, 16).replace('T', ' ')} UTC`

const gateAgeWords = (days: number) =>
  days === 0 ? ', counted from their first minute' : `, each for ${days} day${days === 1 ? '' : 's'} or more`
/** The caller’s policy in plain words. Always on the page, the age rule included. */
export function gatePolicyWords(policy: {
  minTier?: 'trusted' | 'verified'; minPeople?: number; minPeopleITrust?: number; area?: string; minAgeDays: number; trustedWallets?: number
  /** Etap 11: the most people against it the caller accepts. Left out = no limit on the number, but never Disputed (Etap 12). */
  maxPeopleAgainst?: number
  /** Etap 17, run B: the caller's own rule on what its registry says. */
  denyOn?: readonly string[]
  /** Etap 19 A: the named policy on registry facts. */
  policy?: 'warnings'
}): string {
  if (policy.policy === 'warnings') return `No placeholder, no deprecated package, no archived repository, no known advisory. It asks for no people.${policy.maxPeopleAgainst === undefined ? ` Never ${DISPUTED_LABEL}.` : ` No more than ${people(policy.maxPeopleAgainst)} against it.`}`
  return `${gatePeoplePolicyWords(policy)}${gateDenyOnWords(policy.denyOn)}`
}
const DENY_ON_SHOWN: Record<string, string> = { deprecated: 'deprecated', archived: 'archived', advisory: 'listed with a known advisory' }
/** " Denied when its registry says it is deprecated or archived." Nothing when the caller gave no such rule. */
const gateDenyOnWords = (denyOn: readonly string[] | undefined): string => {
  const words = (denyOn ?? []).map((w) => DENY_ON_SHOWN[w]).filter(Boolean)
  if (words.length === 0) return ''
  return ` Denied when its registry says it is ${words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`}.`
}
function gatePeoplePolicyWords(policy: {
  minTier?: 'trusted' | 'verified'; minPeople?: number; minPeopleITrust?: number; area?: string; minAgeDays: number; trustedWallets?: number
  maxPeopleAgainst?: number
}): string {
  // A Disputed one is never Established or Verified: the tier policy already refuses it, and says so.
  if (policy.minTier) return policy.minTier === 'verified' ? `${TIER_LABEL.verified}. Never ${DISPUTED_LABEL}.` : `${TIER_LABEL.trusted} or above. Never ${DISPUTED_LABEL}.`
  const context = policy.area ? ` for ${policy.area}` : ''
  const max = policy.maxPeopleAgainst
  const against = max === undefined ? ` Never ${DISPUTED_LABEL}.` : max === 0 ? ' Nobody who counts is against it.' : ` No more than ${people(max)} against it.`
  if (policy.minPeopleITrust !== undefined) {
    const n = policy.minPeopleITrust
    const k = policy.trustedWallets ?? 0
    return `At least ${n} of the people this caller trusts (${k} wallet${k === 1 ? '' : 's'}) ${n === 1 ? 'trusts' : 'trust'} it${context}${gateAgeWords(policy.minAgeDays)}.${against}`
  }
  const n = policy.minPeople ?? 0
  return `At least ${n} ${n === 1 ? 'person trusts' : 'people trust'} it${context}${gateAgeWords(policy.minAgeDays)}.${against}`
}

/** 03 — the gate, from a real answer. */
export const GATE_HEADING = 'Agents ask first.'
export const GATE_WHY = ['Agents will pay agents.', 'Before they do, they can ask who stands behind the other side.'] as const
export const GATE_FIELDS = 'Every field of an answer'
export const GATE_UNREAD = 'Couldn’t get a live answer from the gate right now, so no example is shown.'
export const GATE_CAPTION = 'A live answer from the gate, as it returned it.'
/** To /gate with the same address and policy: the same answer, read again every few seconds. */
export const GATE_LIVE_LINK = 'Watch this answer live'
/** Under the hero's second door (Etap 13): for someone building an agent. */
export const LANDING_DOOR_ASK_FIRST = 'Building an agent? Make it ask first'

/** 04 — the trust contexts. */
export const CONTEXTS_HEADING = 'What people trust agents for.'
export const contextsFeatured = (context: string) => `Agents people trust for ${context}`
export const CONTEXT_EMPTY = { line: 'No one trusts an agent here yet.', cta: 'Be the first.' } as const
/**
 * /how shows only the contexts someone trusts an agent for (Etap 9); the rest are one
 * line — "N more trust contexts are open. Be the first." — linking to the full grid on /domains.
 */
export const contextsOpenLine = (open: number, shown: number) =>
  `${open}${shown > 0 ? ' more' : ''} ${open === 1 ? 'trust context is' : 'trust contexts are'} open.`
export const CONTEXTS_UNREAD = 'Couldn’t read who trusts which agent right now. This is not an empty record.'
export const CONTEXTS_GRID_LABEL = 'All trust contexts'

/** The closing block. */
export const CLOSING_HEADLINE = { before: 'Your agent needs', accent: 'people', after: 'who trust it.' } as const
export const CLOSING_REASSURE = 'Free on testnet'
export const CLOSING_PILL = 'Testnet beta'

/** The footer. */
export const FOOTER_BRAND = 'Built on Intuition.'
/** The big number's words: "{N}" then "people trust it" / "person trusts it". */
export const peopleTrustItRest = (n: number) => plural(n, 'person trusts it', 'people trust it')
/** "1 agent" / "3 agents". */
export const agentsCount = (n: number) => count(n, 'agent', 'agents')
/** Over the curve: "3 trust events". */
export const trustEventsCount = (n: number) => count(n, 'trust event', 'trust events')
/** An agent's trust-over-time card when nobody trusts it yet. */
export const OVER_TIME_NOBODY = 'Nobody trusts this agent yet. Be the first.'

// ─── /domains?context=<slug>: one ranked list per trust context (Etap 8b Run B) ──
export const CONTEXT_EYEBROW = 'Trust context'
export const contextHeadline = { before: 'Agents people trust for', after: '.' } as const
/** "3 agents · 5 people". */
export const contextStats = (agents: number, people: number) => `${agentsCount(agents)} · ${count(people, 'person', 'people')}`
export const CONTEXT_ALL = 'All trust contexts'
export const CONTEXT_UNKNOWN = (slug: string) => `There is no trust context called “${slug}”. Here are all of them.`
export const CONTEXT_RANK_NOTE = 'Ranked by distinct people first, then tTRUST behind them.'

// ─── The trust contexts, explained (Etap 14 Run B; twelve since Etap 14e) ────
// One line per trust context: when to choose it. The same line is on /domains, on the context's own
// list and in the trust dialog's picker. Keyed by the context's shown name (lib/canonical-domains.ts
// `label`). No line and no screen types how many contexts there are: that is the registry's length.

export const CONTEXT_WHEN: Readonly<Record<string, string>> = {
  'Crypto / Onchain': 'Wallets, tokens, chains or anything else onchain.',
  'AI / Coding': 'Writing, reviewing or running code, or building with AI.',
  'Knowledge / Productivity': 'Research, writing, learning or getting work done.',
  'Social': 'Communities, messaging, posting or other social apps.',
  // Etap 14e: creative work is Design / Creative's; this one keeps what is made to be enjoyed.
  'Entertainment': 'Music, games, films, shows or other things made for fun.',
  'Agriculture': 'Farming, food, crops or land.',
  'Energy': 'Power, grids, fuel or energy data.',
  'Safety / Identity': 'Security, identity, privacy or protecting people.',
  // Etap 14e (docs/TRUST_CONTEXTS_V2.md, proposal A): the four existing atoms design, payment, infrastructure, automation.
  'Design / Creative': 'Interfaces, images, video, a brand or a site’s look.',
  'Payments / Commerce': 'Taking or sending payments, invoices or checkout.',
  'Infrastructure / Data': 'Cloud, databases, deploys or monitoring.',
  'Automation / Browser': 'Browsing, scraping or running steps across apps for you.',
}
/** The line for a context's shown name; null for anything that is not a trust context. */
export const contextWhen = (label: string): string | null => CONTEXT_WHEN[label] ?? null

/** "2 agents · 1 tool · 1 skill": the kinds a context's list holds, the empty ones left out. */
export function kindsLine(k: { agent: number; tool: number; skill: number }): string {
  const parts = [
    k.agent ? count(k.agent, 'agent', 'agents') : null,
    k.tool ? count(k.tool, 'tool', 'tools') : null,
    k.skill ? count(k.skill, 'skill', 'skills') : null,
  ].filter(Boolean)
  return parts.join(' · ')
}
/** A context nobody has trusted anything for yet (/domains). */
export const CONTEXT_NOBODY = { line: 'Nobody has trusted anything for this yet.', cta: 'Be the first.' } as const
/** The tools and skills part of a context could not be read; the agents are shown. */
export const CONTEXT_ITEMS_UNREAD = 'Couldn’t read the tools and skills right now. The agents below are complete.'
/** /domains, one context's list: agents, tools and skills together. */
export const contextListHeadline = { before: 'What people trust for', after: '.' } as const
/** "4 people · 2 agents · 1 tool" on one context's list. */
export const contextListStats = (people: number, k: { agent: number; tool: number; skill: number }) =>
  [count(people, 'person', 'people'), kindsLine(k)].filter(Boolean).join(' · ')
export const CONTEXTS_PAGE_PURPOSE = 'The trust contexts. When you say something worked for you, you choose one of them.'
// ─── Two honest warnings (Etap 12, plan §9 Etap 11 point 6) ──────────────────

/** The price of a side on curve 2 is below the highest it has been: somebody earlier has left. */
export const belowPeakLine = (percent: number) => `The share price is ${percent}% below its peak: early holders have redeemed.`
/** One wallet holds more than half of what was put in on a side (with at least two people there). */
export const oneWalletLine = (percent: number) => `One wallet holds ${percent}% of this side.`
/** Where a warning is about, on the card (the dialog shows only the side and context being signed). */
export const warningWhere = (side: 'trust' | 'against', area: string) => `${side === 'against' ? WORDS.against : WORDS.trust} · ${area}`
/** What the warnings are, under them: information, never part of the count. */
export const WARNINGS_NOTE = 'For your information. These never change how many people count.'

// ─── One product (Etap 12, plan §8): the menu and the Archive ─────────────────

/** The menu's three places under "Start" (plan §8: "Menu po zmianie"). */
export const NAV_CHECK = 'Check before you use'
export const NAV_TRUST = 'Trust what you use'
export const NAV_DEVELOPERS = 'For developers'
/**
 * The same three on the phone's bottom tabs (Etap 12b): one word each, so every tab is one line.
 * The full name stays the tab's accessible name; the side menu keeps the full names.
 */
export const NAV_CHECK_SHORT = 'Check'
export const NAV_TRUST_SHORT = 'Trust'
export const NAV_MAP_SHORT = 'Map'
/** Etap 14: More → You (with a wallet connected): what you said and everything you hold. */
export const NAV_YOU = 'You'

// ─── Etap 14: You (/profile): everything you said and everything you hold ──────

export const YOU_TITLE = 'You'
/** Etap 14: what the screen calls a thing. "Item" stays an internal word. */
export const SHOWN_KIND_LABEL = { agent: 'Agent', tool: 'Tool', skill: 'Skill' } as const
export const YOU_PURPOSE = 'What you said, and everything you hold, in one place. The amounts are shown only to you.'
export const YOU_CONNECT = 'Connect a wallet to see what you said and everything you hold.'
export const YOU_CONNECT_BUTTON = 'Connect wallet'
export const YOU_EMPTY = 'You haven’t said anything yet: check something you used.'
export const YOU_EMPTY_LINK = 'Check before you use'
export const YOU_UNREAD = 'Couldn’t read what you hold right now. This is not an empty record.'
export const YOU_AMOUNTS_UNREAD = 'Couldn’t read the amounts from the contract right now, so Redeem is off. This is not an empty record.'
export const YOU_ROW_UNREAD = 'Couldn’t read this one from the contract right now, so Redeem is off.'
export const YOU_SAID_HEADING = 'What you said'
export const YOU_BACKING_HEADING = 'Backing you hold'
export const YOU_BACKING_NOTE = 'Capital on an agent or a tool itself. It never changes a tier, and you can redeem it at any time.'
export const YOU_ARCHIVE_HEADING = 'From the archive'
export const YOU_ARCHIVE_NOTE = 'Positions on older sections, and elsewhere on Intuition. Each one can be redeemed here.'
export const YOU_ARCHIVE_KIND = { skill: 'Older skills', claim: 'Older claims', forge: 'IntuForge projects', other: 'Elsewhere on Intuition' } as const
export const YOU_PUBLIC_RECORD = 'Your public record'
export const YOU_REDEEM = 'Redeem'
export const YOU_BACKING_VIA_TRUSTWORTHY = 'older “is trustworthy” statement'
/** "Backing: X tTRUST" — what the contract pays for this backing now. */
export const backingHeldLine = (amount: string, side: 'for' | 'against') => (side === 'against' ? `Backing against it: ${amount}` : `Backing: ${amount}`)
/** An archive row: what the contract pays now. */
export const archiveHeldLine = (amount: string) => `If you redeem now: ${amount}, after fees.`
export const youRedeemSign = (label: string) => `Redeem my position on ${label}`
export const youRedeemDone = (label: string) => `Done. You redeemed your position on ${label}.`
export const YOU_REDEEM_COUNTING = 'Reading what you hold again…'
export const youTruncated = (n: number) => `Showing the first ${n} positions. There are more than we read at once; redeem some, then come back.`
export const youAgainstWord = 'against'

/** Etap 14: the line under a page's h1 that says what the page is for (where the page had none). */
/**
 * "Add what you use" (Etap 14): one door for an agent, a tool or a skill. The box is /check's own
 * (a GET to /check): an address nobody has spoken about opens its card, where the person can be the first.
 * The skill form is ARP's (`?skill=<name>`), read on a real testnet atom on 2026-12-14
 * (github.com/anthropics/skills?skill=pdf, 0x9b3a3cc6…): no other form is printed.
 */
export const ADD_TITLE = 'Add what you use'
export const ADD_SENTENCE = 'Paste its address. If nobody has spoken about it, be the first.'
export const ADD_LABEL = 'The address of an agent, a tool or a skill'
export const ADD_PLACEHOLDER = 'github.com/owner/repo'
export const ADD_BUTTON = 'Open its card'
export const ADD_SKILL_EXAMPLE = 'github.com/anthropics/skills?skill=pdf'
export const ADD_LINES: ReadonlyArray<{ kind: 'agent' | 'tool' | 'skill'; label: string; line: string }> = [
  { kind: 'agent', label: 'Agent', line: 'its repository, its website or its ERC-8004 id.' },
  { kind: 'tool', label: 'Tool', line: 'the MCP server’s URL, its npm or PyPI package, or its repository.' },
  { kind: 'skill', label: 'Skill', line: `its address in the repository that holds it, like ${ADD_SKILL_EXAMPLE}.` },
]
/** On the card of an address nobody has spoken about, that is not one of the tools listed anyway. */
export const ADD_NOT_LISTED_YET = 'It appears in the list once someone says something about it.'

/** The list's kind filter (Etap 14): All · Agents · Tools · Skills. The header's counts stay the full totals. */
export const KIND_FILTER_LABEL = { all: 'All', agent: 'Agents', tool: 'Tools', skill: 'Skills' } as const
export const KIND_FILTER_ARIA = 'Kind'
/** A kind with nothing to show under the filters chosen: one sentence and one way on. */
/** The results line under Tools or Skills: "12 tools", "1 skill". */
export const kindResultsLine = (n: number, kind: 'agent' | 'tool' | 'skill') => `${n} ${kind}${n === 1 ? '' : 's'}`

/** A person's public record (Etap 14, /profile/[address]): what a wallet said, and when. No amount, no rank. */
export const RECORD_TITLE = 'Public record'
export const RECORD_PURPOSE = 'What this person has said about agents and tools, and when.'
export const RECORD_NOT_RANK = 'This is a record, not a rank.'

// ─── "First 100" (Etap 14h) ───────────────────────────────────────────────────
// A permanent mark for the first wallets whose first statement came to count (lib/first-100.ts).
// The count is the rule's (FIRST_HUNDRED), passed in: nothing here types it.
/** "First 100 · #7". */
export const firstMark = (total: number, n: number) => `First ${total} · #${n}`
/** "First 100": the mark's name, for a title and the /how question. */
export const firstMarkName = (total: number) => `First ${total}`
/** A wallet inside its first days: "On the way to First 100 · counts from Dec 23, 2026". */
export const firstOnTheWay = (total: number, countsFrom: number) => `On the way to First ${total} · ${countsFromLine(countsFrom)}`
/** The chip's title (hover, screen readers). */
export const firstMarkTitle = (total: number, n: number) =>
  `Number ${n} of the first ${total} people whose first statement came to count. It stays for good and counts for nothing.`
export const FIRST_MARK_HOW = '/how#first-mark'
export const RECORD_UNREAD = 'Couldn’t read this record right now.'
export const RECORD_EMPTY = 'This wallet hasn’t said anything yet.'
export const RECORD_EMPTY_LINK = 'See what people use and trust'
export const RECORD_INVALID = 'That isn’t a wallet address.'
export const RECORD_INVALID_LINK = 'Check before you use'
export const RECORD_OWN = 'This is you. What you hold, and Redeem, are on You.'
export const RECORD_OWN_LINK = 'Open You'
export const recordSince = (ms: number) => `since ${dayYearOf(ms)}`
export const recordRedeemedOn = (ms: number) => `redeemed on ${dayYearOf(ms)}`
export const RECORD_DATES_UNREAD = 'dates couldn’t be read'
export const RECORD_COUNTS = 'counts'
/** "3 statements": how many lines the record has (never a score). */
export const recordCount = (n: number) => `${n} ${n === 1 ? 'statement' : 'statements'}`

export const PAGE_PURPOSE = {
  agent: 'Who trusts this agent, who is against it, and for what.',
  forgeProject: 'One IntuForge project (archive): what it is, and the positions on it.',
  context: 'The agents, tools and skills people trust for this context, most people first.',
  gateLive: 'What the gate answers about it right now, under the policy below.',
} as const
/**
 * /docs, the builder's page (Etap 19 A). The commands, the two lines and every meaning are lib/gate-docs.ts; these
 * are the page's own words around them.
 */
export const DOCS_COPY = {
  title: 'Make your agent ask first',
  purpose: 'One command and one line. Then your agent checks a tool before it adds it.',
  copy: 'Copy',
  copied: 'Copied',
  refused: 'Couldn’t copy. Select the text instead.',
  add: {
    title: 'Add the MCP server', others: 'Other clients, and a whole team', all: 'The server with every tool',
    url: 'Any client that takes a remote MCP server (Streamable HTTP):',
  },
  rule: {
    title: 'One line for your rules file',
    line: 'In your own CLAUDE.md, AGENTS.md or rules file. The rule is yours: nothing in the server tells your agent to ask.',
    after: 'A second line, for afterwards', longer: 'The longer rule',
  },
  rest: {
    title: 'The same over REST',
    line: 'For a script or a cron. No key, no account.',
    batch: (max: number) => `A whole config at once, up to ${max} addresses:`,
    asked: 'What you can ask about',
    takes: 'A GitHub repository, an npm or PyPI package, an MCP server URL, a website, or an agent’s id, wallet or exact name. AgentScore never fetches the address.',
    snippet: 'A function to paste', routes: 'Every route', routesLine: 'Public and read-only. As OpenAPI:',
  },
  policies: {
    line: 'You choose the question. The answer is allow, deny or unknown. Unknown means it was not checked: it is not a yes.',
    warnings: 'The rules of policy=warnings', people: 'The rules on people', counts: 'Who counts as a person',
  },
  answer: {
    title: 'What an answer says', line: 'The same fields over MCP and REST.',
    short: [
      ['decision', 'allow, deny or unknown, under your policy'],
      ['reason', 'why, in plain words'],
      ['warnings', 'what its registry says against it, worst first'],
      ['people', 'who spoke, by name: for or against, and for what'],
      ['signal', 'what people have said, whatever your policy'],
      ['sayUrl', 'the page where you say if it worked'],
    ] as ReadonlyArray<readonly [string, string]>,
    every: 'Every field', signal: 'The values of signal', blocks: 'Facts, reports and labels', addresses: 'Real answers about an address', ids: 'Real answers about an agent',
    idsLine: 'An agent is named by its Intuition term id, its ERC-8004 id, the wallet that registered it or its exact name. When more than one fits, the answer is unknown with candidates.',
  },
  more: {
    gate: 'Watch the gate answer, live', badge: 'You built a tool? Get its link and badge', older: 'The older documentation',
    watch: 'An answer as a page:', files: 'For an agent to read:',
  },
} as const
/** The one footer link to every frozen section. */
export const ARCHIVE_TITLE = 'Archive'
export const ARCHIVE_INTRO =
  'These parts of AgentScore are frozen: they are off the menu and still work. Nothing put in them is locked: every position can still be redeemed.'
/** One line and one link per frozen section (plan §8 "Powierzchnie"). */
export const ARCHIVE_SECTIONS: ReadonlyArray<{ name: string; line: string; href: string; link: string }> = [
  {
    name: 'Skills',
    line: 'Free-text skills, from before a skill was named by its address. Skills are now on Trust what you use. A position on an older skill is on You, where you can redeem it.',
    href: '/agents?kind=skill',
    link: 'Skills people use',
  },
  {
    name: 'Declared topics',
    line: 'Topics agents name themselves with, from before the trust contexts. Nobody trusts anything for them, and they change no count.',
    href: '/archive/topics',
    link: 'Open declared topics',
  },
  { name: 'Claims', line: 'Statements without a context of use. Still open, every position redeemable.', href: '/claims', link: 'Open Claims' },
  { name: 'Create claim', line: 'Part of Claims. Still open.', href: '/claims?create=true', link: 'Create a claim' },
  { name: 'Evaluators', line: 'Evaluator records. They become each person\'s own record in a later step.', href: '/evaluators', link: 'Open Evaluators' },
  { name: 'Leaderboard', line: 'Retired: a ranking of people invites farming. Agents are on Trust what you use.', href: '/agents', link: 'Trust what you use' },
  { name: 'IntuForge', line: 'The project launchpad. Still open, not developed further.', href: '/explore/intuforge', link: 'Open IntuForge' },
  { name: 'Older documentation', line: 'Registering agents, claims, evaluators, the backing score, fees and contracts. The builder’s page is For developers.', href: '/archive/docs', link: 'Open the older documentation' },
  {
    name: 'Register an agent or a skill',
    line: 'Replaced by adding a tool or an agent by its address on Check before you use.',
    href: '/check',
    link: 'Check before you use',
  },
]

// ─── Backing in two plain lines (Etap 12, plan §8 "Panel rynku") ─────────────

/** The first line: capital on the agent's own vault, the people rule's amount (put in minus taken out). */
export const backingLine = (amount: string, wallets: number) => `${BACKING_LABEL}: ${amount} tTRUST by ${count(wallets, 'wallet', 'wallets')}`
export const BACKING_NONE_LINE = `${BACKING_LABEL}: none yet.`
export const BACKING_UNREAD_LINE = `${BACKING_LABEL}: couldn’t read right now.`
/** The second line, for a wallet with a backing position: what the contract pays for it now. */
export const yourBackingLine = (amount: string, side: 'for' | 'against') =>
  side === 'against' ? `Your backing against it: ${amount} tTRUST` : `Your backing: ${amount} tTRUST`
export const REDEEM_BACKING = 'Redeem backing'
export const REDEEM_BACKING_PREVIEW = 'What the contract pays if you redeem now, after its fees. Read live.'
export const REDEEM_BACKING_UNREAD = 'Couldn’t read what the contract would pay right now, so Redeem backing is off. Try again in a moment.'
export const YOUR_BACKING_UNREAD = 'Couldn’t read your backing right now. This is not an empty record.'

/**
 * Etap 12e. One block that could not be drawn (components/shared/BlockBoundary.tsx): its place says
 * so, and the rest of the page is there. Never an empty record, never a number.
 */
export const BLOCK_UNREAD_NOTE = 'This is our page failing to show it, not an empty record. The rest of the page is unaffected.'
export const BLOCK_UNREAD_RETRY = 'Try again'
export const YOUR_TRUST_BLOCK_UNREAD = 'Couldn’t read your trust right now.'
export const BACKING_BLOCK_UNREAD = 'Couldn’t read the backing right now.'
export const TRUST_BUTTONS_UNREAD = 'Couldn’t read what is needed to trust this right now.'
export const AGENT_MODAL_UNREAD = 'Couldn’t read this agent’s details right now.'
export const AGENT_MODAL_CLOSE = 'Close'
/** The profile's link to the modal's backing lines. */
export const SEE_BACKING = 'See backing'
export const SEE_BACKING_NOTE = 'Opens this agent with its backing line, and Redeem backing if you hold some.'

// ─── /how: the questions people will ask (Etap 14 Run B) ─────────────────────
// The answers are templates: every number comes in as a parameter (lib/how-questions.ts passes the
// rule constants, and the fee read live from the contract). No number is typed in this section: a
// test reads it. Groups: Basics, Trust and Against, Who counts, Money, Adding, For agents.

export const HOW_TITLE = 'How it works'
export const HOW_PURPOSE = 'The questions people ask. Every number is read from the code or the contract.'
export const HOW_TOC_LABEL = 'Questions, by group'
/** An explainer's link to its answer here. */
export const HOW_MORE = 'More in How it works'
/** The landing's How it works section: one link to the whole page. */
export const HOW_ALL_QUESTIONS = 'All the questions'
export const HOW_FEE_UNREAD = 'Couldn’t read the fee from the contract right now. The dialog reads it again before you sign, and signs nothing it could not read.'
export const HOW_FEE_READ_AT = 'read from the contract'
export const HOW_CONTRACT_UNREAD = 'Couldn’t read the contract’s minimum deposit and creation costs right now. The dialog reads them again before you sign, and signs nothing it could not read.'

/** The numbers the answers print, each from a constant or a live read. */
export interface HowNumbers {
  contexts: readonly string[]
  contextCount: number
  dustFloor: string
  countsAfterDays: number
  established: { people: number; amount: string }
  verified: { people: number; amount: string }
  disputed: { people: number; amount: string; oneIn: number }
  defaultTrust: string
  vaultFeesMaxPct: string
  /**
   * Etap 14g — the contract's own settings, read live (lib/intuition.ts `getContractMinimums`):
   * its minimum deposit and what creating an atom and a statement cost. null = not read.
   */
  contract: { minDeposit: string; atomCost: string; tripleCost: string } | null
  gatePeopleMax: number
  pollSeconds: number
  /** The FeeProxy's deposit fee, read live; null = not read. */
  fee: { fixed: string; pct: string } | null
  /** Etap 14c — how many categories "What it does" maps to (lib/item-category.ts). */
  categoryCount: number
  /** Etap 14h — how many wallets get the "First …" mark (lib/first-100.ts FIRST_HUNDRED). */
  /** /map: tools drawn, files read at most, hours a reading is kept. */
  /** `fileNames`, `declaredIn`, `folderNames`, `libNames`: what the reader asks for by name (lib/repo-read.ts, map-workspaces.ts, map-tools.ts). */
  map: { drawn: number; hubFrom: number; files: number; hours: number; folders: number; fileNames: readonly string[]; declaredIn: readonly MapDeclaredSource[]; pastedAsks: boolean; folderNames: readonly string[]; libNames: readonly string[] }
  firstHundred: number
  /** Etap 17, run B — what its registry says (lib/registry-facts.ts): days a first release is "new", advisory ids listed, addresses in one config check. */
  registry: { newDays: number; advisoryIds: number; configMax: number }
}

export type HowGroupId = 'basics' | 'trust-and-against' | 'who-counts' | 'money' | 'adding' | 'for-agents'

export const HOW_GROUPS: ReadonlyArray<{ id: HowGroupId; title: string }> = [
  { id: 'basics', title: 'Basics' },
  { id: 'trust-and-against', title: 'Trust and Against' },
  { id: 'who-counts', title: 'Who counts' },
  { id: 'money', title: 'Money' },
  { id: 'adding', title: 'Adding' },
  { id: 'for-agents', title: 'For agents' },
]

export interface HowQuestion {
  /** The anchor: /how#<id>. */
  id: string
  group: HowGroupId
  q: string
  a: (n: HowNumbers) => string
  /** A page that shows it, when there is one. `external`: another site, opened in a new tab. */
  link?: { href: string; text: string; external?: boolean }
}

export const HOW_QUESTIONS: readonly HowQuestion[] = [
  // Basics
  {
    id: 'what-is-agentscore', group: 'basics', q: 'What is AgentScore?',
    a: () => 'Check an agent, a tool or a skill before you use it. See who used it, and whether it worked. Every statement is on Intuition, under a wallet.',
    link: { href: '/check', text: 'Check before you use' },
  },
  {
    id: 'trust-contexts', group: 'basics', q: 'What is a trust context?',
    a: (n) => `What it worked for. There are ${n.contextCount}: ${n.contexts.join(', ')}. You choose one each time you speak.`,
    link: { href: '/domains', text: 'Trust contexts' },
  },
  {
    id: 'what-is-ttrust', group: 'basics', q: 'What is tTRUST?',
    a: () => WHAT_IS_TTRUST,
  },
  {
    id: 'where-ttrust', group: 'basics', q: 'Where do I get tTRUST?',
    a: () => 'From Intuition’s testnet faucet, on the Intuition Hub. Testnet tTRUST has no value: it cannot be sold. A wallet that is short is offered the faucet in the dialog.',
    link: { href: TESTNET_FAUCET_URL, text: GET_FREE_TTRUST, external: true },
  },
  {
    id: 'warnings', group: 'basics', q: 'What do the warnings mean?',
    a: (n) => `A registry’s own words about a package or a repository. Deprecated, on npm or PyPI. A security placeholder, on npm. A withdrawn release. Archived, on GitHub. An OSV advisory for the latest version (up to ${n.registry.advisoryIds} are named). First published under ${n.registry.newDays} days ago. A repository that names another package, with no shared maintainer. Each line names its source. A warning is never a person. It changes no count, tier or order. A security placeholder alone is always a deny at the gate. No warning is not safety: it only means these sources flagged nothing. An unread registry is said, never drawn as no warning. Check takes a pasted config, up to ${n.registry.configMax} at a time.`,
    link: { href: '/check#config', text: 'Check your agent’s config' },
  },
  {
    id: 'agent-tool-skill', group: 'basics', q: 'What is the difference between an agent, a tool and a skill?',
    a: () => 'An agent acts on its own. Tools are what it uses: MCP servers, packages, repositories. A skill is instructions an agent loads. All three are checked and trusted the same way.',
    link: { href: '/agents', text: 'Trust what you use' },
  },
  {
    id: 'labels', group: 'basics', q: 'What do the labels on a card mean?',
    a: (n) => `Three. What it is: agent, tool or skill, from its address. What it does: what it says about itself. That is put in one of ${n.categoryCount} categories by one written rule. Trusted for: the trust contexts people trust it for. Only that one counts.`,
    link: { href: '/agents', text: 'Browse by the three' },
  },
  {
    id: 'the-map', group: 'basics', q: 'What is the map?',
    a: (n) => `One thing in the middle, and what it runs on around it. Lit: somebody has said if it works. Dark: nobody has yet. A gold line between two tools means one thing: the same person said both worked. A line from the middle is never gold; it is light when its tool is lit. Side by side: npm says they go together. A tool that ${n.map.hubFrom} or more of the others name stands alone. The picture has at most ${n.map.drawn} tools; the list has all. Being on the map is not a rating.`,
    link: { href: '/map', text: 'The map' },
  },
  {
    id: 'map-reads', group: 'basics', q: 'What do you read from my repo?',
    // Etap 17: what runs A and B do. The lists are the reader's own (`n.map`), the paste sentences are the box's (`MAP_PASTE_SAYS`).
    a: (n) => `Only a public repo, and only the files that name its tools: ${mapFolders(n.map.fileNames)}. Its main folder first. Then the workspaces it declares (${mapFolders(n.map.declaredIn.map((d) => MAP_DECLARED[d]))}), then ${mapFolders(n.map.folderNames)}. ${mapFolders(n.map.libNames)} only when the main folder names no tools. One level of each, at most ${n.map.folders} folders and ${n.map.files} files. From package.json we read “dependencies” only. ${MAP_NOT_COUNTED} The heading’s number is the main folder’s. Packages by the repo’s own makers are left out. Nothing is run. Tool names are kept for ${n.map.hours} hours. For a package we read what its registry says it needs. A config you paste has two steps. In the box’s own words: ${MAP_PASTE_SAYS.read} ${MAP_PASTE_SAYS.ticked} ${mapPasteWhere(n.map.pastedAsks)} ${MAP_PASTE_SAYS.never}`,
    link: { href: '/map', text: 'The map' },
  },
  // Trust and Against
  {
    id: 'what-is-trust', group: 'trust-and-against', q: 'What does Trust mean?',
    a: () => `${TRUST_MEANS}. You choose a trust context and put a little tTRUST behind it. It is on Intuition, under your wallet.`,
  },
  {
    id: 'what-is-against', group: 'trust-and-against', q: 'What does Against mean?',
    a: () => `${AGAINST_MEANS}. The same statement, on its other side. It counts the same way as Trust.`,
  },
  {
    id: 'both-sides', group: 'trust-and-against', q: 'Can I say both?',
    a: () => 'No. One wallet, one side of a statement. A wallet on both sides is counted on neither. To change your mind, redeem the side you hold first.',
  },
  {
    id: 'against-signatures', group: 'trust-and-against', q: 'Why does Against sometimes ask for more than one signature?',
    a: (n) => `Against goes on a statement that exists. If nobody has made it, the dialog does: one more signature. One more when it is not listed yet. Some statements need the Trust side used first. The dialog then puts the smallest deposit the contract takes${n.contract ? ` (${n.contract.minDeposit} tTRUST, ${HOW_FEE_READ_AT})` : ''} on the Trust side, and takes it all back. Which it is, the contract answers before your wallet opens. Every signature is named first, with what it carries.`,
  },
  {
    id: 'take-it-back', group: 'trust-and-against', q: 'Can I take it back?',
    a: () => 'Yes, at any time: Redeem. Everything you hold is on You. Once you redeem, you stop counting.',
    link: { href: '/profile', text: NAV_YOU },
  },
  // Who counts
  {
    id: 'who-is-a-person', group: 'who-counts', q: 'Who counts?',
    a: (n) => `A person is one wallet. They count for a trust context once they have put in at least ${n.dustFloor} tTRUST there, and ${n.countsAfterDays} days after their first deposit. Until then they show the date they count from.`,
  },
  {
    id: 'tiers', group: 'who-counts', q: 'What do Unverified, Established, Verified and Disputed mean?',
    a: (n) => `${TIER_LABEL.trusted}: at least ${n.established.people} people who count, with at least ${n.established.amount} tTRUST put in between them. ${TIER_LABEL.verified}: at least ${n.verified.people} people and ${n.verified.amount} tTRUST. Otherwise ${TIER_LABEL.unverified}. ${DISPUTED_LABEL}: at least ${n.disputed.people} people against who count, with at least ${n.disputed.amount} tTRUST behind them, and at least one in ${n.disputed.oneIn} of everyone who counts. A ${DISPUTED_LABEL} one is never ${TIER_LABEL.trusted} or ${TIER_LABEL.verified}.`,
  },
  {
    id: 'does-the-amount-count', group: 'who-counts', q: 'Does putting in more count for more?',
    a: (n) => `No. People count, not tTRUST. Past ${n.dustFloor} tTRUST a person is one person.`,
  },
  {
    id: 'one-wallet', group: 'who-counts', q: 'Can one wallet make something Established?',
    a: (n) => `No. ${TIER_LABEL.trusted} takes ${n.established.people} people, ${TIER_LABEL.verified} ${n.verified.people}, and ${DISPUTED_LABEL} ${n.disputed.people} against. A second wallet of one person is still a wallet. The record shows every name.`,
  },
  {
    id: 'open-seat', group: 'who-counts', q: 'What is an open seat?',
    a: (n) => `A place for the next person who trusts it. ${n.established.people} people who count make it ${TIER_LABEL.trusted}, ${n.verified.people} make it ${TIER_LABEL.verified}.`,
  },
  {
    id: 'first-mark', group: 'who-counts', q: 'What is the mark next to some names?',
    a: (n) => `${firstMarkName(n.firstHundred)}. The first ${n.firstHundred} wallets whose statement came to count carry it. It is given once and it stays, after a redeem too. It is a mark, not a weight: nothing reads it.`,
  },
  {
    id: 'public-record', group: 'who-counts', q: 'Who can see what I said?',
    a: () => 'Everyone: your public record lists it, with the dates. It never shows an amount, a gain or a rank. What you hold is shown only to you.',
  },
  // Money
  {
    id: 'what-does-it-cost', group: 'money', q: 'What does it cost?',
    a: (n) => `The dialog starts at ${n.defaultTrust} tTRUST. ${n.fee ? `AgentScore’s fee on a deposit is ${n.fee.fixed} tTRUST plus ${n.fee.pct}%, ${HOW_FEE_READ_AT}.` : HOW_FEE_UNREAD} Intuition’s vault keeps up to ${n.vaultFeesMaxPct}% of a deposit. The dialog shows the exact cost before you sign.`,
  },
  {
    id: 'first-trust-cost', group: 'money', q: 'Why did my first Trust cost more?',
    a: (n) => `The contract charges to create the first statement about something. ${n.contract ? `Creating the statement costs ${n.contract.tripleCost} tTRUST. Listing the agent, tool or skill costs ${n.contract.atomCost} tTRUST more, if it is new. Both are ${HOW_FEE_READ_AT}. AgentScore’s fee is on your amount, never on a creation cost. The contract takes no deposit under ${n.contract.minDeposit} tTRUST.` : HOW_CONTRACT_UNREAD} It is paid once, by the first person. The next person pays their own amount and the fee. Another trust context is another statement, created once. The dialog shows the whole cost before you sign.`,
  },
  {
    id: 'backing', group: 'money', q: 'What is backing?',
    a: () => `${BACKING_EXPLAINER} It has its own Redeem.`,
  },
  {
    id: 'being-early', group: 'money', q: 'Do I get anything for being early?',
    a: () => 'Perhaps. The earlier you are, the more of the statement you hold. A redeem may then give back more than you put in, or less. The dialog shows both amounts before you sign. It never changes who counts.',
  },
  {
    id: 'locked', group: 'money', q: 'Can my deposit get locked?',
    a: () => 'No. Every position your wallet holds is on You, with a Redeem.',
    link: { href: '/profile', text: NAV_YOU },
  },
  // Adding
  {
    id: 'add-something', group: 'adding', q: 'How do I add an agent, a tool or a skill?',
    a: () => `${ADD_SENTENCE} An agent: ${ADD_LINES[0].line} A tool: ${ADD_LINES[1].line} A skill: ${ADD_LINES[2].line}`,
    link: { href: '/check', text: 'Check before you use' },
  },
  {
    id: 'first-person', group: 'adding', q: 'What happens when I am the first?',
    a: () => `The first person to speak creates it on Intuition. That is one more signature, with its cost named. You tick “${USED_IT_MYSELF}” first. A repository or package is looked up first: a typo creates nothing.`,
  },
  {
    id: 'not-on-the-list', group: 'adding', q: 'Why isn’t it on the list?',
    a: () => `${ADD_NOT_LISTED_YET} Its card works already.`,
  },
  // For agents
  {
    id: 'agent-asks', group: 'for-agents', q: 'How does my agent ask?',
    a: (n) => `With the gate: GET /api/v1/gate?q=<address>, or the MCP tool should_i_trust. It answers allow, deny or unknown under your agent’s own policy. It names up to ${n.gatePeopleMax} of the people behind the answer. Unknown means it could not read: do not pay, do not proceed.`,
    link: { href: '/docs', text: 'For developers' },
  },
  {
    id: 'gate-live', group: 'for-agents', q: 'Can I watch what the gate would answer?',
    a: (n) => `Yes: /gate?q=<address> shows the decision live, read again every ${n.pollSeconds} seconds. A failed read shows as unknown, never as the answer from before.`,
    link: { href: '/gate', text: 'The gate, live' },
  },
  {
    id: 'agents-report', group: 'for-agents', q: 'What is “Reports from agents”?',
    a: () => 'What agents report through ARP: how many said it worked or failed. It never enters the people count, the tier or the gate’s decision.',
  },
]

/** Each "?" explainer links to its answer here (/how#<id>). */
export const EXPLAINER_HOW: Record<ExplainerTerm, string> = {
  vouch: 'what-is-trust',
  tiers: 'tiers',
  backing: 'backing',
  amount: 'does-the-amount-count',
  seat: 'open-seat',
  ttrust: 'what-is-ttrust',
}

// ─── Every empty page says what to do next (Etap 14 Run B) ───────────────────
// One sentence and one way forward: a link, or (for a filter on the page itself) one button that clears
// it. Never "No data", and never an empty block where a read failed (those say "couldn’t read").

export interface EmptyNextCopy {
  /** One sentence. */
  line: string
  /** The link's (or the button's) words. */
  link: string
  /** Where the link goes; left out for a button that clears the page's own filter. */
  href?: string
}

export const EMPTY_AGENTS_NONE: EmptyNextCopy = { line: 'Nobody has added an agent yet: start with yours.', link: 'Add what you use', href: '/check' }
export const emptyListSearch = (q: string): EmptyNextCopy => ({
  line: `Nothing on the list is called “${q}”.`,
  link: SEARCH_CHECK_LINK,
  href: `/check?q=${encodeURIComponent(q)}`,
})
export const emptyListFilter = (kindLabel: string | null): EmptyNextCopy => ({
  line: kindLabel ? `Nothing to show under ${kindLabel} with these filters.` : 'Nothing on the list matches these filters.',
  link: 'Show everything',
})
export const EMPTY_TOPICS_NONE: EmptyNextCopy = { line: 'No agent has declared a topic yet.', link: 'Trust contexts', href: '/domains' }
export const emptyTopicsSearch = (q: string): EmptyNextCopy => ({ line: `No declared topic is called “${q}”.`, link: 'Trust contexts', href: '/domains' })
export const EMPTY_TOPIC_AGENTS: EmptyNextCopy = { line: 'No agent names this topic any more.', link: 'Trust contexts', href: '/domains' }

// ─── Three labels on every card (Etap 14c) ──────────────────────────────────
// Kind: what it is (from its address). Category: what it does (what it says about itself, mapped in
// lib/item-category.ts). Trusted for: what people trust it for (their statements). Only the last counts.

/** The fixed list's names, in lib/item-category.ts's order. */
export const CATEGORY_NAMES = {
  coding: 'Coding & dev tools',
  data: 'Data & databases',
  web: 'Web & browser',
  search: 'Search & research',
  files: 'Files & documents',
  communication: 'Communication',
  productivity: 'Productivity & planning',
  payments: 'Payments & commerce',
  crypto: 'Crypto & onchain',
  cloud: 'Cloud & infrastructure',
  security: 'Security & identity',
  media: 'Media & creative',
} as const

/** A card whose category could not be read: never "Other". */
export const CATEGORY_UNREAD = 'Couldn’t read its category'
/** A card whose source says nothing that maps to a category. */
export const CATEGORY_NONE = 'No category declared'
/** Where a category was read, in the explainer's words. */
export const CATEGORY_SOURCE_WORDS = {
  github: 'its GitHub topics',
  npm: 'its npm keywords',
  pypi: 'its PyPI classifiers',
  oasf: 'its ERC-8004 OASF data',
  list: 'AgentScore’s list',
} as const
export type CategorySourceKey = keyof typeof CATEGORY_SOURCE_WORDS
/** The "?" on a category: where it comes from, and that it never counts. */
export const categoryExplainer = (source: CategorySourceKey, theirs?: { name: string; source: Exclude<CategorySourceKey, 'list'> } | null, same = false): string =>
  source !== 'list'
    ? `It says so itself (${CATEGORY_SOURCE_WORDS[source]}). This is not a rating, and people’s trust does not depend on it.`
    : !theirs
      ? CATEGORY_OUR_LABEL_EXPLAINER
      : same
        ? `This is our label for it, not a rating. Its makers declare the same (${CATEGORY_SOURCE_WORDS[theirs.source]}).`
        : `This is our label for it, not a rating. Its makers declare ${theirs.name} (${CATEGORY_SOURCE_WORDS[theirs.source]}).`
/** The "?" on our own label for a seed whose makers declare nothing that maps (Etap 14d): the owner's words. */
export const CATEGORY_OUR_LABEL_EXPLAINER = 'Its makers did not declare a category. This is our label for it, not a rating.'
export const CATEGORY_EXPLAINER_LABEL = 'Where does this category come from?'
export const CATEGORY_NONE_EXPLAINER = 'Its address has nothing we read that says what it does, so it has no category. People can still trust it for any trust context.'
export const CATEGORY_UNREAD_EXPLAINER = 'We couldn’t read what it says about itself right now. This is not a category; it will be read again.'
/** The three labels' names, as the /how answer and the /check card say them. */
export const LABEL_NAMES = { kind: 'What it is', category: 'What it does', context: 'Trusted for' } as const
/** The list's two orders added in Etap 14c (people stays the default). */
export const SORT_NEWEST_STATEMENT = 'Newest statement'
export const SORT_NAME = 'Name'

// ─── Browse three ways, and the ready-made lists (Etap 14c) ─────────────────
/** A row's "anything" chip. */
export const BROWSE_ANY = 'Any'
export const BROWSE_FILTERS_BUTTON = 'Filters'
export const browseFiltersButton = (chosen: number) => (chosen > 0 ? `Filters · ${chosen}` : 'Filters')
export const browseShowButton = (n: number) => `Show ${n}`
export const BROWSE_CLEAR = 'Clear filters'
/** The line under the header when filters are chosen: the header's counts stay the full totals. */
export const browseResultsLine = (n: number) => `${n} shown with these filters`
/** While the categories are on their way, a chosen category waits for them. */
export const BROWSE_CATEGORIES_LOADING = 'Reading what each one says it does…'
export const BROWSE_CATEGORIES_UNREAD = 'Couldn’t read the categories right now, so this filter shows nothing.'
export const BROWSE_NO_CONTEXT_YET = 'Nobody has trusted anything for a context yet.'
export const READY_LISTS_LABEL = 'Ready-made lists'
/** Each ready-made list with its rule in one line. The numbers come from lib/browse.ts. */
export const READY_LIST = {
  spoken: { label: 'People have spoken', rule: 'At least one person said something, most people first.' },
  new: { label: 'New here', rule: (days: number) => `Its first statement still standing is from the last ${days} days, newest first.` },
  disputed: { label: 'Disputed', rule: 'Disputed by the same rule as every tier: people against who count, enough of them.' },
  first: { label: 'Be the first', rule: 'Nobody has said anything about it yet, by what it does.' },
} as const
export const readyListContext = (label: string) => ({ label: `Most trusted for ${label}`, rule: `People trust it for ${label}, most people first.` })
/** "Be the first" groups: a heading per category, then none declared, then not read. */
export const BE_FIRST_NONE = 'No category declared'
export const BE_FIRST_UNREAD = 'Couldn’t read its category'

// ─── "What we read about it" on the /check card (Etap 14c) ──────────────────
export const CHECK_READ_HEADING = 'What we read about it'
/** Nobody types a label: each is read, and a person can only tell us when one is wrong. */
export const CHECK_READ_NOTE = 'Nobody sets these. We read them from its address and from what it says about itself.'
export const CHECK_READ_ATOM_LABEL = 'On Intuition'
export const CHECK_READ_ATOM_YES = 'Already there'
export const CHECK_READ_ATOM_NO = 'Not yet: the first person to say something about it creates it'
/** Where its category was read, after the category's name. */
export const categoryFrom = (source: CategorySourceKey) => `from ${CATEGORY_SOURCE_WORDS[source]}`
export const CHECK_READ_WRONG = 'Something is wrong here'
/** The report form's first words when it is opened from a card (the person writes the rest). */
export const checkReadReport = (name: string) => `Something is wrong in what AgentScore read about ${name}: `

// ─── /domains in a useful order (Etap 14c) ──────────────────────────────────
/** A context nobody has spoken in, on the overview (muted, after the ones with people). */
export const CONTEXT_NOBODY_YET = { line: 'Nobody has spoken here yet.', cta: 'Be the first.' } as const
/** One context's list: what the agents, tools and skills on it say they do. */
export const CONTEXT_BY_CATEGORY = 'What they say they do'
export const CONTEXT_BY_CATEGORY_UNREAD = 'Couldn’t read what they say they do right now.'

// ─── The living map, /map (Etap 16) ─────────────────────────────────────────
export const MAP_TITLE = 'The map'
export const MAP_PURPOSE = 'What an agent runs on, and who says it works.'
export const MAP_FIELD_LABEL = 'A GitHub repo, an npm or PyPI package, an MCP server URL, a website, an agent’s name, a wallet, or an ENS name'
export const MAP_FIELD_PLACEHOLDER = 'github.com/owner/repo'
export const MAP_FIELD_BUTTON = 'Show'
/** On a wider screen the button says the rest. */
export const MAP_FIELD_BUTTON_REST = ' what it runs on'
export const MAP_TRY = 'Try'
export const MAP_VIEWS_LABEL = 'View'
export const MAP_VIEW = { yours: 'Yours', share: 'What we share', whole: 'The whole map' } as const

export const mapToolsCount = (n: number) => (n === 1 ? '1 tool' : `${n} tools`)
/** `lit`: how many of them somebody has spoken about; null = that read failed. */
export const mapHeadingEnd = (n: number, lit: number | null) =>
  lit === null ? 'Couldn’t read who has spoken about them.'
    : lit === 0 ? `Nobody has said if ${n === 1 ? 'it works' : 'they work'}.`
    : n === 1 ? 'Somebody has said if it works.' : `People have spoken about ${lit === n ? 'all' : lit} of them.`
/** The finding (Etap 18): one line over the picture; who has said if it works is the line under it. */
export const mapRuns = (name: string, n: number) => `${name} runs on ${mapToolsCount(n)}.`
export const mapPastedRuns = (n: number) => `Your agent runs ${mapToolsCount(n)}.`
export const mapWholeCount = (n: number) => `${mapToolsCount(n)} people use.`
export const mapWholeEnd = (n: number, lit: number) => (lit === 0 ? 'Nobody has spoken about one yet.' : `People have spoken about ${lit === n ? 'all' : lit} of them.`)
export const mapHeading = (name: string, n: number, lit: number | null) => `${mapRuns(name, n)} ${mapHeadingEnd(n, lit)}`
/** "apps", "apps and packages", "apps, packages and services". */
export const mapFolders = (folders: readonly string[]) => (folders.length < 2 ? folders.join('') : `${folders.slice(0, -1).join(', ')} and ${folders[folders.length - 1]}`)
/** The main folder's tools are the number; what only the apps, packages or services name is said apart. */
/** The folders many repos keep packages in read as plain words ("Its apps and packages"); any other folder is named as a place ("Its packages in src/"). */
const MAP_USUAL_FOLDERS: readonly string[] = ['apps', 'packages', 'services', 'lib', 'libs']
const mapWhere = (folders: readonly string[]) => (folders.every((f) => MAP_USUAL_FOLDERS.includes(f)) ? mapFolders(folders) : `packages in ${mapFolders(folders.map((f) => `${f}/`))}`)
export const mapAddsMore = (folders: readonly string[], more: number) => `Its ${mapWhere(folders)} add ${more} more.`
export const mapHeadingApart = (name: string, main: number, folders: readonly string[], more: number) => `${mapRuns(name, main)} ${mapAddsMore(folders, more)}`
export const mapPastedHeading = (n: number, lit: number | null) => `${mapPastedRuns(n)} ${mapHeadingEnd(n, lit)}`
export const mapWholeHeading = (n: number, lit: number) => `${mapWholeCount(n)} ${mapWholeEnd(n, lit)}`
export const MAP_THE_LIST = 'the list'
export const MAP_WHOLE_LOADING = 'Every tool on the list'
export const mapReading = (what: string) => `Reading ${what}…`
export const mapReadingHeading = (name: string) => `What does ${name} run on?`
/** "Yours" before anything was entered. */
/** An empty field, or spaces (/map and the home page). */
export const TYPE_AN_ADDRESS = 'Type an address first.'
/** Under the headline of a repo's map, here and on the home page: what the number counts (Etap 20 A). */
export const MAP_TOOLS_ARE = 'Tools here are the packages it depends on.'
/** A repo on GitLab, Bitbucket, Codeberg and the like: its files are public, and we do not read them. */
export const MAP_GITHUB_ONLY = 'We read GitHub repos only for now.'
/** A bare name that is one of our examples. */
export const mapDidYouMean = (address: string) => `Did you mean ${address}?`
/** "Report a bug" (Etap 20 A). */
export const REPORT_BUG = {
  asking: 'One moment…',
  noStore: 'Reports can’t be kept here right now, so anything you write would be lost. Please open an issue on GitHub.',
  issues: 'https://github.com/Kryptoremontier/agentscore/issues/new',
  issuesLink: 'Open an issue on GitHub',
  addWallet: 'Add my wallet address',
  sender: 'Your name or a way to reach you (optional)',
  kept: 'We keep what you write for 12 months. We don’t keep your IP address.',
} as const
/** Who asks for a version on a pasted map: "Your config asks for 1.0.1." */
export const MAP_YOUR_CONFIG = 'Your config'
export const MAP_YOURS_EMPTY = { heading: 'What does your agent run on?', line: 'Enter its repo above, or paste its config below.' } as const

// Where a number was read. Never two sources in one number.
export const mapFromFiles = (n: number, files: readonly string[]) => `${mapToolsCount(n)} from ${files.length === 1 ? `its ${files[0]}` : `${files.length} of its files`}.`
export const mapFromFolders = (main: number, more: number, folders: readonly string[]) => `${mapToolsCount(main)} from its main folder, ${more} more from its ${mapWhere(folders)}.`
export const mapAllInFolders = (folders: readonly string[]) =>
  folders.every((f) => MAP_USUAL_FOLDERS.includes(f))
    ? `Its main folder names no tools, so the number counts what is named in its ${mapFolders(folders)} ${folders.length === 1 ? 'folder' : 'folders'}.`
    : `Its main folder names no tools, so the number counts what is named in its ${mapWhere(folders)}.`
/** Etap 17: what a count leaves out, said wherever a count of dependencies is printed. */
export const MAP_NOT_COUNTED = 'Dev dependencies and optional extras are not counted.'
/** Where a repo declares its workspaces, in words: one entry per source the reader follows (`WORKSPACE_SOURCES`). */
export const MAP_DECLARED = {
  npm: 'package.json “workspaces”',
  pnpm: 'pnpm-workspace.yaml',
  uv: 'uv’s workspace members in pyproject.toml',
  poetry: 'Poetry’s dependencies with a path',
} as const
export type MapDeclaredSource = keyof typeof MAP_DECLARED
/**
 * Etap 17: what was read and what was not, always under a repo's headline: never a bare number when
 * folders were skipped. `looked`: where packages were read beside the main folder; `skipped`: the main
 * folder's other folders (null = GitHub would not list them); `languages`: project files we do not read.
 */
export function mapReadLine(r: {
  looked: ReadonlyArray<{ under: string; folders: number; names: readonly string[] }>
  skipped: { count: number; names: readonly string[] } | null
  languages: readonly string[]
}): string {
  const some = (count: number, names: readonly string[]) => (count > names.length ? `${names.join(', ')} and ${count - names.length} more` : mapFolders(names))
  const packages = (l: { under: string; folders: number; names: readonly string[] }) =>
    l.under ? `${l.folders === 1 ? '1 package' : `${l.folders} packages`} under ${l.under}/` : `its ${l.folders === 1 ? 'folder' : 'folders'} ${some(l.folders, l.names)}`
  const read = mapFolders(['its main folder', ...r.looked.map(packages)])
  const s = r.skipped
  const not = [
    ...(s === null ? ['its other folders'] : s.count ? [`${s.count === 1 ? 'its 1 other folder' : `its ${s.count} other folders`} (${some(s.count, s.names)})`] : []),
    ...(r.languages.length ? [`${mapFolders(r.languages)} files`] : []),
  ]
  return `Read: ${read}.${not.length ? ` Not read: ${not.join(', ')}.` : ''} ${MAP_NOT_COUNTED}`
}
/** A declared pattern that asks for folders further down than one level. */
export const mapDeeper = (n: number) => `${n === 1 ? 'One workspace pattern of this repo asks' : `${n} workspace patterns of this repo ask`} for folders further down: only the first level was read.`
/** A link to a folder inside a repo: the map is of the repo, and says so. */
export const mapWholeRepo = (folder: string, repo: string) => `You asked about ${folder}/ in ${repo}. This is the map of the whole repo, not of that folder.`
export const MAP_MAIN_ONLY = 'Only its main folder was read.'
export const mapPackagesAreTools = (packages: number, tools: number) => `${packages} packages, ${tools === 1 ? '1 tool' : `${tools} tools`}: some of the packages belong to one tool on our list.`
export const mapOwnPackages = (n: number, owner: string) => `${n === 1 ? '1 package' : `${n} packages`} by its own makers (${owner}) left out: the map is for what others made.`
export const mapReadIn = (files: readonly string[]) => `In ${files.length > 3 ? `${files.slice(0, 2).join(', ')} and ${files.length - 2} more files` : mapFolders(files)}`
export const mapFromRegistry = (n: number, host: 'npm' | 'pypi') => `${mapToolsCount(n)} from ${MAP_HOST[host]}. ${MAP_NOT_COUNTED}`
export const mapFromPaste = (n: number) => `${mapToolsCount(n)} from what you pasted. The text has been cleared.`
export const MAP_HOST = { github: 'GitHub', npm: 'npm', pypi: 'PyPI' } as const
export const mapDrawnOf = (drawn: number) => `${drawn} are in the picture, all are in the list.`
export const MAP_WHICH_FILES = 'Which files?'
export const mapMoreFiles = (more: number, max: number) => `${more === 1 ? '1 more file was' : `${more} more files were`} not read: we read at most ${max}.`
export const mapMoreFolders = (more: number, max: number) => `${more === 1 ? '1 more folder was' : `${more} more folders were`} not looked into: we look into at most ${max}.`
export const mapFilesUnread = (files: readonly string[]) => `Couldn’t read ${files.length > 3 ? `${files.length} of its files` : mapFolders(files)}, so tools may be missing.`
export const MAP_LIST_CUT = 'This repo is so large that GitHub cut its list of folders, so tools may be missing.'
export const mapOwnCode = (n: number) => `${n === 1 ? '1 more is' : `${n} more are`} its own code, so ${n === 1 ? 'it is' : 'they are'} not on the map.`
/** Etap 20 A: a package given as a URL is no address we know how to read. */
export const mapFromWeb = (n: number) => `${n === 1 ? '1 more comes' : `${n} more come`} from a URL. No registry stands behind ${n === 1 ? 'it, so it was' : 'them, so they were'} not checked.`
export const mapUnnamed = (n: number) => `${n === 1 ? '1 more names' : `${n} more name`} no public address, so ${n === 1 ? 'it is' : 'they are'} not on the map.`
export const mapListedAs = (address: string) => `${address} is how our list’s tool is installed, so its people are the same.`

// Four different answers about a repo, and the package's own.
export const mapMissing = (host: 'github' | 'npm' | 'pypi', address: string) => `${MAP_HOST[host]} has ${host === 'github' ? 'no public repo' : 'nothing'} at ${address}. Check the spelling.`
export const mapNoFiles = (repo: string) => `${repo} is there, and has none of the files we read.`
export const MAP_NO_FILES_NOTE = 'We read .mcp.json, .cursor/mcp.json, .vscode/mcp.json, package.json, requirements.txt and pyproject.toml.'
export const mapNoTools = (files: readonly string[]) => `Its ${files.length === 1 ? files[0] : `${files.length} files`} ${files.length === 1 ? 'names' : 'name'} no tools.`
export const MAP_PACKAGE_NO_TOOLS = 'It lists no tools.'
export const mapUnread = (host: 'github' | 'npm' | 'pypi' | null) => `${host ? `${MAP_HOST[host]} did not answer` : 'We couldn’t read it'} right now, so there is nothing to draw. This does not mean it runs on nothing.`
export const MAP_SLOW = 'GitHub asks us to slow down. Try again in a few minutes.'
export const MAP_BUSY = 'That was many addresses in one minute. Wait a minute and try again.'
export const MAP_RETRY = 'Try again'
export const MAP_NOTHING = 'That is no address, and no agent on our list has this name or id.'
/** Etap 17: a bare name ("react") can be a package on npm or a project on PyPI. Two links; nothing is asked of a registry until one is chosen. */
export const PACKAGE_READINGS = {
  line: (name: string) => `“${name}” is a name, not an address. If you mean a package, which one?`,
  host: { npm: 'On npm', pypi: 'On PyPI' },
  note: 'Nothing is looked up until you choose one.',
} as const
export const MAP_NOTHING_HINT = 'Try a repo like github.com/owner/repo, a package like npmjs.com/package/name, or paste a config below.'
export const MAP_ALONE = 'What it runs on is not public, so it stands alone here. Know its repo? Enter that.'
export const mapAloneRepo = (address: string) => `What it runs on is not public, so it stands alone here. Its repo is ${address}.`
export const MAP_SHOW_REPO = 'Show what its repo runs on'
export const MAP_CHOOSE = 'More than one agent fits. Which one?'
export const MAP_PERSON = 'A person, not a tool. Their public record lists what they said about agents and tools.'
export const MAP_PERSON_LINK = 'Open their public record'
export const MAP_WHOLE_UNREAD = 'Couldn’t read the list right now, so the whole map can’t be drawn. This does not mean it is empty.'

/** The rows under the picture (Etap 18): everything the first screen no longer says, one tap away. */
export const MAP_ROW = {
  read: 'What was read',
  legend: 'What the picture means',
  examples: 'See an example',
  part: 'a part was not read',
} as const
/** The legend in one line, only of what is in this picture; the whole sentences stand in the row "What was read". */
export const MAP_LEGEND_SHORT = {
  lit: 'Spoken about', dark: 'Not yet', unread: 'Not read', together: 'Same person', family: 'Go together', back: 'You came from', line: 'Both run on it', dot: 'Only one does', warned: 'A warning',
} as const
export const MAP_LEGEND_WARNED = 'A small amber mark: its registry warns about it.'
// Under the picture.
export const MAP_LEGEND = [
  { id: 'lit', text: 'Lit: somebody has said if it works.' },
  { id: 'dark', text: 'Dark: nobody has yet.' },
] as const
/** Under the picture when it has such a line. Gold is this and nothing else (`MAP_LINES`, lib/map-icons.ts). */
export const MAP_LEGEND_TOGETHER = 'A gold line between two tools: the same person said both worked.'
/** Under the picture when it has a family (lib/map-families.ts). */
export const MAP_LEGEND_FAMILY = 'A short line, side by side: they go together, by what npm says.'
/** In the panel: what npm says it goes with. */
export const mapGoesWith = (names: readonly string[]) => `Goes with ${names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`} (npm).`
export const MAP_LEGEND_UNREAD = 'A dashed edge: we couldn’t read who has spoken.'
export const MAP_PICTURE_FAILED = 'Couldn’t draw the picture. The list below has every tool.'
export const MAP_YOUR_AGENT = 'Your agent'
export const mapShowAll = (n: number) => `Show all ${n}`
export const mapListHeading = (n: number) => (n === 1 ? 'The tool' : `All ${n} tools`)
export const MAP_PEOPLE_UNREAD = 'Couldn’t read who has spoken'

// The panel.
/** Under the picture, over its legend: the question about the tool that has the ring, whichever it is (2026-12-30). */
export const mapAsk = (name: string) => `Used ${name}? Did it work?`
export const MAP_ASK_OTHER = 'Or tap another tool.'
/** The one with the ring can be opened in place (2026-12-30). */
export const MAP_ASK_OPEN = 'Tap it again to see what it runs on, or tap another tool.'
/** The whole map, before a tap: it is nobody's repo, so no tool is put forward. */
export const MAP_ASK_WHOLE = 'Tap a tool you’ve used.'
export const MAP_USED_IT = 'Used it? Say if it worked.'
export const MAP_SAY = { trust: 'Trust: it worked', against: 'Against: it didn’t' } as const
/** On a phone the panel shows the side chosen under the picture, and this changes it to the other one. */
export const MAP_SAY_CHANGE = { trust: 'Change to Against', against: 'Change to Trust' } as const
export const MAP_FOR_WHAT = 'For what?'
export const MAP_CHOOSE_CONTEXT = 'Choose a trust context'
export const MAP_STATEMENT = 'What goes on Intuition, under your name:'
export const MAP_STATEMENT_WORD = 'is skilled in'
export const MAP_STATEMENT_SIDE = { trust: 'You say it worked for you.', against: 'You say it didn’t work for you.' } as const
export const MAP_SAY_IT = 'Say it'
export const MAP_LOOKING_UP = 'Looking it up…'
export const MAP_TOOL_MISSING = 'There is nothing public at this address, so nothing can be said about it.'
export const MAP_TOOL_UNREAD = 'Couldn’t look this address up right now, so nothing can be signed.'
export const MAP_OPEN_CARD = 'Its card'
export const MAP_RUNS_ON = 'What it runs on'
export const mapNext = (name: string) => `Next: ${name}`

/** The map opens from the inside (2026-12-30): the way to the open one, and what is said when one does not open. */
export const MAP_OPEN = {
  way: 'The way to this map',
  legend: 'An amber ring: where you came from. A tap goes back.',
  whole: 'The whole map',
  notPublic: 'What it runs on is not public.',
  unread: 'Couldn’t read what it runs on right now.',
} as const
export const mapOpenReading = (name: string) => `Reading what ${name} runs on…`
export const mapOpenNothing = (name: string) => `${name} runs on nothing else.`
export const mapOpenPassed = (name: string) => `${name} is already on the way to this map.`
export const mapOpenPair = (a: string, b: string) => `${a} and ${b}`

/**
 * The paste box's promise, sentence by sentence. The box prints them (`MAP_PASTE.privacy`, `.ticked`,
 * `mapPasteWhere`) and /how's "What do you read from my repo?" is made of the same ones, so the two
 * cannot say different things (`how-page.test.ts` holds both to these).
 */
export const MAP_PASTE_SAYS = {
  // Etap 17: nothing is sent when the text is read; the person then sees every address and decides.
  read: 'Reading it here, in this browser, sends nothing. Each address found gets a tick.',
  ticked: 'Only the addresses you see ticked here leave the page.',
  never: 'Keys, headers and the rest of the text are never sent. The box is cleared after reading.',
  // Run B: a registry's warnings can only be read by asking it, by name. `whereOurs` is run A's sentence, for the rule switched back (lib/paste-rule.ts).
  where: 'They go to AgentScore, which reads who spoke about them. It asks npm, PyPI, GitHub and OSV about each.',
  whereOurs: 'They go to AgentScore, to look up who has spoken about them. One that is not on our list is not passed on to npm, PyPI or GitHub.',
} as const
/**
 * Where a ticked address goes. The rule is handed in (`PASTED_ASKS_REGISTRIES` in `paste-rule.ts`): the box and /how
 * pass the same switch, and this file imports no map or registry module (the rules that count read this copy).
 */
export const mapPasteWhere = (asks: boolean): string => (asks ? MAP_PASTE_SAYS.where : MAP_PASTE_SAYS.whereOurs)

// The second way in.
export const MAP_PASTE = {
  heading: 'Private repo, or an agent on your computer?',
  what: 'Paste the config your agent already has: .mcp.json, claude_desktop_config.json or Cursor’s mcp.json.',
  /** Run 2: its own line, with three addresses that exist. */
  list: 'A list of addresses works too, one a line or in a sentence. A list of public tools can get a link to send:',
  examples: ['github.com/anthropics/skills?skill=pdf', 'npmjs.com/package/@modelcontextprotocol/sdk', 'pypi.org/project/mcp'],
  // Etap 17: the promise says what is true (`MAP_PASTE_SAYS`).
  privacy: `${MAP_PASTE_SAYS.read} ${MAP_PASTE_SAYS.ticked} ${MAP_PASTE_SAYS.never}`,
  label: 'Your config',
  placeholder: '{ "mcpServers": { "playwright": { "command": "npx", "args": ["@playwright/mcp@latest"] } } }',
  button: 'Read it here',
  nothing: 'No tools found in that text, and the box has been cleared. Paste the whole file, or one address per line.',
  own: (n: number) => `Only your own code found in that text (${n}), and nothing with a public address. The box has been cleared.`,
  web: (n: number) => `${n === 1 ? '1 server comes' : `${n} servers come`} from a URL. No registry stands behind ${n === 1 ? 'it' : 'them'}, so there is nothing to look up.`,
  /** Etap 20 A2: what was not read in full is never silent. The server's name is the person's own text: it is shown here and sent nowhere. */
  notRead: 'This runs something we could not read. Not checked.',
  aLine: 'A line in your text',
  ownServers: (n: number) => `${n === 1 ? '1 server runs' : `${n} servers run`} from your own computer. Not checked.`,
  beside: (n: number) => `${n === 1 ? '1 package' : `${n} packages`} in that file ${n === 1 ? 'is' : 'are'} its own, dev or optional. Not checked.`,
  noAddress: 'Nothing with a public address found in that text. The box has been cleared.',
  found: (n: number) => `${n === 1 ? '1 address' : `${n} addresses`} found in your text. Nothing has left this page yet.`,
  ticked: MAP_PASTE_SAYS.ticked,
  where: MAP_PASTE_SAYS.where,
  whereOurs: MAP_PASTE_SAYS.whereOurs,
  repo: 'That is a repo’s address. Looking it up reads its public files on GitHub.',
  in: { mcp: 'a server in the config', package: 'a package', list: 'an address in the text' },
  /** A package that belongs to a listed tool: its own page is sent with the tool's address, to ask its registry about it. */
  via: (page: string) => `named as ${page}`,
  look: 'Look these up',
  forget: 'Forget them',
  none: 'Tick at least one address to look up.',
  tooMany: (max: number, ticked: number) => `At most ${max} at a time, and ${ticked} are ticked. Untick some; nothing was sent.`,
  unread: 'Couldn’t look them up right now. Nothing else was sent. Try again in a minute.',
  left: (n: number) => `${n === 1 ? '1 address you unticked was' : `${n} addresses you unticked were`} not sent, and ${n === 1 ? 'is' : 'are'} not drawn.`,
} as const
/** A pasted address that is not on our list: no registry was asked what it is, which is not the same as "no category". */
export const MAP_NOT_ASKED = 'Not looked up in a registry'
/** Before a statement about such an address: nothing is asked of anyone until the person presses the button. */
export const MAP_ASK_FIRST = {
  line: 'This address came from your text and is not on our list, so nothing has been asked about it. Before you can say something, it is looked up: our indexer is asked for its atom, and its registry whether it exists.',
  button: 'Look it up',
} as const

// The ways to it.
export const NAV_MAP = 'The map'
/** The home page's first screen (run 1d). The sentences over the map come from the read: the second is `mapHeadingEnd`. */
export const HOME_MAP = {
  field: 'Repo, package or server address', button: 'Show the map', buttonShort: 'Show', chips: 'Another agent’s map',
  picture: (name: string) => `What ${name} runs on. Each tool opens on the map.`,
  /** Etap 17: the number is never bare. Which part of the repo it counts, and the way to the line that says what was read. */
  counted: (all: boolean) => (all ? 'Counts its packages.' : 'Counts its main folder.'), whatWasRead: 'What was read',
} as const
/** In three parts: the number is drawn in the accent. */
export const homeMapRuns = (name: string, n: number) => ({ before: `${name} runs on `, number: mapToolsCount(n), after: '.' })
export const homeMapUnread = (name: string) => `Couldn’t read what ${name} runs on right now.`
export const CHECK_MAP_LINK = 'See what it runs on, on the map'
export const mapShareTitle = (name: string) => `What ${name} runs on`
export const mapRunsOn = (tools: string) => `runs on ${tools}`
export const MAP_IMAGE_UNREAD = 'Couldn’t read what it runs on right now.'
export const MAP_IMAGE_PERSON = 'A person, not a tool.'
export const MAP_IMAGE_ALT = 'The map: one repo in the middle, the tools it runs on around it'

// ─── What we share (Etap 16, run 2): two repos, and the tools both run on ────
export const MAP_SHARE = {
  label: 'The other repo or package',
  placeholder: 'github.com/their/repo',
  button: 'Compare',
  /** Nothing typed yet, and only one side typed. */
  first: 'What do two repos share?',
  firstLine: 'Enter one repo or package above, then the other one here.',
  which: 'Which other repo?',
  whichLine: 'A GitHub repo, or an npm or PyPI package: anything whose tools can be read.',
  same: 'That is the same address twice.',
  sameLine: 'Enter a different one to compare.',
  both: 'Both run on it.',
  noFiles: 'it is there, and has none of the files we read.',
  copy: 'Copy a message for the other side',
  copyLink: 'Copy the link',
  copied: 'Copied',
  copyRefused: 'Copy was refused here. Select the text instead.',
  message: 'A message for the other side',
} as const
export const mapShareReading = (a: string, b: string) => `What do ${a} and ${b} share?`
/** Under the picture of two: what its lines and its small dots mean. */
export const MAP_LEGEND_SHARE = [
  { id: 'lit', text: 'Lit: somebody has said if it works.' },
  { id: 'dark', text: 'Dark: nobody has yet.' },
  { id: 'line', text: 'Two lines: both run on it.' },
  { id: 'dot', text: 'A small dot: only one of them runs on it.' },
] as const
export const mapShareHeading = (a: string, b: string, n: number) => (n === 0 ? `${a} and ${b} share no tool that can be read.` : `${a} and ${b} share ${mapToolsCount(n)}.`)
/** Only one of the two can be read: what the other runs on is not public, or it is a person. */
export const mapShareNotReadable = (name: string) => `What ${name} runs on can’t be read, so there is nothing to compare. A repo or a package can be compared.`
/** Each side's number with where it was read: two sources are never merged. */
export const mapShareSide = (name: string, source: string) => `${name}: ${source}`
export const mapShareDrawn = (drawn: number, all: number) => `${drawn} of the ${all} are in the picture, all are in the list.`
export const mapShareOwn = (a: string, na: number, b: string, nb: number) => `Not shared: ${na} of ${a}’s and ${nb} of ${b}’s. The small dots are some of them.`
export const mapSharedList = (n: number) => (n === 1 ? 'The tool both run on' : `All ${n} tools both run on`)
export const mapOnlyList = (name: string, n: number) => `Only ${name} (${n})`
/** Both names, the number, the first five tools, one question. It claims nothing about the other project. */
export const mapShareMessage = (a: string, b: string, names: readonly string[]) => {
  const n = names.length
  return `${a} and ${b} run on ${n === 1 ? 'the same tool' : `the same ${n} tools`}: ${names.slice(0, 5).join(', ')}${n > 5 ? ` and ${n - 5} more` : ''}. ${n === 1 ? 'Did it work for you, and for what?' : 'Which of them worked for you, and for what?'}`
}
export const mapShareTitleOf = (a: string, b: string) => `What ${a} and ${b} share`
export const mapShareImage = (n: number) => (n === 0 ? 'share no tool that can be read' : `share ${mapToolsCount(n)}`)

// ─── Sharing a map (2026-12-30) ──────────────────────────────────────────────
/**
 * The sentence a person posts with a map: a fact read from the map, and one question. Never "my", no
 * praise, no "@" and no hashtag: a scoped package loses its first "@" here, because on X that would
 * call somebody. `said` = how many of those `n` tools worked for somebody, and how many did not; null =
 * who spoke could not be read, and then nothing is said about people. A name too long for the sentence
 * is left out whole, never cut. The person can change every word before it is posted.
 */
export const MAP_POST_MAX = 200
export interface MapPostSaid { worked: number; didnt: number }
const postName = (name: string) => name.replace(/@/g, '')
const fits = (whole: string, without: string) => (whole.length <= MAP_POST_MAX ? whole : without)
export const mapPostYours = (name: string, n: number, said: MapPostSaid | null) => {
  const one = n === 1
  const end = !said ? 'What does yours run on?'
    : said.worked + said.didnt === 0 ? `Nobody has said if ${one ? 'it works. Used it?' : 'they work. Used one?'}`
    : `${said.didnt === 0 ? `${said.worked} worked for someone.` : said.worked === 0 ? `${said.didnt} didn’t work for someone.` : `${said.worked} worked for someone, ${said.didnt} didn’t.`} What does yours run on?`
  return fits(`${postName(name)} runs on ${mapToolsCount(n)}. ${end}`, `${mapToolsCount(n)} on one map. ${end}`)
}
export const mapPostShare = (a: string, b: string, n: number) => fits(
  `${postName(a)} and ${postName(b)} ${n === 0 ? 'share no tool that can be read' : n === 1 ? 'run on one tool in common' : `run on the same ${n} tools`}.`,
  n === 0 ? 'Two projects that share no tool that can be read.' : n === 1 ? 'Two projects with one tool in common.' : `Two projects that run on the same ${n} tools.`,
)
export const mapPostList = (n: number) => `${mapToolsCount(n)} on one map.`
export const MAP_POST = {
  button: 'Share',
  /** The last step after a person's own Trust or Against from a map: it says nothing about the side they took. */
  litUp: 'Share the map it lit up',
  drawing: 'Drawing the picture…', ready: 'The picture is ready. Share it',
  /** The menu. */
  text: 'Change it as you like. The link goes with it.', textLabel: 'What you say',
  x: 'Post on X', telegram: 'Telegram', discord: 'Copy for Discord', link: 'Copy the link', picture: 'Save the picture',
  copied: 'Copied', copyRefused: 'Copy was refused here. Select the text instead.', close: 'Close',
} as const

// ─── The map in a README (run 2) ─────────────────────────────────────────────
export const MAP_README = {
  heading: 'Put it in your README',
  what: 'One line, and everyone who opens the repo on GitHub sees this. It lights up as people say what worked.',
  copy: 'Copy the line',
  copied: 'Copied',
  copyRefused: 'Copy was refused here. Select the line instead.',
} as const
export const mapReadmeAlt = (name: string) => `What ${name} runs on`

// ─── A list of tools as a map (run 2) ────────────────────────────────────────
/** The heading is ours: no word a person wrote is ever on a list's page. */
export const mapListTitle = (n: number) => (n === 1 ? '1 tool on one map' : `${n} tools on one map`)
export const MAP_LIST = {
  notVerdict: 'A list is not a verdict. Anyone can make one.',
  order: 'Under the picture they stand in the order the list gives them.',
  reading: 'these tools',
  unread: 'Couldn’t look these tools up right now, so there is nothing to draw. This does not mean nobody has spoken about them.',
  none: 'This link names no tool a list can hold: a public GitHub repo, an npm or PyPI package, or a skill.',
  // After a paste.
  offer: 'Get a link to this list',
  goes: 'Exactly these addresses go into the link, in this order:',
  anyone: 'Anyone with the link sees these addresses.',
  make: 'Make the link',
  cancel: 'Not now',
  noOther: 'A link is only for public GitHub repos, npm and PyPI packages and skills. This text also names something else, so it gets no link.',
  copyLink: 'Copy the link',
  copied: 'Copied',
  copyRefused: 'Copy was refused here. Copy it from the address bar instead.',
} as const
export const mapListMany = (max: number) => `A list holds at most ${max} tools, so this link is not drawn.`
export const mapListTooMany = (n: number, max: number) => `A link holds at most ${max} tools. This text names ${n}, so it gets no link.`
export const mapListLeft = (n: number) => `${n === 1 ? '1 entry of this link is' : `${n} entries of this link are`} not an address a list can hold, so ${n === 1 ? 'it was' : 'they were'} left out.`
export const mapListImage = (n: number, lit: number | null) => mapHeadingEnd(n, lit)

// Several addresses typed into /check.
export const CHECK_SEVERAL = { line: (n: number) => `That is ${n} addresses. A card is for one tool.`, link: 'See them on one map' } as const
