import type { Metadata } from 'next'
import Link from 'next/link'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import { getSiteBranding } from '@/lib/home-data'

export const revalidate = 120

export async function generateMetadata(): Promise<Metadata> {
  const { siteName } = await getSiteBranding()
  return {
    title: `Términos y Condiciones de Uso · ${siteName}`,
    description: `Términos y condiciones de uso de la carta digital interactiva, pedidos en mesa y domicilios de ${siteName}.`,
    alternates: {
      canonical: '/terminos',
    },
  }
}

export default async function TerminosPage() {
  const branding = await getSiteBranding()
  const {
    siteName,
    legal_company_name,
    legal_nit,
    business_address_street,
    business_address_city,
    legal_contact_email,
  } = branding

  const safeEmail = (legal_contact_email || '').replace(/[\r\n\s]/g, '')
  const mailtoHref = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(safeEmail) ? `mailto:${safeEmail}` : '#'

  return (
    <>
      <Header
        siteName={siteName}
        siteIconUrl={branding.siteIcon?.['180'] || branding.siteIcon?.['512']}
        instagramUrl={branding.instagram_url}
      />
      <main id="main-content" style={{ maxWidth: 840, margin: '0 auto', padding: '40px 20px 80px' }}>
        <div style={{ marginBottom: 24 }}>
          <Link href="/" className="btn btn-outline">
            ← Volver a la carta digital
          </Link>
        </div>

        <article
          style={{
            background: 'var(--surface-card)',
            border: '1px solid var(--border)',
            borderRadius: 20,
            padding: 'clamp(24px, 5vw, 44px)',
            boxShadow: 'var(--shadow-sm)',
            lineHeight: 1.7,
          }}
        >
          <span className="eyebrow">Condiciones del Servicio · Carta Digital Interactiva</span>
          <h1 style={{ fontSize: 'clamp(1.75rem, 3.5vw, 2.5rem)', margin: '8px 0 20px' }}>
            Términos y Condiciones de Uso
          </h1>
          <p style={{ color: 'var(--text-muted)', marginBottom: 28 }}>
            Bienvenido a la plataforma de carta digital y atención en mesa de <strong>{siteName}</strong> (operado por{' '}
            <strong>{legal_company_name}</strong>, NIT {legal_nit}, ubicado en {business_address_street}, {business_address_city}). Al navegar por el menú, escanear los códigos QR de las mesas, enviar comandas o publicar opiniones, aceptas los presentes Términos y Condiciones de Uso.
          </p>

          <section style={{ marginBottom: 28 }}>
            <h2 style={{ fontSize: '1.25rem', marginBottom: 10 }}>
              1. Objeto del Servicio
            </h2>
            <p style={{ color: 'var(--text-muted)' }}>
              Esta aplicación web progresiva (PWA) tiene como finalidad facilitar a los clientes y visitantes de{' '}
              <strong>{siteName}</strong> la consulta interactiva del catálogo de productos y promociones, el envío de comandas digitales desde las mesas habilitadas en el establecimiento, la solicitud de asistencia de mesero o cuenta en mesa, y la estructuración de pedidos a domicilio remitidos mediante WhatsApp.
            </p>
          </section>

          <section style={{ marginBottom: 28 }}>
            <h2 style={{ fontSize: '1.25rem', marginBottom: 10 }}>
              2. Precios, Disponibilidad e Imágenes de Referencia
            </h2>
            <ul style={{ paddingLeft: 20, color: 'var(--text-muted)' }}>
              <li>
                <strong>Moneda e impuestos:</strong> Todos los precios publicados en la carta digital están expresados en{' '}
                <strong>Pesos Colombianos (COP)</strong>.
              </li>
              <li>
                <strong>Disponibilidad en tiempo real:</strong> Los productos, preparaciones especiales y promociones están sujetos a disponibilidad de inventario en barra y cocina al momento de confirmar la comanda.
              </li>
              <li>
                <strong>Imágenes ilustrativas:</strong> Las fotografías de productos tienen fines ilustrativos y de referencia; la presentación final en mesa o empaque de domicilio puede presentar variaciones propias de la preparación artesanal.
              </li>
              <li>
                <strong>Pedidos a domicilio:</strong> El valor del transporte o domicilio no está incluido en el subtotal del carrito y será informado y confirmado directamente por el establecimiento vía WhatsApp según la cobertura y ubicación de entrega.
              </li>
            </ul>
          </section>

          <section style={{ marginBottom: 28 }}>
            <h2 style={{ fontSize: '1.25rem', marginBottom: 10 }}>
              3. Uso Adecuado de Códigos QR y Pedidos en Mesa
            </h2>
            <p style={{ color: 'var(--text-muted)' }}>
              El usuario se compromete a hacer un uso leal, responsable y de buena fe de las funciones interactivas del sistema. Queda estrictamente prohibido:
            </p>
            <ul style={{ paddingLeft: 20, color: 'var(--text-muted)' }}>
              <li>Enviar comandas o solicitudes de servicio falsas sin encontrarse físicamente en la mesa correspondiente o sin intención real de consumo.</li>
              <li>Utilizar scripts automatizados, bots, ataques de denegación de servicio o manipulación de tokens de mesa.</li>
              <li>Publicar en la sección de opiniones contenido difamatorio, ofensivo, ilegal o spam comercial. El establecimiento se reserva el derecho de moderar y descartar comentarios que vulneren la convivencia o la ley.</li>
            </ul>
          </section>

          <section style={{ marginBottom: 28 }}>
            <h2 style={{ fontSize: '1.25rem', marginBottom: 10 }}>
              4. Propiedad Intelectual y Licencia de Software
            </h2>
            <p style={{ color: 'var(--text-muted)' }}>
              <strong>Contenido del Establecimiento:</strong> Los nombres comerciales, logotipos, signos distintivos, descripciones gastronómicas y fotografías de productos exhibidos en esta carta digital son propiedad de{' '}
              <strong>{legal_company_name} ({siteName})</strong> o se utilizan bajo autorización de sus respectivos titulares.
            </p>
            <p style={{ color: 'var(--text-muted)' }}>
              <strong>Plataforma Tecnológica y Software:</strong> El motor de software, código fuente, arquitectura de base de datos, diseño de interfaz de usuario (UI/UX), flujos operativos en tiempo real y demás componentes tecnológicos de la plataforma son propiedad intelectual exclusiva de su autor y proveedor tecnológico, protegidos por la legislación colombiana sobre derechos de autor (Ley 23 de 1982 y Decisión Andina 351 de 1993) y tratados internacionales. Queda prohibida su reproducción, copia, redistribución, descompilación, ingeniería inversa o explotación comercial no autorizada.
            </p>
          </section>

          <section>
            <h2 style={{ fontSize: '1.25rem', marginBottom: 10 }}>
              5. Limitación de Responsabilidad y Enlaces Externos
            </h2>
            <p style={{ color: 'var(--text-muted)' }}>
              {siteName} procura mantener la plataforma disponible de forma continua; sin embargo, no garantiza la ausencia de interrupciones derivadas de fallas de conectividad a internet del usuario, mantenimiento programado o servicios externos de terceros (como WhatsApp, Google Maps o Instagram). Para cualquier duda o soporte relacionado con estos términos, puedes escribirnos a{' '}
              <a href={mailtoHref} style={{ textDecoration: 'underline', fontWeight: 600 }}>
                {legal_contact_email}
              </a>.
            </p>
          </section>
        </article>

        <div style={{ marginTop: 28, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <Link href="/" className="btn btn-outline">
            ← Volver a la carta digital
          </Link>
          <Link href="/privacidad" style={{ fontSize: '0.9rem', fontWeight: 600, textDecoration: 'underline' }}>
            Ver Política de Tratamiento de Datos Personales →
          </Link>
        </div>
      </main>
      <Footer branding={branding} />
    </>
  )
}

