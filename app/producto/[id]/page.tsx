import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import Header from '@/components/Header'
import HeroSection from '@/components/HeroSection'
import HomeClientSection from '@/components/HomeClientSection'
import VisitStrip from '@/components/VisitStrip'
import Footer from '@/components/Footer'
import {
  getInitialData,
  getProductById,
  getSiteBranding,
  getProductJsonLd,
  serializeJsonLd,
} from '@/lib/home-data'
import { SITE_URL } from '@/lib/site-url'

export const revalidate = 120

type ProductPageProps = {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { id } = await params
  const [product, branding] = await Promise.all([
    getProductById(id),
    getSiteBranding(),
  ])
  const { siteName, business_city_region, heroImageUrl } = branding

  if (!product) {
    return {
      title: `Producto no disponible | ${siteName}`,
      description: 'El producto solicitado no está disponible.',
    }
  }

  const title = `${product.name} | ${siteName}`
  const description =
    product.description ||
    `Disfruta de nuestros cafés especiales y delicias artesanales en ${business_city_region}.`
  const imageUrl = product.image_url || heroImageUrl || `${SITE_URL}/yarumo-cover-cafe-og.webp`
  const pageUrl = `${SITE_URL}/producto/${product.id}`

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: pageUrl,
      siteName,
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 630,
          alt: product.name,
        },
      ],
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [imageUrl],
    },
    alternates: {
      canonical: pageUrl,
    },
  }
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { id } = await params
  const product = await getProductById(id)

  if (!product) {
    notFound()
  }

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
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(getProductJsonLd(product, initialData)) }}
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
          initialItemId={product.id}
        />
        <VisitStrip branding={initialData} />
      </main>
      <Footer branding={initialData} />
    </>
  )
}
