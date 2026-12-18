# Draft for intuition-box/Ontology: "is skilled in" and four context atoms

A ready draft for a pull request to `intuition-box/Ontology`, written in Etap 14k. **Nobody has opened it:**
the owner sends it himself. It adds five entries to `src/data/glossary-atoms.ts`, in that file's own format
(`GlossaryAtom`: `address`, `label`, `kind`, `form`, `conceptGroup`, `description`), read on that repository's
`main` on 2026-12-18.

## What the five atoms are

Every id below was read on both networks on 2026-12-18 with the MultiVault's `isTermCreated` and `atom(id)`
(testnet chain 13579, `0x2Ece8D4dEdcB9918A398528f3fa4688b1d2CAB91`; mainnet chain 1155,
`0x6E35cF57A41fA15eA0EaE9C33e751b01A784Fe7e`). All five are **plain words**: the atom's data is the label
itself, no pinned document. The same data gives the same id on both networks, and each of the five is held
by both.

| Label | Atom id | Testnet | Mainnet | Data on chain |
|---|---|---|---|---|
| `is skilled in` | `0xe332e7d663cda20970d2e9a9278b6a5be9575c0514379e8574aa61203c549103` | yes | yes | `is skilled in` |
| `design` | `0x1392c1e72e3408bd41c4d2b670e4ac4371ca30c1b92b43b15d8b25a6954cb066` | yes | yes | `design` |
| `payment` | `0xdf8da6c901961b14f138e608273e9e2bd3556b8cc8dd26b93002eef1f0a62b21` | yes | yes | `payment` |
| `infrastructure` | `0x9e08c80d8ffa7aea2106af03322b54e621446749edc5789102bee4060e333885` | yes | yes | `infrastructure` |
| `automation` | `0x39e20dc1a2c652c61c6038fa4c27eb04468c3e787dabd3d9944e01412b8a0564` | yes | yes | `automation` |

None of the five was minted by AgentScore: the indexer dates all five to 2025-10-22 on testnet and 2025-11-01
on mainnet, created by three wallets that are not AgentScore's (`0xcBd987Eb…5415`, `0xb25E0C08…78A7`,
`0x7fd828E6…E4D0`). AgentScore writes
`[agent or tool] is skilled in [context]` for every Trust (a deposit on the triple) and every Against (a
deposit on its counter-triple), and the four words are four of its trust contexts.

Other atoms carry the same labels and are **not** the ones proposed here: `infrastructure`
`0xb5134eac…` on testnet and `design` `0xd9c88c6a…` on mainnet are pinned Thing documents with their own
ids. The glossary entry should name the plain-word atoms above.

## Where the entries go

- `is skilled in`: under `// ─── Expertise & roles ───`, after `has expertise in` (the same concept in
  another form, so the same `conceptGroup`).
- The four words: at the end of the `// ─── AgentScore / AI agent reputation ───` block, after `same as`.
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
    address: '0x1392c1e72e3408bd41c4d2b670e4ac4371ca30c1b92b43b15d8b25a6954cb066',
    label: 'design',
    kind: 'entity',
    conceptGroup: 'domain',
    description: 'Domain of work: design and creative output (interfaces, images, video, a brand or a site\'s look). Plain-word atom. Used as the object of `is skilled in`; AgentScore shows it as "Design / Creative".',
  },
  {
    address: '0xdf8da6c901961b14f138e608273e9e2bd3556b8cc8dd26b93002eef1f0a62b21',
    label: 'payment',
    kind: 'entity',
    conceptGroup: 'domain',
    description: 'Domain of work: taking or sending payments, invoices, checkout. Plain-word atom. Used as the object of `is skilled in`; AgentScore shows it as "Payments / Commerce".',
  },
  {
    address: '0x9e08c80d8ffa7aea2106af03322b54e621446749edc5789102bee4060e333885',
    label: 'infrastructure',
    kind: 'entity',
    conceptGroup: 'domain',
    description: 'Domain of work: cloud, databases, deploys, monitoring. Plain-word atom. Used as the object of `is skilled in`; AgentScore shows it as "Infrastructure / Data".',
  },
  {
    address: '0x39e20dc1a2c652c61c6038fa4c27eb04468c3e787dabd3d9944e01412b8a0564',
    label: 'automation',
    kind: 'entity',
    conceptGroup: 'domain',
    description: 'Domain of work: browsing, scraping, running steps across apps on someone\'s behalf. Plain-word atom. Used as the object of `is skilled in`; AgentScore shows it as "Automation / Browser".',
  },
```

## Choices in this draft the owner may want to change

- `conceptGroup: 'expertise'` puts `is skilled in` beside `has expertise in`, so the glossary page folds the
  two together. A group of its own (`'skill'`) keeps them apart; `'agent-skill'` is taken by `has agent skill`.
- `conceptGroup: 'domain'` is new: no entry of the glossary uses it today.
- The glossary lists none of the first eight contexts (AI / Coding, DeFi / Trading, …) either. This draft adds
  only the four asked for; the eight are pinned Thing documents and could follow in the same shape.
- The file's own header says the list is "user-curated from portal.intuition.systems" and "siloed" from the
  claim builder: an entry there is a reference for readers, not a change to the builder's `PREDICATES` table.

## A text for the pull request

> **Add "is skilled in" and four domain atoms to the glossary**
>
> Adds five atoms that exist on Intuition mainnet (and on testnet under the same ids) to
> `src/data/glossary-atoms.ts`: the predicate `is skilled in` and the plain-word entities `design`, `payment`,
> `infrastructure`, `automation`. AgentScore writes `[agent or tool] is skilled in [domain]` for every
> statement of trust, so these are the atoms its counts are read from. No new atom is minted by this change:
> each id can be checked with `isTermCreated` on the MultiVault. Follows #15 (has agent skill, opposes,
> evaluated by, reported for, same as).
