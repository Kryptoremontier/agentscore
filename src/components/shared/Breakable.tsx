/**
 * A long name or address that breaks after its slashes (Etap 18), never inside a word while there is another
 * way: "@modelcontextprotocol/" then "server-github". The text itself is unchanged.
 */

import { Fragment } from 'react'

const pieces = (text: string) => text.split(/(?<=\/)/)

/** The heading's size: a name with one piece too wide for a phone at 30 px is drawn at 22. */
export const nameSize = (name: string) => (Math.max(...pieces(name).map((p) => p.length)) > 19 ? 'text-[22px]' : 'text-[30px]')

export function Breakable({ text }: { text: string }) {
  return <>{pieces(text).map((p, i) => <Fragment key={i}>{i > 0 && <wbr />}{p}</Fragment>)}</>
}
