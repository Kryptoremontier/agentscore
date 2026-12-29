import { defineConfig } from 'vitest/config'
import path from 'path'

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['src/**/__tests__/**/*.test.ts', 'src/**/*.test.ts'],
    // No unit test reaches the network: an unfaked read fails at once, here and in CI alike.
    setupFiles: ['src/lib/__tests__/no-network.setup.ts'],
  },
  // tsconfig's jsx: 'preserve' is for Next; tests that render a component (react-dom/server) need JSX compiled.
  oxc: { jsx: { runtime: 'automatic' } },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
})
