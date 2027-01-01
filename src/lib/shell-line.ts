/**
 * A line as a shell reads it: its words, its commands, and whether it runs a command inside another. Pure, nothing is
 * run. Used by the reader of one ask (lib/tool-command.ts) and by the reader of a pasted config (lib/map-read.ts).
 */

/** The words of a shell line, its quotes taken off. An open quote runs to the end. */
export function shellWords(line: string): string[] {
  const words: string[] = []
  for (const m of line.matchAll(/(?:[^\s"']+|"(?:\\.|[^"\\])*"?|'[^']*'?)+/g)) {
    words.push(m[0].replace(/"((?:\\.|[^"\\])*)"?|'([^']*)'?/g, (_, d?: string, s?: string) => (d !== undefined ? d.replace(/\\(.)/g, '$1') : s ?? '')))
  }
  return words
}

/**
 * The commands of a shell line: cut at `&&`, `||`, `;`, `|`, `&` and a new line, outside quotes. A backslash before a
 * new line continues the command, `2>&1` is no cut, and a comment runs nothing. A quote nobody closed is a plain character.
 */
export function shellParts(line: string): string[] {
  const text = line.replace(/\\\r?\n/g, ' ')
  const parts: string[] = []
  let part = ''
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '\\') { part += c + (text[++i] ?? ''); continue }
    if (c === '"' || c === "'") {
      let end = i + 1
      while (end < text.length && text[end] !== c) end += c === '"' && text[end] === '\\' ? 2 : 1
      if (end < text.length) { part += text.slice(i, end + 1); i = end; continue }
    }
    const redirect = c === '&' && (text[i - 1] === '>' || text[i + 1] === '>')
    if (/[;|&\r\n]/.test(c) && !redirect) { parts.push(part); part = '' } else part += c
  }
  return [...parts, part].map((p) => p.trim()).filter((p) => p !== '' && !p.startsWith('#'))
}

/**
 * Does it hold a command of its own, whatever that runs: `$(…)`, `<(…)`, `>(…)`, `=(…)` or backticks (Etap 20 A2)? The
 * sign that opens one is enough, in quotes or not: what it runs is not read, so nobody is told that it was.
 */
export const runsInside = (text: string): boolean => /[$<>=]\(|`/.test(text)

/** The same for a whole line, where a bare `(…)` outside quotes runs a command too (fish, PowerShell). */
export const lineRunsInside = (line: string): boolean =>
  runsInside(line) || /(?:^|\s)\(/.test(line.replace(/"(?:\\.|[^"\\])*"|'[^']*'/g, 'x'))
