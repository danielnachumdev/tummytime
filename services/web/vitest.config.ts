import { defineConfig } from 'vitest/config'

const coverage = {
  provider: 'v8' as const,
  reporter: ['text', 'html'] as Array<'text' | 'html'>,
  reportsDirectory: './htmlcov',
  reportOnFailure: true,
  include: ['src/**/*.{ts,tsx}'],
  exclude: ['src/**/*.d.ts'],
}

const sharedTest = {
  // pytest --maxfail=10
  bail: 10,
  // Flag slow cases; default reporter already prints per-file durations.
  slowTestThreshold: 300,
  // Reuse the worker environment across files. DOM setup restores globals after each test.
  isolate: false,
}

export default defineConfig({
  test: {
    coverage,
    projects: [
      {
        test: {
          ...sharedTest,
          name: 'node',
          environment: 'node',
          include: ['tests/**/*.test.ts'],
          exclude: ['tests/**/*.dom.test.ts'],
          setupFiles: ['./tests/setup.node.ts'],
        },
      },
      {
        test: {
          ...sharedTest,
          name: 'dom',
          environment: 'jsdom',
          include: ['tests/**/*.dom.test.ts', 'tests/**/*.test.tsx'],
          setupFiles: ['./tests/setup.dom.ts'],
        },
      },
    ],
  },
})
