/**
 * Declared topics (Etap 14 Run B), small, under Details on an agent's page (/agents/[id] and the
 * /agents modal): what the agent says about itself, never trusted, never counted. Nothing to show →
 * nothing drawn. A failed read says so in one line.
 */

import { declaredTopicsOf } from '@/lib/declared-topics'
import { DECLARED_TOPICS_TITLE, DECLARED_TOPICS_NOTE, DECLARED_TOPICS_UNREAD } from '@/lib/people-copy'

export function DeclaredTopics({ categories, skills }: {
  /** An ERC-8004 agent's `has category` declarations; null = not read; undefined = not a registry agent. */
  categories?: readonly string[] | null
  /** The free-text topics of its older "is skilled in" triples; null = not read. */
  skills?: readonly string[] | null
}) {
  const view = declaredTopicsOf({ categories, skills })
  if (view.kind === 'none') return null
  return (
    <div className="text-sm" data-testid="declared-topics" data-state={view.kind}>
      <p className="text-[#B5BDC6]">
        {DECLARED_TOPICS_TITLE}
        <span className="ml-2 text-[11px] text-[#7A838D]">{DECLARED_TOPICS_NOTE}</span>
      </p>
      {view.kind === 'unread' ? (
        <p className="mt-1 text-xs text-[#7A838D]">{DECLARED_TOPICS_UNREAD}</p>
      ) : (
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {view.topics.map((t) => (
            <li key={t} className="text-[11px] text-[#9BA5B0] bg-white/[0.04] border border-white/10 px-2 py-0.5 rounded-full" data-testid="declared-topic">{t}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
