import type { NextConfig } from 'next'

// `next dev` needs eval for React's error reports; a production build does not.
const scriptEval = process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''

// docs/SECURITY.md, Input Validation.
const contentSecurityPolicy = `default-src 'self'; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com${scriptEval}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`

const nextConfig: NextConfig = {
  output: 'standalone',
  agentRules: false,
  experimental: { agentUpgrade: false },
  // This folder is the root, also in a worktree under a folder that has a lockfile of its own.
  outputFileTracingRoot: import.meta.dirname,
  turbopack: {
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
  },
  // A link typed in capitals, as a television's keyboard may write it, opens the same page.
  rewrites: async () => [{ source: '/S/:id', destination: '/s/:id' }],
  headers: async () => [
    {
      source: '/(.*)',
      headers: [{ key: 'Content-Security-Policy', value: contentSecurityPolicy }],
    },
    // A scoreboard link leaks into no other site's logs (docs/SECURITY.md, Data Protection).
    { source: '/s/:path*', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] },
  ],
}

export default nextConfig
