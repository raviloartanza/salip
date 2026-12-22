// The Quality bar of the workspace's STACK.md, once per preset (package.json, test:perf).
const median = (limits) => ['error', { ...limits, aggregationMethod: 'median' }]
// Node's own `require` reads the module, and the TypeScript it imports.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- this file is CommonJS
const { ID } = require('./scripts/perf-share.mjs')

module.exports = {
  ci: {
    collect: {
      // The build with one share running, which the script says when it has made it.
      startServerCommand: 'node scripts/serve-shared.mjs',
      startServerReadyPattern: 'Share made',
      startServerReadyTimeout: 30_000,
      // The first visit, the same visit on the Scoreboard, and the shared Scoreboard of that share.
      url: [
        'http://127.0.0.1:3210/',
        'http://127.0.0.1:3210/#scoreboard',
        `http://127.0.0.1:3210/s/${ID}`,
      ],
      numberOfRuns: 3,
      // Lighthouse's own default is the mobile preset. The variable must not start with `LHCI_`:
      // Lighthouse CI reads every such variable as an option of its own.
      settings: process.env.LIGHTHOUSE_PRESET === 'desktop' ? { preset: 'desktop' } : {},
    },
    assert: {
      includePassedAssertions: true,
      assertions: {
        'categories:performance': median({ minScore: 0.9 }),
        'largest-contentful-paint': median({ maxNumericValue: 2500 }),
        'cumulative-layout-shift': median({ maxNumericValue: 0.1 }),
        'total-blocking-time': median({ maxNumericValue: 200 }),
      },
    },
  },
}
