// The Quality bar of the workspace's STACK.md, once per preset (package.json, test:perf).
const median = (limits) => ['error', { ...limits, aggregationMethod: 'median' }]

module.exports = {
  ci: {
    collect: {
      startServerCommand: 'node scripts/serve-build.mjs',
      startServerReadyPattern: 'Ready',
      url: ['http://127.0.0.1:3210/'],
      numberOfRuns: 3,
      // Lighthouse's own default is the mobile preset.
      settings: process.env.LHCI_PRESET === 'desktop' ? { preset: 'desktop' } : {},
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
