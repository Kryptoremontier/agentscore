import { defineConfig } from 'vitest/config'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

/** `npm run simulate:costs`: runs the app's own modules against the live testnet. Reads only. */
export default defineConfig({
  test: { environment: 'node', globals: true, include: [process.env.SIM_FILE ?? 'scripts/sim/costs.sim.ts'], testTimeout: 180_000 },
  resolve: { alias: { '@': path.resolve(here, '..', '..', 'src') } },
})
