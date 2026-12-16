import { defineConfig } from 'vitest/config'
import path from 'path'

/** `npm run simulate:costs`: runs the app's own modules against the live testnet. Reads only. */
export default defineConfig({
  test: { environment: 'node', globals: true, include: ['scripts/sim/**/*.sim.ts'], testTimeout: 180_000 },
  resolve: { alias: { '@': path.resolve(__dirname, '..', '..', 'src') } },
})
