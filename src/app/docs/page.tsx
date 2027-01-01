import type { Metadata } from 'next'
import Link from 'next/link'
import { PageBackground } from '@/components/shared/PageBackground'
import { CopyButton } from '@/components/shared/CopyButton'
import { CardRow, CardRowLink, CardRows } from '@/components/trust/CardRow'
import { MovedTabs } from '@/components/docs/MovedTabs'
import { GateExample } from '@/components/landing/GateExample'
import { getLandingGate } from '@/lib/landing-data'
import { EXAMPLE_GATE, GATE_ADDRESS_EXAMPLES, GATE_ID_EXAMPLES, GATE_SNIPPET } from '@/lib/gate-example'
import {
  ASK_FIRST_ANCHOR, ASK_FIRST_LINE, ASK_FIRST_RULE, ASK_FIRST_RULE_WORDS, CLAUDE_CODE_ADD, CLAUDE_CODE_ADD_ALL, CLAUDE_CODE_CHECK,
  CLAUDE_CODE_MCP_DOCS, CLAUDE_CODE_PROJECT_FILE, CLAUDE_CODE_PROJECT_JSON, CURSOR_NOT_VERIFIED, GATE_ANSWER_ANCHOR, GATE_ANSWER_FIELDS,
  GATE_ANSWER_SCHEMA_URL, GATE_AREA_LABELS_FIELDS, GATE_AREA_LABELS_MEANING, GATE_BATCH_CURL, GATE_BATCH_MAX, GATE_BATCH_MEANING, GATE_COMMAND_MEANING, GATE_CURL,
  GATE_DENY_ON_MEANING, GATE_FACTS_FIELDS, GATE_FACTS_MEANING, GATE_HOLD_MEANING, GATE_LABELS_FIELDS, GATE_LABELS_MEANING, GATE_LIVE_PAGE_EXAMPLE,
  GATE_MAX_AGAINST_MEANING, GATE_NO_WARNING_LINE, GATE_POLICIES, GATE_POLICIES_HEADING, GATE_RELATED_FIELDS, GATE_RELATED_MEANING, GATE_SCOPE, GATE_SIGNAL_MEANINGS, GATE_USAGE_FIELDS,
  GATE_USAGE_MEANING, GATE_WARNINGS_MEANING, GATE_WARNINGS_POLICY_MEANING, MCP_ALL_SERVER_WORDS, MCP_GATE_SERVER_URL, MCP_GATE_SERVER_WORDS, MCP_GATE_TOOLS_LIST_MAX, MCP_SERVER_URL,
  SAY_AFTER_LINE, SAY_AFTER_LINE_WORDS, SIGNAL_NONE_LINE,
} from '@/lib/gate-docs'
import { SITE_URL, TRUST_GATE_EXAMPLE_URL } from '@/lib/site'
import { DOCS_COPY, ESTABLISHED_MAPPING, TRUST_ONCHAIN_MAPPING } from '@/lib/people-copy'
import { DISPUTED_MAPPING, GATE_AREAS_WORDS, WHO_COUNTS_MAPPING } from '@/lib/trust-gate'
import { SCORE_IS_PEOPLE } from '@/lib/people-headline'

/**
 * /docs: the builder's page (Etap 19 A). Five steps, in the order a builder needs them: add the MCP server, one line
 * for the rules file, the same over REST, the two policies, the fields of an answer. What a builder needs later
 * stands in rows under its step. The older documentation (eight tabs) is /archive/docs, and its anchors lead there.
 *
 * Every command, line and meaning is lib/gate-docs.ts, the one source with /llms.txt, SKILL.md and /gate. The live
 * answer is read on the server and regenerated, as it was when it stood on the home page; a failed read is said.
 */
export const dynamic = 'force-static'
export const revalidate = 120
export const fetchCache = 'default-no-store'

export const metadata: Metadata = {
  title: `${DOCS_COPY.title} · AgentScore`,
  description: DOCS_COPY.purpose,
  alternates: { canonical: '/docs' },
}

const plain = (text: string) => text.replace(/`/g, '')
/** A meaning that starts with an answer's own word, as a sentence. */
const sentence = (text: string) => plain(text).replace(/^[a-z]/, (c) => c.toUpperCase())

const REST: ReadonlyArray<[method: 'GET' | 'POST', path: string, what: string]> = [
  ['GET', '/api/v1/gate?q=', 'the gate, for any address, command or id'],
  ['POST', '/api/v1/gate/batch', 'the gate, for a whole config'],
  ['GET', '/api/v1/agents/:id/gate', 'the gate, for an agent id (the older form)'],
  ['GET', '/api/v1/agents', 'the agents, most people first'],
  ['GET', '/api/v1/agents/:id', 'one agent'],
  ['GET', '/api/v1/agents/:id/trust', 'one agent in detail'],
  ['GET', '/api/v1/domains', 'the topics agents declare'],
  ['GET', '/api/v1/domains/:id/agents', 'the agents of one topic'],
  ['GET', '/api/v1/trust/query', 'agents by a filter'],
  ['GET', '/api/v1/stats', 'the counts of AgentScore'],
  ['GET', '/api/v1', 'every route, with a description'],
  ['GET', '/api/v1/skills', 'deprecated: the older skills'],
  ['GET', '/api/v1/evaluators', 'deprecated: the evaluators'],
  ['GET', '/api/v1/leaderboard', 'deprecated: agents by the backing score'],
]
const REST_DEPRECATED = [{ path: '/api/v1/forge/projects', what: 'deprecated: IntuForge' }]

const MCP_TOOLS: ReadonlyArray<[name: string, what: string]> = [
  ['should_i_trust', 'the gate: allow, deny or unknown'],
  ['search_agents', 'agents, most people first'],
  ['get_agent_trust', 'one agent in detail'],
  ['get_domain_ranking', 'the agents of one topic'],
  ['list_domains', 'every topic'],
  ['trust_query', 'agents by a filter'],
  ['get_evaluator', 'one evaluator'],
  ['top_evaluators', 'evaluators by accuracy'],
  ['compare_agents', 'two to five agents side by side'],
  ['platform_stats', 'the counts of AgentScore'],
  ['get_agent_timeline', 'the dated events of one agent'],
  ['register_agent', 'prepares registration data, signs nothing'],
]

const CODE = 'rounded-xl border border-white/10 bg-[#0B0D10] p-4 font-mono text-sm leading-relaxed text-[#C9D1D9]'

/** A text to copy: what it is for, the text, one button. */
function Paste({ children, testId, copy = false }: { children: string; testId: string; copy?: boolean }) {
  return (
    <div>
      <pre className={`${CODE} whitespace-pre-wrap [overflow-wrap:anywhere]`} data-testid={testId}>
        {children}
      </pre>
      {copy && <p className="mt-2"><CopyButton text={children} label={DOCS_COPY.copy} copied={DOCS_COPY.copied} refused={DOCS_COPY.refused} testId={`${testId}-copy`} /></p>}
    </div>
  )
}

function Step({ n, id, title, line, children }: { n: number; id: string; title: string; line: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mt-10 scroll-mt-24" data-testid={`docs-step-${n}`}>
      <h2 className="text-2xl font-extrabold leading-display tracking-display text-white">{n}. {title}</h2>
      <p className="mt-2 text-base text-[#B5BDC6]">{line}</p>
      <div className="mt-4">{children}</div>
    </section>
  )
}

const LINK = 'text-[#E8B84B] underline-offset-4 hover:underline [overflow-wrap:anywhere]'

export default async function DocsPage() {
  const gate = await getLandingGate()
  return (
    <PageBackground image="wave" opacity={0.12}>
      <MovedTabs />
      <main className="four-sizes mx-auto max-w-2xl px-4 pb-28 pt-24 sm:px-6 lg:pb-16" data-testid="docs-page">
        <h1 className="text-3xl font-extrabold leading-display tracking-display text-white">{DOCS_COPY.title}</h1>
        <p className="mt-2 text-base text-[#B5BDC6]" data-page-purpose>{DOCS_COPY.purpose}</p>

        {/* The footer's MCP link and the older tab. */}
        <span id="api" className="block scroll-mt-24" />
        <Step n={1} id={ASK_FIRST_ANCHOR} title={DOCS_COPY.add.title} line={plain(MCP_GATE_SERVER_WORDS)}>
          <div data-testid="docs-ask-first">
            <Paste testId="docs-add" copy>{CLAUDE_CODE_ADD}</Paste>
            <CardRows className="mt-4">
              <CardRow title={DOCS_COPY.add.others} testId="docs-add-others">
                <p className="text-sm text-[#B5BDC6]">{DOCS_COPY.add.url}</p>
                <p className={`${CODE} mt-2 [overflow-wrap:anywhere]`}>{MCP_GATE_SERVER_URL}</p>
                <p className="mt-4 text-sm text-[#B5BDC6]" data-testid="docs-cursor-note">{CURSOR_NOT_VERIFIED}</p>
                <p className="mt-4 text-sm text-[#B5BDC6]">
                  For everyone who opens the repository, <code>{CLAUDE_CODE_PROJECT_FILE}</code> at its root. Check it with <code>{CLAUDE_CODE_CHECK}</code>.{' '}
                  <a href={CLAUDE_CODE_MCP_DOCS} target="_blank" rel="noopener noreferrer" className={LINK}>Claude Code’s MCP documentation</a>
                </p>
                <div className="mt-2"><Paste testId="docs-project-json">{CLAUDE_CODE_PROJECT_JSON}</Paste></div>
              </CardRow>
              <CardRow title={DOCS_COPY.add.all} testId="docs-all-tools">
                <p className="text-sm text-[#B5BDC6]" data-testid="docs-gate-server-words">
                  {plain(MCP_ALL_SERVER_WORDS)} The one-tool server’s whole list is under {MCP_GATE_TOOLS_LIST_MAX.toLocaleString('en-US')} characters. No tool on either signs or writes anything.
                </p>
                <p className={`${CODE} mt-2 [overflow-wrap:anywhere]`}>{MCP_SERVER_URL}</p>
                <div className="mt-2"><Paste testId="docs-add-all">{CLAUDE_CODE_ADD_ALL}</Paste></div>
                <dl className="mt-4 space-y-2 text-sm">
                  {MCP_TOOLS.map(([name, what]) => (
                    <div key={name}><dt className="inline font-mono text-[#E8B84B]">{name}</dt>{' '}<dd className="inline text-[#B5BDC6]">{what}</dd></div>
                  ))}
                </dl>
                <p className="mt-4 text-sm text-[#7A838D]">Paths: /api/mcp-gate/mcp (one tool), /api/mcp/mcp (every tool).</p>
              </CardRow>
            </CardRows>
            <p className="mt-4 text-sm text-[#B5BDC6]" data-testid="docs-gate-scope">{GATE_SCOPE}</p>
          </div>
        </Step>

        <Step n={2} id="rules-file" title={DOCS_COPY.rule.title} line={DOCS_COPY.rule.line}>
          <pre className={`${CODE} whitespace-pre-wrap [overflow-wrap:anywhere]`} data-testid="docs-ask-first-line">
            {ASK_FIRST_LINE}
          </pre>
          <p className="mt-2"><CopyButton text={ASK_FIRST_LINE} label={DOCS_COPY.copy} copied={DOCS_COPY.copied} refused={DOCS_COPY.refused} testId="docs-ask-first-line-copy" /></p>
          <CardRows className="mt-4">
            <CardRow title={DOCS_COPY.rule.after} testId="docs-say-after">
              <p className="mb-2 text-sm text-[#B5BDC6]">{plain(SAY_AFTER_LINE_WORDS)}</p>
              <pre className={`${CODE} whitespace-pre-wrap [overflow-wrap:anywhere]`} data-testid="docs-say-after-line">
                {SAY_AFTER_LINE}
              </pre>
            </CardRow>
            <CardRow title={DOCS_COPY.rule.longer} testId="docs-longer-rule">
              <p className="mb-2 text-sm text-[#B5BDC6]">{ASK_FIRST_RULE_WORDS}</p>
              <pre className={`${CODE} whitespace-pre-wrap [overflow-wrap:anywhere]`} data-testid="docs-ask-first-rule">
                {ASK_FIRST_RULE}
              </pre>
            </CardRow>
          </CardRows>
        </Step>

        <Step n={3} id="rest" title={DOCS_COPY.rest.title} line={DOCS_COPY.rest.line}>
          <pre className={`${CODE} whitespace-pre-wrap [overflow-wrap:anywhere]`} data-testid="docs-gate-curl">
            {GATE_CURL}
          </pre>
          <p className="mt-4 text-base text-[#B5BDC6]">{DOCS_COPY.rest.batch(GATE_BATCH_MAX)}</p>
          <pre className={`${CODE} mt-2 whitespace-pre-wrap [overflow-wrap:anywhere]`} data-testid="docs-gate-batch">
            {GATE_BATCH_CURL}
          </pre>
          <CardRows className="mt-4">
            <CardRow title={DOCS_COPY.rest.asked} testId="docs-asked">
              <p className="text-sm text-[#B5BDC6]">{DOCS_COPY.rest.takes}</p>
              <p className="mt-2 text-sm text-[#B5BDC6]" data-testid="docs-gate-command">{plain(GATE_COMMAND_MEANING)}</p>
              <p className="mt-2 text-sm text-[#B5BDC6]">{plain(GATE_BATCH_MEANING)}</p>
            </CardRow>
            <CardRow title={DOCS_COPY.rest.snippet} testId="docs-snippet">
              <p className="mb-2 text-sm text-[#B5BDC6]">
                Fetch only, no dependencies. <a href={TRUST_GATE_EXAMPLE_URL} target="_blank" rel="noopener noreferrer" className={LINK} data-testid="docs-gate-example-link">examples/trust-gate.ts</a>
              </p>
              <pre className={`${CODE} overflow-x-auto`}>
                {GATE_SNIPPET}
              </pre>
            </CardRow>
            <CardRow title={DOCS_COPY.rest.routes} testId="docs-routes">
              <p className="text-sm text-[#B5BDC6]">{DOCS_COPY.rest.routesLine} <a href="/openapi.json" className={LINK} data-testid="docs-openapi">{SITE_URL}/openapi.json</a></p>
              <dl className="mt-4 space-y-2 text-sm">
                {REST.map(([method, path, what]) => (
                  <div key={path}><dt className="font-mono text-[#E8B84B] [overflow-wrap:anywhere]">{method} {path}</dt><dd className="text-[#B5BDC6]">{what}</dd></div>
                ))}
                {REST_DEPRECATED.map((e) => (
                  <div key={e.path}><dt className="font-mono text-[#E8B84B] [overflow-wrap:anywhere]">GET {e.path}</dt><dd className="text-[#B5BDC6]">{e.what}</dd></div>
                ))}
              </dl>
            </CardRow>
          </CardRows>
        </Step>

        <Step n={4} id="policies" title={GATE_POLICIES_HEADING} line={DOCS_COPY.policies.line}>
          <div className="grid gap-6 sm:grid-cols-2" data-testid="docs-policies">
            {GATE_POLICIES.map((p) => (
              <div key={p.id} className="border-t border-white/20 pt-4" data-testid={`docs-policy-${p.id}`}>
                <h3 className="text-base font-bold text-white">{p.question}</h3>
                <p className="mt-1 font-mono text-sm text-[#E8B84B]">{p.param}</p>
                <p className="mt-2 text-sm text-[#B5BDC6]">{sentence(p.allow)}</p>
                <p className="mt-2 text-sm text-[#B5BDC6]">{p.fits.replace(/`/g, '')}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-[#B5BDC6]" data-testid="docs-no-warning">{GATE_NO_WARNING_LINE}</p>
          <CardRows className="mt-4">
            <CardRow title={DOCS_COPY.policies.warnings} testId="docs-policy-rules">
              <p className="text-sm text-[#B5BDC6]">{plain(GATE_WARNINGS_POLICY_MEANING)}</p>
              <p className="mt-2 text-sm text-[#B5BDC6]" data-testid="docs-gate-hold">{plain(GATE_HOLD_MEANING)}</p>
            </CardRow>
            <CardRow title={DOCS_COPY.policies.people} testId="docs-policy-people-rules">
              <ul className="list-disc space-y-2 pl-5 text-sm text-[#B5BDC6]">
                <li><code>minTier</code>: trusted (the default) or verified. {ESTABLISHED_MAPPING}.</li>
                <li><code>minPeople</code>: at least so many people trust it, with <code>area</code> for one trust context.</li>
                <li><code>minPeopleITrust</code> with <code>trustedWallets</code> (the wallets of the people you trust, 200 at most): the decision is theirs alone. <code>trustedWallets</code> may go with any policy: <code>peopleYouTrust</code> then says which of them trust it and which are against it. An entry that is not a wallet address is HTTP 400, never a silent deny.</li>
                <li><code>minAgeDays</code> (with the two above; default 7, minimum 0): how long a person must have trusted it to count. <code>minTier</code> always uses the tier’s own 7 days.</li>
                <li data-testid="docs-gate-against">{plain(GATE_MAX_AGAINST_MEANING)}</li>
                <li data-testid="docs-gate-deny-on">{plain(GATE_DENY_ON_MEANING)}</li>
              </ul>
            </CardRow>
            <CardRow title={DOCS_COPY.policies.counts} testId="docs-who-counts">
              <div className="space-y-2 text-sm text-[#B5BDC6]">
                <p data-testid="docs-score-is-people">{SCORE_IS_PEOPLE}</p>
                <p>{TRUST_ONCHAIN_MAPPING}</p>
                <p>{plain(WHO_COUNTS_MAPPING)}</p>
                <p data-testid="glossary-disputed">{DISPUTED_MAPPING}</p>
              </div>
            </CardRow>
          </CardRows>
        </Step>

        <Step n={5} id={GATE_ANSWER_ANCHOR} title={DOCS_COPY.answer.title} line={DOCS_COPY.answer.line}>
          <dl className="space-y-2 text-sm" data-testid="docs-answer-short">
            {DOCS_COPY.answer.short.map(([name, what]) => (
              <div key={name}><dt className="inline font-mono text-[#E8B84B]">{name}</dt>{' '}<dd className="inline text-[#B5BDC6]">{what}</dd></div>
            ))}
          </dl>
          <p className="mt-4 text-sm text-[#B5BDC6]" data-testid="docs-signal-none">{SIGNAL_NONE_LINE}</p>
          <CardRows className="mt-4">
            <CardRow title={DOCS_COPY.answer.every} testId="docs-every-field">
              <p className="text-sm text-[#B5BDC6]">
                The same over REST (<code>data</code>) and MCP, in the answer’s own order. As a JSON Schema, with the request’s parameters:{' '}
                <a href={GATE_ANSWER_SCHEMA_URL} className={LINK} data-testid="docs-gate-schema">{GATE_ANSWER_SCHEMA_URL}</a>
              </p>
              <dl className="mt-4 space-y-4 text-sm" data-testid="docs-gate-answer-fields">
                {GATE_ANSWER_FIELDS.map((f) => (
                  <div key={f.name} data-testid="docs-gate-answer-field">
                    <dt><code className="text-[#E8B84B]">{f.name}</code> <span className="font-mono text-[#7A838D] [overflow-wrap:anywhere]">{f.type}</span></dt>
                    <dd className="text-[#B5BDC6]">{plain(f.meaning)}</dd>
                  </div>
                ))}
              </dl>
            </CardRow>
            <CardRow title={DOCS_COPY.answer.signal} testId="docs-signals">
              <ul className="space-y-2 text-sm text-[#B5BDC6]" data-testid="docs-gate-signals">
                {GATE_SIGNAL_MEANINGS.map((m) => (
                  <li key={m.signal}><code className="text-[#E8B84B]">{m.signal}</code> {plain(m.meaning)}</li>
                ))}
              </ul>
            </CardRow>
            <CardRow title={DOCS_COPY.answer.blocks} testId="docs-blocks">
              <ul className="list-disc space-y-2 pl-5 text-sm text-[#B5BDC6]" data-testid="docs-gate-fields">
                <li data-testid="docs-gate-facts"><code>{GATE_FACTS_FIELDS}</code>: {GATE_FACTS_MEANING.replace(/`/g, '')} <code>warnings</code>: {plain(GATE_WARNINGS_MEANING)}{GATE_NO_WARNING_LINE}</li>
                <li data-testid="docs-gate-related"><code>{GATE_RELATED_FIELDS}</code>: {GATE_RELATED_MEANING.replace(/`/g, '')}</li>
                <li><code>usage</code> <code>{GATE_USAGE_FIELDS}</code>: {GATE_USAGE_MEANING.replace(/`/g, '')}</li>
                <li data-testid="docs-gate-labels"><code>{GATE_LABELS_FIELDS}</code> (also on every agent object of the REST API and MCP): {GATE_LABELS_MEANING.replace(/`/g, '')}</li>
                <li data-testid="docs-gate-area-labels"><code>{GATE_AREA_LABELS_FIELDS}</code>: {GATE_AREA_LABELS_MEANING.replace(/`/g, '')} The trust contexts: <span data-testid="docs-gate-areas">{GATE_AREAS_WORDS}</span>.</li>
              </ul>
            </CardRow>
            <CardRow title={DOCS_COPY.answer.addresses} testId="docs-examples">
              <div className="grid gap-4" data-testid="docs-gate-addresses">
                {GATE_ADDRESS_EXAMPLES.map((ex) => (
                  <div key={ex.request} data-testid="docs-gate-address">
                    <p className="mb-1 text-sm text-white">{ex.what}</p>
                    <pre className={`${CODE} max-h-64 overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere]`}>
                      {`GET ${ex.request}\n${JSON.stringify(ex.data)}`}
                    </pre>
                  </div>
                ))}
              </div>
            </CardRow>
            <CardRow title={DOCS_COPY.answer.ids} testId="docs-ids">
              <p className="mb-4 text-sm text-[#B5BDC6]">{DOCS_COPY.answer.idsLine}</p>
              <div className="grid gap-4" data-testid="docs-gate-ids">
                {GATE_ID_EXAMPLES.map((ex) => (
                  <div key={ex.form} data-testid="docs-gate-id">
                    <p className="mb-1 text-sm text-white">{ex.form}</p>
                    <pre className={`${CODE} max-h-64 overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere]`}>
                      {`GET ${ex.request}\n${JSON.stringify(ex.data)}`}
                    </pre>
                  </div>
                ))}
              </div>
              <p className="mb-1 mt-4 text-sm text-white">{EXAMPLE_GATE.agent}, whole</p>
              <pre className={`${CODE} max-h-64 overflow-auto`}>
                {JSON.stringify(EXAMPLE_GATE.answer, null, 2)}
              </pre>
            </CardRow>
          </CardRows>
        </Step>

        {/* A live answer (2026-12-30: from the home page), read on the server. */}
        <div className="mt-10"><GateExample gate={gate} /></div>

        <CardRows className="mt-10">
          <CardRowLink title={DOCS_COPY.more.gate} href="/gate" testId="docs-more-gate" />
          <CardRowLink title={DOCS_COPY.more.badge} href="/check?builder=1" testId="docs-more-badge" />
          <CardRowLink title={DOCS_COPY.more.older} href="/archive/docs" testId="docs-more-older" />
        </CardRows>
        <p className="mt-4 text-sm text-[#B5BDC6]">
          {DOCS_COPY.more.watch}{' '}<a href={GATE_LIVE_PAGE_EXAMPLE} className={LINK} data-testid="docs-gate-live">{GATE_LIVE_PAGE_EXAMPLE}</a>.{' '}
          {DOCS_COPY.more.files} <Link href="/llms.txt" prefetch={false} className={LINK}>/llms.txt</Link>, <Link href="/skill.md" prefetch={false} className={LINK}>/skill.md</Link>.
        </p>
      </main>
    </PageBackground>
  )
}
