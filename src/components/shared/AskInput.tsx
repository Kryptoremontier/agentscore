'use client'

/**
 * The one field of /check and /gate (Etap 19 A). It takes what an agent's builder has in hand: an address, a name, or
 * the whole command (`npx -y @playwright/mcp@latest`, a `claude mcp add …` line).
 *
 * A command is read HERE, before the form is sent: the field is left with the tool's public address, and a header
 * or an env value of that line is in no request and in no address bar. A command that names no public tool is not
 * sent at all; the field says why. With no JS the form is the plain GET it always was and the server reads the same
 * (lib/tool-command.ts), repeating nothing of the line.
 */

import { useEffect, useRef, useState } from 'react'
import { COMMAND_SAYS, pageToAsk, toolNamedBy } from '@/lib/tool-command'

export function AskInput({ id, defaultValue, placeholder }: { id: string; defaultValue: string; placeholder: string }) {
  const field = useRef<HTMLInputElement>(null)
  const [say, setSay] = useState<string | null>(null)
  useEffect(() => {
    const form = field.current?.form
    if (!form) return
    const onSubmit = (e: SubmitEvent) => {
      const input = field.current
      if (!input) return
      const named = toolNamedBy(input.value)
      if (named.status === 'tool') input.value = pageToAsk(named)
      else if (named.status !== 'as-is') {
        e.preventDefault()
        setSay(COMMAND_SAYS[named.status])
      }
    }
    form.addEventListener('submit', onSubmit)
    return () => form.removeEventListener('submit', onSubmit)
  }, [])
  return (
    <div className="w-full min-w-0 sm:flex-1">
      <input
        ref={field}
        id={id}
        name="q"
        defaultValue={defaultValue}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        onPaste={(e) => {
          // A one-line field drops a new line, and two commands would read as one name.
          const text = e.clipboardData.getData('text')
          if (!/[\r\n]/.test(text.trim()) || toolNamedBy(text).status !== 'several') return
          e.preventDefault()
          setSay(COMMAND_SAYS.several)
        }}
        onInput={() => say && setSay(null)}
        aria-describedby={say ? `${id}-says` : undefined}
        className="h-12 w-full rounded-sm border border-white/15 bg-[#0D0F13] px-4 text-white placeholder:text-[#7A838D] focus:border-accent/70 focus:outline-none"
      />
      {say && <p id={`${id}-says`} role="alert" className="mt-2 text-sm text-white" data-testid="ask-command-says">{say}</p>}
    </div>
  )
}
