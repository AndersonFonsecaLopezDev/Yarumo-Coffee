import type { MetadataRoute } from 'next'
import { getSiteBranding } from '@/lib/home-data'
import { isValidHexColor } from '@/lib/validation'

function buildShortName(name: string): string {
  const trimmed = name.trim()
  if (trimmed.length <= 12) return trimmed
  const firstWord = trimmed.split(/\s+/)[0] || trimmed
  if (firstWord.length <= 12) return firstWord
  return trimmed.slice(0, 12).trim()
}

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { siteName, siteIcon, business_city_region, brand_primary_color } = await getSiteBranding()
  const cleanName = siteName || 'Yarumo Coffee'
  const shortName = buildShortName(cleanName)
  const themeColor = isValidHexColor(brand_primary_color) ? brand_primary_color!.trim() : '#18362f'
  const region = business_city_region || 'Armenia, Quindío'

  return {
    name: `${cleanName} · Menú Digital`,
    short_name: shortName,
    description: `Menú digital y atención en mesa de ${cleanName} en ${region}.`,
    start_url: '/?source=pwa',
    display: 'standalone',
    background_color: themeColor,
    theme_color: themeColor,
    orientation: 'portrait',
    icons: [
      {
        src: siteIcon['192'] || '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: siteIcon['512'] || '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  }
}
