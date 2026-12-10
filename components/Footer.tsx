'use client'

import Link from 'next/link'
import { T, useI18n } from '@/lib/i18n'
import { safeExternalUrl } from '@/lib/validation'
import type { SiteBranding } from '@/lib/home-data'

type FooterProps = {
  branding?: Partial<SiteBranding>
}

export default function Footer({ branding: propBranding }: FooterProps = {}) {
  const { t, branding: ctxBranding } = useI18n()
  const googleReviewsUrl = safeExternalUrl(
    propBranding?.google_reviews_url || ctxBranding.google_reviews_url,
    'https://maps.google.com',
  )
  const instagramUrl = safeExternalUrl(
    propBranding?.instagram_url || ctxBranding.instagram_url,
    'https://instagram.com',
  )

  return (
    <footer className="footer" role="contentinfo">
      <span><T k="footer_tagline" /></span>
      <nav aria-label={t('footer_nav_aria')}>
        <Link href="/recomendaciones"><T k="footer_leave_review" /></Link>{' '}
        ·{' '}
        <a href={googleReviewsUrl} target="_blank" rel="noopener noreferrer">
          <T k="footer_google_reviews" />
        </a>{' '}
        ·{' '}
        <a href={instagramUrl} target="_blank" rel="noopener noreferrer">
          Instagram ↗
        </a>{' '}
        ·{' '}
        <Link href="/privacidad"><T k="footer_privacy_policy" /></Link>{' '}
        ·{' '}
        <Link href="/terminos"><T k="footer_terms_of_use" /></Link>
      </nav>
    </footer>
  )
}
