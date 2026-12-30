'use client'

/**
 * The live gate answer on /docs (2026-12-30: it stood on the home page before). /docs is a client page
 * with tabs and the example is read on the server (components/landing/GateExample.tsx), so the layout
 * hands the drawn example down and the API & MCP tab puts it in its place.
 */

import { createContext, useContext, type ReactNode } from 'react'

const Slot = createContext<ReactNode>(null)

export function LiveGateProvider({ example, children }: { example: ReactNode; children: ReactNode }) {
  return <Slot.Provider value={example}>{children}</Slot.Provider>
}

export function LiveGate() {
  return <>{useContext(Slot)}</>
}
