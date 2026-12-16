/**
 * /gate — how an agent gets this answer (Etap 14f). The one-tool MCP server first, then the line the
 * agent's owner puts in their own instructions file, then the REST call for a cron or a script.
 * Every word and command is lib/gate-docs.ts (one source with /docs, /llms.txt, SKILL.md, the README).
 * A server component: nothing is read.
 */
import Link from 'next/link'

import {
  ASK_FIRST_HREF, GATE_ASK_HEADING, GATE_ASK_MORE, ASK_FIRST_LINE, ASK_FIRST_LINE_WORDS, SAY_AFTER_LINE, SAY_AFTER_LINE_WORDS, CLAUDE_CODE_ADD, GATE_CURL, GATE_CURL_WORDS, GATE_SCOPE,
  MCP_GATE_SERVER_WORDS,
} from '@/lib/gate-docs'

function Paste({ children, testid }: { children: string; testid: string }) {
  return (
    <pre
      className="mt-2 text-[11px] leading-relaxed font-mono text-[#C9D1D9] rounded-xl p-3 whitespace-pre-wrap break-all border border-white/10 bg-white/[0.03]"
      data-testid={testid}
    >
      {children}
    </pre>
  )
}

export function GateAskFirst() {
  const plain = (text: string) => text.replace(/`/g, '')
  return (
    <section className="mt-10 pt-6 border-t border-white/10" data-testid="gate-ask-first">
      <h2 className="text-sm font-bold text-white">{GATE_ASK_HEADING}</h2>
      <p className="mt-1 text-sm text-[#B5BDC6]" data-testid="gate-scope">{GATE_SCOPE}</p>
      <p className="mt-4 text-sm text-[#B5BDC6]">{plain(MCP_GATE_SERVER_WORDS)}</p>
      <Paste testid="gate-add">{CLAUDE_CODE_ADD}</Paste>
      <p className="mt-4 text-sm text-[#B5BDC6]">{plain(ASK_FIRST_LINE_WORDS)}</p>
      <Paste testid="gate-owner-line">{ASK_FIRST_LINE}</Paste>
      <p className="mt-4 text-sm text-[#B5BDC6]">{plain(SAY_AFTER_LINE_WORDS)}</p>
      <Paste testid="gate-say-after-line">{SAY_AFTER_LINE}</Paste>
      <p className="mt-4 text-sm text-[#B5BDC6]">{GATE_CURL_WORDS}</p>
      <Paste testid="gate-curl">{GATE_CURL}</Paste>
      <p className="mt-4 text-sm">
        <Link href={ASK_FIRST_HREF} className="text-[#C8963C] hover:underline">{GATE_ASK_MORE}</Link>
      </p>
    </section>
  )
}
