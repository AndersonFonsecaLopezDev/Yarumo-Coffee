import Header from '@/components/Header'
import HeroSection from '@/components/HeroSection'
import HomeClientSection from '@/components/HomeClientSection'
import VisitStrip from '@/components/VisitStrip'
import Footer from '@/components/Footer'
import { getInitialData, getCafeJsonLd } from '@/lib/home-data'

// Revalidación estática ISR cada 120 segundos
export const revalidate = 120

export default async function Home() {
  const initialData = await getInitialData()
  const {
    menu,
    categories,
    promotions,
    heroImageUrl,
    whatsappDeliveryNumber,
    siteName,
    siteIcon,
    estimatedWaitTime,
  } = initialData

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(getCafeJsonLd(initialData)) }}
      />
      <Header
        siteName={siteName}
        siteIconUrl={siteIcon?.['180'] || siteIcon?.['512']}
        instagramUrl={initialData.instagram_url}
      />
      <main id="main-content">
        <HeroSection heroImageUrl={heroImageUrl} siteName={siteName} branding={initialData} />
        <HomeClientSection
          initialMenu={menu}
          initialCategories={categories}
          initialPromotions={promotions}
          whatsappDeliveryNumber={whatsappDeliveryNumber}
          estimatedWaitTime={estimatedWaitTime}
        />
        <VisitStrip branding={initialData} />
      </main>
      <Footer branding={initialData} />
    </>
  )
}
