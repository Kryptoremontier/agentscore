import type { PersonByName } from '@/lib/person-by-name'
import { PERSON_NAME_UNKNOWN, PERSON_NAME_SEVERAL, PERSON_NAME_UNREAD } from '@/lib/people-copy'

export const PERSON_NAME_WORDS: Record<Exclude<PersonByName['status'], 'found'>, string> = {
  unknown: PERSON_NAME_UNKNOWN,
  several: PERSON_NAME_SEVERAL,
  unread: PERSON_NAME_UNREAD,
}

/** An ENS name that led to no wallet (Etap 16): why, in one line. A person gets no Trust, no Against, no trust link, no badge. */
export function PersonNameMessage({ status }: { status: PersonByName['status'] }) {
  if (status === 'found') return null
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5" data-testid="person-name-message" data-state={status}>
      <p className={status === 'unread' ? 'text-[#B5BDC6]' : 'text-white'}>{PERSON_NAME_WORDS[status]}</p>
    </div>
  )
}
