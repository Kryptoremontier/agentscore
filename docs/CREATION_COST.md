# Who pays to create a tool's atom and its first statement

Design note (Etap 14g). Nothing here is built. It answers one question for the owner: the contract
charges a one-time cost when a tool is first put on Intuition and when the first statement about it
is made; who should pay it?

Every number below was read from the contract or simulated on 2026-12-16 (testnet 13579, block
9,988,823 to 9,989,008; `npm run simulate:costs`, `scripts/simulate-first-against.ts`). Nothing was
signed or sent. The numbers are the contract's settings on that day: its admin can change them, and
the app reads them each time (`getContractMinimums`, `src/lib/intuition.ts`).

## What the contract charges today

| | tTRUST |
|---|---|
| Creating an atom (a tool's own entry) | 0.100000000001 |
| Creating a triple (a statement: tool, is skilled in, trust context) | 0.100000000002 |
| Minimum deposit | 0.01 |
| FeeProxy fee, on everything sent through it | 0 fixed + 2.5% |

Until 2026-12-15 23:42 UTC testnet charged 0.001 for each creation and took deposits from 0.001.
Mainnet (chain 1155, block 12,570,152, read the same day) answers the same three values as testnet
does now: 0.01, 0.100000000001, 0.100000000002. Testnet was brought in line with mainnet, so this is
the cost to plan for, not a testnet accident.

Through the FeeProxy one creation is 0.1 tTRUST: the FeeProxy takes its 2.5% on what is deposited, never
on a creation cost (`getTotalCreationCost`). Until Etap 14i the app sent 0.1025 for it; the 0.0025 did
not reach the fee recipient, it stayed in the proxy (see "What the app sent before Etap 14i" below).

## What a person pays today (option A in practice)

A default Trust or Against is 0.04 tTRUST.

| | signatures | leaves the wallet | of it, creation |
|---|---|---|---|
| The statement exists | 1 | 0.041 | 0 |
| First in a trust context (the tool has an atom) | 1 for Trust, 2 for Against | 0.141 | 0.1 (71%) |
| First on a new tool (atom and statement) | 2 for Trust, 3 for Against | 0.241 | 0.2 (83%) |

(Since Etap 14i, `npm run simulate:costs` on 2026-12-16, block 10,006,887. Before it the app sent 0.1435 and 0.246.)

The first person pays six times what the second person pays, and the second person pays nothing for
creation. The dialog now says so in one sentence when creation is most of the total.

## Where the 44 seeds stand

- 25 of the 44 seed tools already have their atom on testnet (ARP created them, the same atom by the
  shared recipe). 19 do not.
- 1 statement exists among the 528 possible (44 tools, 12 trust contexts): the ARP repository for
  AI / Coding.
- 10 of the 12 trust contexts have their atom on testnet. Energy and Safety / Identity do not; the
  first person to choose one of those also pays for that atom (0.1 and the minimum deposit on it,
  0.11275 with the fee).

## The options

### A. The first person pays, as today

- Cost to the owner for the 44 seeds: 0.
- The first person then pays: 0.241 on the 19 seeds without an atom, 0.141 on the 25 with one, and
  0.041 only where somebody was already first in that trust context.
- Can the creator count as a person? The creator is the first person, and they count because of the
  0.04 they put behind their own statement, exactly as intended. Nobody else is involved.
- For: no wallet of ours touches anything; every tool on Intuition is there because a person spoke.
  Against: the price of being first is a wall in front of the North Star. A builder who sends a link
  to three people is asking the first of them for 0.241 instead of 0.041.

### B. The owner creates the seed atoms ahead of time, with nothing deposited

- Cost to the owner: 19 missing atoms, 1.900000000019 tTRUST through the FeeProxy, in one signature.
  For all 44, if none existed: 4.400000000044. (Corrected in Etap 14h: the first version of this note said
  1.9475, with the FeeProxy's 2.5% on top. The FeeProxy's own `getTotalCreationCost` takes its
  percentage on deposits only, and here nothing is deposited: the simulation accepts exactly
  0.100000000001 per atom and reverts one wei below.)
- The first person then pays 0.141 on every seed, in one signature for Trust (two for Against),
  and no document has to be pinned at the moment they speak, so a pin service that is down no longer
  stops a first statement on the list.
- Can the creator count as a person? No, and it was simulated: an atom and a statement created with
  nothing deposited leave the creator with 0 shares on the atom, on the statement and on its
  counter-statement, on both curves. A person is a wallet with live shares on a statement, so the
  creator is not one, is not shown as the registrant ("by" is the first position on the atom's own
  vault, and there is none), and adds nothing to backing. The rule to hold: the creation carries no
  deposit at all. A creation with a deposit on an atom would show the owner as its backer and its
  registrant; that must not happen either.
- For: cheap, one batch or two, removes the extra signature and the pin step for the whole list.
  Against: the statement's own cost stays with the first person in each trust context.

### C. The owner creates atoms and every statement for the seeds ahead of time

- Cost to the owner: the 19 atoms, the 2 missing context atoms, and 527 statements (44 tools times
  12 contexts, less the one that exists): about 56.2 tTRUST through the FeeProxy (about 54.8 after
  the fee comes back). On mainnet that is real TRUST. Each trust context added later costs another
  4.51 for the seeds, and each seed added costs 1.33.
- The first person then pays 0.041, always, in one signature, on either side.
- Can the creator count as a person? No, on the same condition: nothing deposited, so 0 shares on
  every statement (simulated). This is the option where a mistake would hurt: a creation with the
  minimum deposit on it (0.01, which is exactly the dust floor's deposit) would make the owner a
  person on 527 statements after seven days. A script for it must refuse any creation whose value is
  not the creation cost alone, and read the creator's shares back as 0.
- For: being first costs what being second costs. Against: ten times the cost of B, for statements
  most of which nobody will ever use; 527 empty statements written by us onto a graph that ARP and
  others read; and it covers the seed list only.

### D. One statement per seed, in the context we would guess

Listed to rule it out. It costs about 6.4 tTRUST, and it has us choosing a trust context for a tool
before any person has. The owner already decided that no context is ever chosen for the person
(Etap 14e). A guessed context is cheaper to say Trust in than the one the person means, which is a
nudge with money behind it.

### E. AgentScore pays at the moment the first person speaks

Listed to rule it out. It needs a key on our server that signs creations on request. The app holds
no key and signs nothing, and anyone could make that wallet pay by typing addresses.

## What none of these covers

A tool that is not on the seed list is created by the first person who speaks about it, whatever is
chosen here: 0.241 tTRUST. Only option E would change that. The dialog says what is paid once.

## Recommendation

Built in Etap 14h as `/admin/setup`, "Create the missing seed atoms": it lists the missing atoms, pins each
document, checks each URI, simulates the call and waits for the owner's signature. Nothing was sent by the run.

**B: the owner creates the 19 missing seed atoms, with nothing deposited, and statements stay with
the first person.**

- It is the cheapest step that removes a whole signature, the pin step and 0.1 tTRUST from the
  first Trust on any listed tool, for about 1.9 tTRUST once.
- An atom is a fact about the tool (its address). A statement is something a person says. Creating
  atoms ahead of time puts the list on Intuition; creating statements ahead of time would put our
  guess about what people will say there. B keeps that line.
- The creator's wallet cannot count as a person, be shown as a registrant or add backing, because it
  holds no shares anywhere. That is a property read from the contract, not a rule we would have to
  add to the tier.
- It leaves 0.141 for the first person in a trust context. If that still proves to be the wall,
  C can be done later for the contexts people really use, one context at a time, with the numbers
  from the list rather than a guess.

To build B later (not part of this note): a script in the style of `scripts/fee-calldata.ts` that
pins each document, compares the URI with the derived one, prints the `createAtoms` calldata with
every deposit at zero, simulates it and reads the creator's shares back as 0; the owner signs it
from a wallet of their choice. One line in the unit tests pins that the printed value is the atom
cost and nothing more.

## What the new minimum touches

- The default amount (0.04 tTRUST) is above the minimum deposit (0.01). Nothing to change.
- The dust floor is a deposit of 0.01 tTRUST, and the contract's minimum deposit is now also 0.01.
  So a new deposit can no longer be under the dust floor: for new statements the floor decides
  nothing, and "a person past the dust floor" is every person. It still matters for positions made
  before the change and for people who redeem part of what they put in. Not changed.
- The tier thresholds (Established: 2 people and 0.05 put in; Verified: 3 people and 0.1) are not
  touched. Two people at the minimum deposit put in under 0.02 after the vault's fee, which is under
  0.05, so the amount rule still asks for more than the minimum from somebody. Not changed.

## What the app sent before Etap 14i, and where it went

Until Etap 14i the two single-create rails (`createAtoms` for one atom, `createTriples` for one statement) sent
`(creation cost + deposit) × 1.025`, the percentage on the creation cost too. The FeeProxy asks for
`creation cost + deposit + 2.5% of the deposit`. Read from chain data on 2026-12-16 (every transaction the
FeeProxy ever took on testnet 13579, 146 of them, the last on 2026-12-08; each one's value compared with the
contract's own answer at the block before it, and with the proxy's event):

- The proxy forwarded to the MultiVault exactly what it needed, and paid its fee recipient exactly the fee it
  asks. The rest **stayed in the FeeProxy contract**: 0.002150000002975 tTRUST over 86 transactions, which is
  the proxy's balance to the wei.
- `createAtoms`: 53 of 67 transactions carried too much, 0.001325000001325 in all. `createTriples`: 33 of 46,
  0.00082500000165. `deposit`: 0 of 33 (a deposit was always exact, and so were the batch registrations).
- By wallet: 0x1392…0006 0.00180000000245 · 0xfbfc…9efc 0.0002000000003 · 0x25d5…2ba8 0.000075000000125 ·
  0xcca0…a21c 0.00002500000005 · 0xd04d…96a1 0.000025000000025 · 0xd4f7…c646 0.000025000000025.
- The sums are small because every one of these was sent while a creation cost 0.001. At today's 0.1 the same
  rule would have left 0.0025 per creation in the proxy. No transaction was sent at the new cost.
- The proxy's bytecode holds none of the usual names for taking a balance out (twenty were looked for:
  withdraw, sweep, rescue, recover and their variants), so the amount is taken to stay there.

Since Etap 14i every value sent is the contract's own answer, read when it is used
(`feeProxyCreationQuote`, `feeProxyDepositQuote` in `src/lib/intuition.ts`).
