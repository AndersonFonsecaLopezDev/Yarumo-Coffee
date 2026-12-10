import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site-url'
import { createPublicClient } from '@/lib/supabase/public'

export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: `${SITE_URL}/recomendaciones`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/privacidad`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.4,
    },
    {
      url: `${SITE_URL}/terminos`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.4,
    },
  ]

  try {
    const supabase = createPublicClient()
    const { data, error } = await supabase
      .from('menu_items')
      .select('id, updated_at')
      .eq('available', true)
      .order('sort_order', { ascending: true })
      .limit(500)

    if (error || !data) {
      return staticEntries
    }

    const productEntries: MetadataRoute.Sitemap = data.map((item) => ({
      url: `${SITE_URL}/producto/${encodeURIComponent(item.id)}`,
      lastModified: item.updated_at ? new Date(item.updated_at) : new Date(),
      changeFrequency: 'weekly',
      priority: 0.7,
    }))

    return [...staticEntries, ...productEntries]
  } catch {
    return staticEntries
  }
}
