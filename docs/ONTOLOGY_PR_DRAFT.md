# Draft for intuition-box/Ontology: "is skilled in" and four context atoms

A ready draft for a pull request to `intuition-box/Ontology`, written in Etap 14k. **Nobody has opened it:**
the owner sends it himself. It adds five entries to `src/data/glossary-atoms.ts`, in that file's own format
(`GlossaryAtom`: `address`, `label`, `kind`, `form`, `conceptGroup`, `description`), read on that repository's
`main` on 2026-12-18.

**Changed in Etap 14l (2026-12-20):** the four contexts are no longer the plain words `design`, `payment`,
`infrastructure`, `automation`. Each is now a pinned Thing document named by its shown name, like the first
eight (`docs/contexts-v2/`), created by the owner on both networks. The entries below name those four atoms.
The plain words still exist and are used by ARP's tree; this draft no longer proposes them.

## What the five atoms are

Every id below was read on both networks with the MultiVault's `isTermCreated` and `atom(id)` (testnet chain
13579, `0x2Ece8D4dEdcB9918A398528f3fa4688b1d2CAB91`; mainnet chain 1155,
`0x6E35cF57A41fA15eA0EaE9C33e751b01A784Fe7e`): `is skilled in` on 2026-12-18, the four contexts on 2026-12-20
(testnet block 10,177,021, mainnet block 12,763,130). The same data gives the same id on both networks, and each
of the five is held by both.

| Label | Atom id | Testnet | Mainnet | Data on chain |
|---|---|---|---|---|
| `is skilled in` | `0xe332e7d663cda20970d2e9a9278b6a5be9575c0514379e8574aa61203c549103` | yes | yes | `is skilled in` (a plain word) |
| `Design / Creative` | `0xcc410ee9d5a56970576ea55cb5b57427335e0dd4533bcced96dac1355c0af258` | yes | yes | `ipfs://bafkreig7nd2ag7iskgs36skkheirx5ahdsuuexixkicbw5q5fflml7cr5a` |
| `Payments / Commerce` | `0x529d4af3e9a9c78572ef1cd509ed21e10e5cb9c6cbf90e4c3f2ef66542d36300` | yes | yes | `ipfs://bafkreiccxq52xuepkzh6stmu5npvsxla2wftiu27bcd2kk4mgakglqwb6a` |
| `Infrastructure / Data` | `0x56e67ff52fe7f93f4c87ff6f1fa31d07f2c3f2c1bf5fb694c106224e33741ead` | yes | yes | `ipfs://bafkreifspyrzwcysmluuzrarpxhowfkzjwdyyqqozawcrpdljbf5amch64` |
| `Automation / Browser` | `0xc7fd91390891924d22710a7ee13e54732e308bd248478a9134cd3dbcafff636b` | yes | yes | `ipfs://bafkreiblcx7wim7pfx2uzkz2m2hz76q5z4hrf24bidbgvv4mhmuceojvoe` |

`is skilled in` was not minted by AgentScore (the indexer dates it to 2025-10-22 on testnet and 2025-11-01 on
mainnet, created by wallets that are not AgentScore's). The four contexts were created by the AgentScore owner
in December 2026, with nothing deposited. Each is a Thing document (`name`, `description`, `image`, `url`) in
the shape of the first eight contexts; its exact bytes, image and id are in AgentScore's `docs/contexts-v2/`.
AgentScore writes `[agent or tool] is skilled in [context]` for every Trust (a deposit on the triple) and every
Against (a deposit on its counter-triple), and these four are four of its trust contexts.

Other atoms carry similar labels and are **not** the ones proposed here: the plain words `design`
`0x1392c1e7…b066`, `payment` `0xdf8da6c9…2b21`, `infrastructure` `0x9e08c80d…3885` and `automation`
`0x39e20dc1…0564` (AgentScore's contexts until 2026-12-20, used by ARP's tree), `infrastructure` `0xb5134eac…`
on testnet and `design` `0xd9c88c6a…` on mainnet (Thing documents with other data).

## Where the entries go

- `is skilled in`: under `// ─── Expertise & roles ───`, after `has expertise in` (the same concept in
  another form, so the same `conceptGroup`).
- The four contexts: at the end of the `// ─── AgentScore / AI agent reputation ───` block, after `same as`.
  They are `kind: 'entity'` (object position), as `I`, `Intuition`, `true` and `false` are.

## The entries

```ts
  {
    address: '0xe332e7d663cda20970d2e9a9278b6a5be9575c0514379e8574aa61203c549103',
    label: 'is skilled in',
    kind: 'predicate',
    form: 'phrase',
    conceptGroup: 'expertise',
    description: 'Subject is skilled in object (a domain or area of work). Usage: [Agent or tool] — is skilled in — [Domain]. A deposit on the triple reads "it worked for me, for this"; a deposit on its counter-triple reads "it did not". AgentScore counts distinct depositors per side and per domain, never the amounts. Consumers should filter by trusted publisher address.',
  },
```

```ts
  {
    address: '0xcc410ee9d5a56970576ea55cb5b57427335e0dd4533bcced96dac1355c0af258',
    label: 'Design / Creative',
    kind: 'entity',
    conceptGroup: 'domain',
    description: 'Domain of work: design and creative output (interfaces, images, video, a brand or a site\'s look). A Thing document (name, description, image). Used as the object of `is skilled in` in AgentScore's trust contexts.',
  },
  {
    address: '0x529d4af3e9a9c78572ef1cd509ed21e10e5cb9c6cbf90e4c3f2ef66542d36300',
    label: 'Payments / Commerce',
    kind: 'entity',
    conceptGroup: 'domain',
    description: 'Domain of work: taking or sending payments, invoices, checkout. A Thing document (name, description, image). Used as the object of `is skilled in` in AgentScore's trust contexts.',
  },
  {
    address: '0x56e67ff52fe7f93f4c87ff6f1fa31d07f2c3f2c1bf5fb694c106224e33741ead',
    label: 'Infrastructure / Data',
    kind: 'entity',
    conceptGroup: 'domain',
    description: 'Domain of work: cloud, databases, deploys, monitoring. A Thing document (name, description, image). Used as the object of `is skilled in` in AgentScore's trust contexts.',
  },
  {
    address: '0xc7fd91390891924d22710a7ee13e54732e308bd248478a9134cd3dbcafff636b',
    label: 'Automation / Browser',
    kind: 'entity',
    conceptGroup: 'domain',
    description: 'Domain of work: browsing, scraping, running steps across apps on someone\'s behalf. A Thing document (name, description, image). Used as the object of `is skilled in` in AgentScore's trust contexts.',
  },
```

## Choices in this draft the owner may want to change

- `conceptGroup: 'expertise'` puts `is skilled in` beside `has expertise in`, so the glossary page folds the
  two together. A group of its own (`'skill'`) keeps them apart; `'agent-skill'` is taken by `has agent skill`.
- `conceptGroup: 'domain'` is new: no entry of the glossary uses it today.
- The glossary lists none of the first eight contexts (AI / Coding, Crypto / Onchain, …) either. This draft adds
  only the four asked for; the eight are pinned Thing documents of the same shape and could follow.
- The file's own header says the list is "user-curated from portal.intuition.systems" and "siloed" from the
  claim builder: an entry there is a reference for readers, not a change to the builder's `PREDICATES` table.

## A text for the pull request

> **Add "is skilled in" and four domain atoms to the glossary**
>
> Adds five atoms that exist on Intuition mainnet (and on testnet under the same ids) to
> `src/data/glossary-atoms.ts`: the predicate `is skilled in` and the domain entities `Design / Creative`,
> `Payments / Commerce`, `Infrastructure / Data`, `Automation / Browser` (Thing documents). AgentScore writes `[agent or tool] is skilled in [domain]` for every
> statement of trust, so these are the atoms its counts are read from. No new atom is minted by this change:
> each id can be checked with `isTermCreated` on the MultiVault. Follows #15 (has agent skill, opposes,
> evaluated by, reported for, same as).
