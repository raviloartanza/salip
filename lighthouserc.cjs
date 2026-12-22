// The Quality bar of the workspace's STACK.md, once per preset (package.json, test:perf).
const median = (limits) => ['error', { ...limits, aggregationMethod: 'median' }]

module.exports = {
  ci: {
    collect: {
      startServerCommand: 'node scripts/serve-build.mjs',
      startServerReadyPattern: 'Ready',
      // The first visit, and the same visit on the Scoreboard.
      url: ['http://127.0.0.1:3210/', 'http://127.0.0.1:3210/#scoreboard'],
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
