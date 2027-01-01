/** @type {import('next').NextConfig} */

// On some corporate/VPN networks the Node TLS stack can't verify Intuition's
// testnet certificate chain. Disable verification in dev only so server-side
// fetches to Hasura succeed. NEVER set this in production.
if (process.env.NODE_ENV === 'development') {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'
}

// The screenshot harness (tests/e2e) sets this for the server it starts. `next dev` drops a compiled
// route after 60 s without a request and keeps only the last 5: a warm-up over ~45 routes was thrown
// away before the first shot, and each route compiled again (10–16 s, every other request waiting
// behind it) while a shot's 10 s wait was running. With it set, what was compiled stays compiled.
const keepCompiledRoutes = process.env.SHOTS_KEEP_ROUTES === '1'

// Etap 12, one product (plan §8): routes that left the menu redirect, and no route returns 404.
// Temporary (307): the owner may keep today's menu. `/skills?open=<id>` is NOT redirected: it is
// where You (/profile) opens an older skill position, and every position must stay redeemable from the UI.
// /claims, /evaluators and /explore/intuforge still work as they are (linked from /archive).
const FROZEN_REDIRECTS = [
  { source: '/skills', missing: [{ type: 'query', key: 'open' }], destination: '/agents?kind=skill', permanent: false },
  { source: '/register', destination: '/check', permanent: false },
  { source: '/leaderboard', destination: '/agents', permanent: false },
]

// Etap 19 A: what stays out of a search index (the archive and the older sections it links to, the lab, the admin's
// pages). A header, so it covers a page drawn in the browser too. The list is shared with lib/robots.ts.
const NOINDEX = require('./src/lib/noindex.json')

const nextConfig = {
  async redirects() {
    return FROZEN_REDIRECTS
  },
  reactStrictMode: true,
  ...(keepCompiledRoutes ? { onDemandEntries: { maxInactiveAge: 2 * 60 * 60 * 1000, pagesBufferLength: 500 } } : {}),
  swcMinify: true,
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },

  // Optimize images
  images: {
    domains: [
      'localhost',
      'api.intuition.systems',
      'testnet.api.intuition.systems',
      'ipfs.io',
      'gateway.pinata.cloud',
    ],
    formats: ['image/avif', 'image/webp'],
  },

  // Performance optimizations
  compiler: {
    // Keep console.error/warn in production: they are the runtime logs' only trace of a failed read.
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },

  // Experimental features for better performance
  experimental: {
    optimizePackageImports: ['lucide-react', '@radix-ui/react-icons'],
  },

  // Headers for security
  async headers() {
    return [
      ...NOINDEX.map((source) => ({ source, headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] })),
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
        ],
      },
    ]
  },

  // Environment variables validation
  env: {
    NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID: process.env.NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID,
    NEXT_PUBLIC_INTUITION_API_URL: process.env.NEXT_PUBLIC_INTUITION_API_URL || 'https://api.testnet.intuition.systems',
    // No default on purpose: a missing NEXT_PUBLIC_CHAIN_ID must never
    // silently select a network. Consumers fail safe to testnet (see
    // src/lib/attestation-gate.ts getAttestationConfig).
    NEXT_PUBLIC_CHAIN_ID: process.env.NEXT_PUBLIC_CHAIN_ID,
    // The deployed commit (Vercel sets VERCEL_GIT_COMMIT_SHA at build): printed on the error screen
    // (Etap 12e, lib/crash-report.ts) so a screenshot says which build crashed. Empty anywhere else.
    NEXT_PUBLIC_BUILD_SHA: process.env.VERCEL_GIT_COMMIT_SHA || '',
  },

  // Webpack configuration
  webpack: (config, { isServer, dev }) => {
    // Fix for wallet connect
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
      }
    }

    // Stub optional peer deps that MetaMask SDK / WalletConnect pull in
    config.resolve.alias = {
      ...config.resolve.alias,
      '@react-native-async-storage/async-storage': false,
      'pino-pretty': false,
    }

    // Disable persistent filesystem cache in dev on Windows to prevent
    // file-locking errors ("UNKNOWN: unknown error, open .next/static/chunks/...")
    // that occur when HMR tries to overwrite files still held by the OS.
    if (dev) {
      config.cache = false
    }

    return config
  },
}

module.exports = nextConfig