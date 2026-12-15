'use client'

import Image from 'next/image'
import { useI18n } from '@/lib/i18n'
import type { Promotion } from '@/lib/types'

export type { Promotion }

type PromotionsSectionProps = {
  promotions: Promotion[]
  onSelectProduct?: (menuItemId: string) => void
}

export default function PromotionsSection({
  promotions,
  onSelectProduct,
}: PromotionsSectionProps) {
  const { language, t } = useI18n()

  if (!promotions || promotions.length === 0) return null

  return (
    <section className="promotions-section" aria-label={language === 'en' ? 'Featured & promotions' : 'Promociones y destacados'}>
      <div className="promotions-grid">
        {promotions.map((promo) => {
          const displayTitle = language === 'en' && promo.title_en ? promo.title_en : promo.title
          const displayDesc = language === 'en' && promo.description_en ? promo.description_en : promo.description
          const linkedId = promo.linked_menu_item_id
          const isActionable = Boolean(linkedId && onSelectProduct)

          return (
            <article
              key={promo.id}
              className={`promo-card ${isActionable ? 'promo-card-interactive' : ''}`}
            >
              {promo.badge_text && (
                <span className="promo-badge">{promo.badge_text}</span>
              )}
              {promo.image_url && (
                <div className="promo-card-thumb">
                  <Image
                    src={promo.image_url}
                    alt={displayTitle}
                    fill
                    sizes="76px"
                    style={{ objectFit: 'cover' }}
                    loading="lazy"
                  />
                </div>
              )}
              <div className="promo-card-body">
                <h3>{displayTitle}</h3>
                {displayDesc && <p>{displayDesc}</p>}
                {isActionable && linkedId && (
                  <button
                    type="button"
                    className="promo-card-cta"
                    onClick={() => onSelectProduct?.(linkedId)}
                  >
                    {t('promo_view_product')}
                  </button>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
