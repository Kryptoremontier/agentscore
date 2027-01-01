/**
 * The people of one address: who spoke about the thing it names, counted as for any item (the attestation reader and the
 * tier rule). People only: no registry is read here, so the gate's own lookup may use it (registry-never-counts.test.ts).
 */
import { agentTierOf } from './agent-profile'
import { loadSubjectAttestations } from './api-data'
import { itemOfAddress, parseItemAddress } from './item-address'
import { readItemAtoms } from './item-data'
import { peopleFieldsOf, type PeopleFields } from './people-headline'

/** Who has spoken about an address, read as for any item; null fields = that read failed. Nobody (no atom) is 0 and 0. */
export async function peopleOfAddress(address: string): Promise<PeopleFields> {
  try {
    const parsed = parseItemAddress(address)
    if (parsed.status !== 'item') return peopleFieldsOf(null)
    const atoms = await readItemAtoms(itemOfAddress(parsed.item.address))
    if (atoms.length === 0) return { people: { for: 0, against: 0 }, peoplePending: { for: 0, against: 0 } }
    return peopleFieldsOf(agentTierOf(await loadSubjectAttestations(atoms[0].atomId)))
  } catch {
    return peopleFieldsOf(null)
  }
}
