import type { NextConfig } from 'next'
import { withSentryConfig } from '@sentry/nextjs/config'

const isDev = process.env.NODE_ENV !== 'production'

// TODO(security): Plan de migración de CSP para script-src de 'unsafe-inline' a nonces criptográficos por solicitud
// cuando se adopte Partial Prerendering (PPR) sin perder ISR en RootLayout.
const scriptSrc = isDev
  ? "'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https://va.vercel-scripts.com https://www.gstatic.com"
  : "'self' 'unsafe-inline' 'wasm-unsafe-eval' https://va.vercel-scripts.com https://www.gstatic.com"

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), xr-spatial-tracking=(self), microphone=(), geolocation=()' },
  {
    key: 'Content-Security-Policy',
    value: `default-src 'self'; font-src 'self' data:; object-src 'none'; worker-src 'self' blob:; manifest-src 'self'; img-src 'self' data: blob: https://*.supabase.co; style-src 'self' 'unsafe-inline'; script-src ${scriptSrc}; connect-src 'self' blob: data: https://*.supabase.co wss://*.supabase.co https://www.gstatic.com https://*.sentry.io https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://va.vercel-scripts.com https://*.vercel-insights.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`,
  },
  ...(!isDev
    ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' }]
    : []),
]

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 31536000,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
      {
        source: '/models/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
    ]
  },
}

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  silent: !process.env.CI,
  widenClientFileUpload: true,
})
