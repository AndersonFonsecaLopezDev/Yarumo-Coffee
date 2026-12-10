'use client'

import { T, useI18n } from '@/lib/i18n'
import { safeExternalUrl } from '@/lib/validation'
import type { SiteBranding } from '@/lib/home-data'

type VisitStripProps = {
  branding?: Partial<SiteBranding>
}

export default function VisitStrip({ branding: propBranding }: VisitStripProps = {}) {
  const { t, branding: ctxBranding } = useI18n()
  const googleMapsUrl = safeExternalUrl(
    propBranding?.google_maps_url || ctxBranding.google_maps_url,
    'https://maps.google.com',
  )
  const weekdaysSchedule = propBranding?.business_schedule_weekdays || ctxBranding.business_schedule_weekdays
  const sundaySchedule = propBranding?.business_schedule_sunday || ctxBranding.business_schedule_sunday

  return (
    <section className="visit-strip" id="visitanos" aria-label={t('visit_aria')}>
      <div>
        <span className="eyebrow"><T k="visit_eyebrow" /></span>
        <h2>
          <T k="visit_title_1" /><br />
          <em><T k="visit_title_2" /></em>
        </h2>
      </div>
      <div>
        <p>
          <T k="visit_address_line1" /><br />
          <T k="visit_address_line2" />
        </p>
        {(weekdaysSchedule || sundaySchedule) && (
          <p style={{ fontSize: '0.85rem', opacity: 0.85, marginTop: 8, marginBottom: 12 }}>
            {weekdaysSchedule && <span>{weekdaysSchedule}</span>}
            {weekdaysSchedule && sundaySchedule && <br />}
            {sundaySchedule && <span>{sundaySchedule}</span>}
          </p>
        )}
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          <T k="visit_maps_cta" />
        </a>
      </div>
    </section>
  )
}
