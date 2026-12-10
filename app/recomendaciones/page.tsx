import Header from '@/components/Header'
import Footer from '@/components/Footer'
import RecommendationForm from '@/components/RecommendationForm'
import { createPublicClient } from '@/lib/supabase/public'
import { getSiteBranding } from '@/lib/home-data'
import { safeExternalUrl } from '@/lib/validation'
import { T } from '@/lib/i18n'
import type { Metadata } from 'next'

export const revalidate = 60

export async function generateMetadata(): Promise<Metadata> {
  const { siteName } = await getSiteBranding()
  return {
    title: `Opiniones y Recomendaciones · ${siteName}`,
    description: `Lee las experiencias de nuestros clientes y déjanos tu opinión sobre el café y la atención en ${siteName}.`,
    alternates: {
      canonical: '/recomendaciones',
    },
  }
}

type Recommendation = {
  id: string
  name: string
  rating: number
  comment: string
  table_number: string | null
  created_at: string
}

async function getPublishedRecommendations(): Promise<Recommendation[]> {
  try {
    const supabase = createPublicClient()
    const { data, error } = await supabase
      .from('recommendations')
      .select('id, name, rating, comment, table_number, created_at')
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(50)

    if (error) {
      console.error('Error loading published recommendations:', error.message)
      return []
    }
    return (data || []) as Recommendation[]
  } catch (err) {
    console.error('Unexpected error loading recommendations:', err)
    return []
  }
}

export default async function RecomendacionesPage() {
  const [recommendations, branding] = await Promise.all([
    getPublishedRecommendations(),
    getSiteBranding(),
  ])

  return (
    <>
      <Header
        siteName={branding.siteName}
        siteIconUrl={branding.siteIcon?.['180'] || branding.siteIcon?.['512']}
        instagramUrl={branding.instagram_url}
      />
      <main id="main-content" style={{ maxWidth: 1080, margin: '0 auto', padding: '40px 20px 80px' }}>
        <div style={{ textAlign: 'center', marginBottom: 40 }}>
          <span className="eyebrow"><T k="rec_eyebrow" /></span>
          <h1 style={{ fontSize: 'clamp(2rem, 4vw, 3rem)', margin: '8px 0 12px' }}>
            <T k="rec_page_title" />
          </h1>
          <p style={{ maxWidth: 560, margin: '0 auto', color: 'var(--text-muted)' }}>
            <T k="rec_page_desc" />
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 36, alignItems: 'start' }}>
          {/* Formulario interactivo en cliente */}
          <RecommendationForm />

          {/* Lista de recomendaciones renderizada en servidor */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h2 style={{ fontSize: '1.4rem', margin: 0 }}>
                <T k="rec_recent_title_prefix" /> ({recommendations.length})
              </h2>
              <a
                href={safeExternalUrl(branding.google_reviews_url, 'https://maps.google.com')}
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: '0.85rem', color: 'var(--orange)', fontWeight: 700 }}
              >
                Google Reviews ↗
              </a>
            </div>

            {recommendations.length === 0 ? (
              <div style={{ padding: 32, textAlign: 'center', background: 'var(--surface-card)', borderRadius: 16, border: '1px solid var(--border)', color: 'var(--text-muted)' }}>
                <T k="rec_empty" />
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {recommendations.map((rec) => {
                  const clampedRating = Math.min(5, Math.max(0, Math.round(Number(rec.rating) || 0)))
                  return (
                  <article
                    key={rec.id}
                    style={{
                      background: 'var(--surface-card)',
                      border: '1px solid var(--border)',
                      borderRadius: 16,
                      padding: 18,
                      boxShadow: 'var(--shadow-sm)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                      <div>
                        <strong style={{ fontSize: '1rem', display: 'block' }}>{rec.name}</strong>
                        {rec.table_number && (
                          <small style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                            <T k="rec_table_prefix" /> {rec.table_number}
                          </small>
                        )}
                      </div>
                      <div style={{ color: 'var(--orange)', fontSize: '0.9rem' }} aria-label={`${clampedRating} / 5`}>
                        {'★'.repeat(clampedRating)}{'☆'.repeat(5 - clampedRating)}
                      </div>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                      {rec.comment}
                    </p>
                  </article>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </main>
      <Footer branding={branding} />
    </>
  )
}
