import type { Metadata, Viewport } from 'next'
import type { CSSProperties } from 'react'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'
import { fontSerif, fontSans } from '@/app/fonts'
import { SITE_URL } from '@/lib/site-url'
import { SITE_CONFIG } from '@/lib/site-config'
import { getSiteBranding } from '@/lib/home-data'
import { isValidHexColor } from '@/lib/validation'
import ServiceWorkerRegister from '@/components/ServiceWorkerRegister'
import { I18nProvider, T } from '@/lib/i18n'

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f7f1e8' },
    { media: '(prefers-color-scheme: dark)', color: '#12211c' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
}

export async function generateMetadata(): Promise<Metadata> {
  const {
    siteName,
    siteIcon,
    business_city_region,
    business_description_es,
    heroImageUrl,
  } = await getSiteBranding()

  const pageTitle = `${siteName} · Menú Digital y Atención en Mesa`
  const pageDescription =
    business_description_es ||
    `Menú digital y atención en mesa de ${siteName} en ${business_city_region}. Pide a tu mesa o a domicilio con café especial de origen.`
  const ogImage = heroImageUrl || '/yarumo-cover-cafe-og.webp'

  return {
    metadataBase: new URL(SITE_URL),
    title: pageTitle,
    description: pageDescription,
    manifest: '/manifest.webmanifest',
    icons: {
      icon: [{ url: siteIcon['32'] || '/icon-32.png', sizes: '32x32', type: 'image/png' }],
      shortcut: siteIcon['32'] || '/icon-32.png',
      apple: [{ url: siteIcon['180'] || '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    },
    openGraph: {
      title: pageTitle,
      description: pageDescription,
      url: SITE_URL,
      siteName,
      images: [{ url: ogImage, width: 1200, height: 630, alt: `Portada de ${siteName}` }],
      locale: 'es_CO',
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: pageTitle,
      description: pageDescription,
      images: [ogImage],
    },
  }
}

const themeScript = `(function() {
  try {
    var stored = localStorage.getItem('yarumo-theme');
    var theme = (stored === 'light' || stored === 'dark')
      ? stored
      : (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', theme);
    if (stored === 'light' || stored === 'dark') {
      var color = theme === 'dark' ? '#12211c' : '#f7f1e8';
      var metas = document.querySelectorAll('meta[name="theme-color"]');
      metas.forEach(function(m) { m.setAttribute('content', color); });
    }
  } catch (e) {}
})();`

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const branding = await getSiteBranding()

  const customVars: Record<string, string> = {}
  if (isValidHexColor(branding.brand_primary_color)) {
    const primary = branding.brand_primary_color!.trim()
    customVars['--brand-primary'] = primary
    if (primary.toLowerCase() !== SITE_CONFIG.colors.primary.toLowerCase()) {
      customVars['--ink'] = primary
    }
  }
  if (isValidHexColor(branding.brand_accent_color)) {
    const accent = branding.brand_accent_color!.trim()
    customVars['--brand-accent'] = accent
    if (accent.toLowerCase() !== SITE_CONFIG.colors.accent.toLowerCase()) {
      customVars['--orange'] = accent
    }
  }

  return (
    <html
      lang="es"
      className={`${fontSerif.variable} ${fontSans.variable}`}
      style={Object.keys(customVars).length > 0 ? (customVars as CSSProperties) : undefined}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <I18nProvider branding={branding}>
          <a href="#main-content" className="skip-link"><T k="skip_link" /></a>
          {children}
          {process.env.VERCEL === '1' && <Analytics />}
          <ServiceWorkerRegister />
        </I18nProvider>
      </body>
    </html>
  )
}
