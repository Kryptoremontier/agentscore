/**
 * STAND-IN DATA for the harness (Etap 11). Harness only: this file is loaded by the harness server's
 * preload (indexer-pace-server.cjs) when SHOTS_STAND_IN=1, and by nothing in the app.
 *
 * On 2026-12-09 nobody on testnet holds an Against position on any statement AgentScore reads
 * (0 position rows on the counter-triples, ever). A card with people on both sides, a Disputed card
 * and the gate's answer about a Disputed item therefore cannot be shot from live data. This module
 * answers, in the harness server's reads of the indexer, for TWO ITEMS THAT DO NOT EXIST ON CHAIN:
 *
 *   github.com/agentscore-harness/stand-in-both-sides   three people trust it (one for 2 days), one is
 *                                                       against it, one wallet is on both sides
 *   github.com/agentscore-harness/stand-in-disputed     three people trust it, two are against it
 *
 * No real tool is given people it does not have: the two addresses name nothing, and say so. Every
 * wallet below is an address with no key.
 *
 * What is derived and what is not:
 *   - the atoms are `itemOfAddress(address)` (lib/item-address.ts): the ids and URIs below are that
 *     function's answers, and a unit test compares them (against-standin.test.ts);
 *   - the statement ids are the contract's own answers for those atoms (`calculateTripleId`,
 *     `getCounterIdFromTripleId`, testnet 13579, block 9,717,279); neither atom nor statement was created;
 *   - every position is one 0.04 tTRUST deposit: 0.0396 kept in the vault and 38144961882877530 shares
 *     for the first person on a side, as the first-Against simulation measured (block 9,715,699,
 *     `eth_simulateV1`, nothing sent). Later people's shares are not simulated: the reader only asks
 *     whether they are more than zero. The dates are relative to the run.
 *
 * Only reads that are about one of the two items and nothing else are answered here (its atom by id,
 * its statements by subject, the positions, deposits and redemptions on its two vaults), and those
 * are answered whole: the indexer has nothing on ids that do not exist, so it is not asked. The
 * lists, the stats and every other item read the indexer as it is, so the two items appear nowhere
 * but at their own address.
 */

const AI_CODING = '0x0caa623ae3f31ffaa9bf4e27acd1c25d1f7fe3a141145fd77c82cd21b4f59226'
const DAY = 86_400_000
const PUT_IN_WEI = '39600000000000000'
const FIRST_SHARES = '38144961882877530'
const LATER_SHARES = '35614569628350191'

// Addresses with no key. "On both sides" is the same wallet on the statement and on its counter-statement.
const P = (n) => `0x00000000000000000000000000000000A11cE1${String(n).padStart(2, '0')}`
const Q = (n) => `0x00000000000000000000000000000000A6A1257${n}`
const BOTH = '0x00000000000000000000000000000000B07051de'

/**
 * side: 'trust' = the statement's vault, 'against' = its counter-statement's. `days` = how long ago they came.
 * `putIn` (Etap 12): tTRUST put in, wei; default one 0.04 deposit (0.0396 kept).
 */
const person = (wallet, side, curve, days, putIn = PUT_IN_WEI) => ({ wallet, side, curve, days, putIn })

/**
 * Etap 12, the two honest warnings (lib/honest-warnings.ts). Testnet has no real case on 2026-12-09:
 * no side of any statement AgentScore reads has two people, and no curve-2 price we read is below its
 * peak. So the Disputed stand-in also carries both: one wallet put in 0.2 tTRUST on the Trust side
 * (72% of it, with two others), and that side's curve-2 share price is 12% below its peak.
 */
const ONE_WALLET_PUT_IN = '200000000000000000'
const PRICE = { flat: { peak: '1000000000000000000', last: '1000000000000000000' }, belowPeak: { peak: '1100000000000000000', last: '968000000000000000' } }

const ITEMS = [
  {
    key: 'bothSides',
    address: 'github.com/agentscore-harness/stand-in-both-sides',
    atomId: '0x114b36045dbd5c4ce67b3ebc950e9c1caa74650f5ce52cb42fa066d7eff2a636',
    atomUri: 'ipfs://bafkreigewizv6zgxw34l7bsnw37bwqthdhtogj6dohf3oh5nohbhslh6zm',
    triple: '0xd6ba2a37deb2b99ab0662aa7cfb69abfa37fab5c607af3b35a9f2d45b5bb4e34',
    counter: '0x05931407d2309a9b86fbdb269a47268f48889ecafd0c16b27534b554d75177d3',
    people: [
      person(P(1), 'trust', 1, 40), person(P(2), 'trust', 2, 12), person(P(3), 'trust', 2, 2),
      person(Q(1), 'against', 2, 9),
      person(BOTH, 'trust', 1, 20), person(BOTH, 'against', 2, 3),
    ],
  },
  {
    key: 'disputed',
    address: 'github.com/agentscore-harness/stand-in-disputed',
    atomId: '0xe699cbbb27bbf06a9195cbd8592bba39d04d1504288d6a5a89febc83da4951bf',
    atomUri: 'ipfs://bafkreiaeefdof4xdd4kjj2u32humcbcray2e42rz3p5jytskya3sdp4iwu',
    triple: '0x0bce4b3c0f632b29713f6f1c3da4a4f1acf1b7a87bb90c2f948482d1490ca7d5',
    counter: '0x6d991cf65852df491127bd8f6fea8060e15d80062846469c2a5c5a421437bde4',
    people: [
      person(P(1), 'trust', 1, 40, ONE_WALLET_PUT_IN), person(P(2), 'trust', 2, 12), person(P(4), 'trust', 2, 10),
      person(Q(1), 'against', 2, 9), person(Q(2), 'against', 2, 8),
    ],
    price: { trust: PRICE.belowPeak, against: PRICE.flat },
  },
]

const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase()
const vaultOf = (item, p) => (p.side === 'trust' ? item.triple : item.counter)

function rowsOf(item, now) {
  const first = { trust: true, against: true }
  return item.people.map((p, i) => {
    const shares = first[p.side] ? FIRST_SHARES : LATER_SHARES
    first[p.side] = false
    const at = new Date(now - p.days * DAY).toISOString()
    const vault = vaultOf(item, p)
    return {
      position: {
        id: `${vault}-${p.curve}-${p.wallet.toLowerCase()}-stand-in`, term_id: vault, account_id: p.wallet, shares,
        curve_id: String(p.curve), total_deposit_assets_after_total_fees: p.putIn, total_redeem_assets_for_receiver: '0',
        created_at: at, updated_at: at, account: { label: p.wallet },
      },
      deposit: {
        id: `stand-in-${item.key}-${i}`, term_id: vault, curve_id: String(p.curve), receiver_id: p.wallet, shares,
        created_at: at, block_number: '9715699', log_index: i,
      },
    }
  })
}

const atomRow = (item, now) => ({ term_id: item.atomId, label: item.address, type: 'Thing', data: item.atomUri, created_at: new Date(now - 41 * DAY).toISOString() })
const tripleRow = (item) => ({ term_id: item.triple, counter_term_id: item.counter, subject: { term_id: item.atomId, label: item.address }, object: { term_id: AI_CODING } })

/** Etap 12: the item's statement with each side's curve-2 price history (lib/honest-warnings-data.ts StatementPriceHistory). */
const priceSide = (p) => ({ peak: { aggregate: { max: { share_price: p.peak } } }, last: [{ share_price: p.last }] })
const priceRow = (item) => {
  const price = item.price || { trust: PRICE.flat, against: PRICE.flat }
  return { term_id: item.triple, counter_term_id: item.counter, object_id: AI_CODING, term: priceSide(price.trust), counter_term: priceSide(price.against) }
}

function opOf(body) {
  return /^\s*query\s+(\w+)/.exec(String((body && body.query) || ''))?.[1] ?? ''
}

/**
 * The stand-in items a request is about, when it is about nothing else; [] = the request goes to the
 * indexer as it is. A list's read names many subjects, or other vaults beside ours: never touched.
 */
function named(body) {
  const op = opOf(body)
  const v = (body && body.variables) || {}
  if (op === 'ItemAtoms' || op === 'ItemAtomById') return ITEMS.filter((it) => same(v.id, it.atomId))
  if (op === 'StatementPriceHistory') return ITEMS.filter((it) => same(v.subject, it.atomId))
  // One subject only: the card's and the gate's own read.
  if (op === 'GetAttestationTriples' || op === 'GetAttestationTripleCount') {
    return Array.isArray(v.subjects) && v.subjects.length === 1 ? ITEMS.filter((it) => same(v.subjects[0], it.atomId)) : []
  }
  if (/^Vault(Positions|Deposits|Redemptions)(Count)?$/.test(op)) {
    const ids = Array.isArray(v.vaultIds) ? v.vaultIds : []
    const ours = (id) => ITEMS.some((it) => same(id, it.triple) || same(id, it.counter))
    if (ids.length === 0 || !ids.every(ours)) return []
    return ITEMS.filter((it) => ids.some((id) => same(id, it.triple) || same(id, it.counter)))
  }
  return []
}

const TABLES = ['atoms', 'triples', 'positions', 'deposits', 'redemptions']

/** What the indexer answers about ids it has never seen: no rows, a count of 0, for each table the document asks. */
function nothing(query) {
  const data = {}
  for (const table of TABLES) {
    if (new RegExp(`\\b${table}\\s*\\(`).test(query)) data[table] = []
    if (new RegExp(`\\b${table}_aggregate\\s*\\(`).test(query)) data[`${table}_aggregate`] = { aggregate: { count: 0 } }
  }
  return data
}

function add(data, table, rows, firstPage) {
  if (firstPage && Array.isArray(data[table])) data[table] = [...data[table], ...rows]
  const agg = data[`${table}_aggregate`] && data[`${table}_aggregate`].aggregate
  if (agg) agg.count += rows.length
}

/**
 * The whole answer to a read that is only about a stand-in item, or null for every other read.
 * Neither atom nor statement exists, so the indexer has nothing on them: the answer is "nothing"
 * plus the stand-in rows, and the indexer is not asked (no request, no turn in the run's queue).
 */
function answer(body, now = Date.now()) {
  const items = named(body)
  if (!items.length) return null
  const op = opOf(body)
  const v = body.variables || {}
  const firstPage = (v.offset ?? 0) === 0
  const data = nothing(String(body.query))
  for (const item of items) {
    if (op === 'ItemAtoms' || op === 'ItemAtomById') add(data, 'atoms', [atomRow(item, now)], true)
    else if (op === 'StatementPriceHistory') data.triples = [priceRow(item)]
    else if (op.startsWith('GetAttestationTriple')) add(data, 'triples', [tripleRow(item)], firstPage)
    else if (op.startsWith('VaultRedemptions')) continue // nobody has left: no rows
    else {
      const asked = (row) => v.vaultIds.some((id) => same(id, row.term_id))
      const rows = rowsOf(item, now)
      if (op.startsWith('VaultPositions')) add(data, 'positions', rows.map((r) => r.position).filter(asked), firstPage)
      else add(data, 'deposits', rows.map((r) => r.deposit).filter(asked), firstPage)
    }
  }
  return { data }
}

module.exports = { ITEMS, AI_CODING, PUT_IN_WEI, BOTH_SIDES_WALLET: BOTH, named, answer, rowsOf }
