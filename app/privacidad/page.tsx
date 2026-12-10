import type { Metadata } from 'next'
import Link from 'next/link'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import { getSiteBranding } from '@/lib/home-data'

export const revalidate = 120

export async function generateMetadata(): Promise<Metadata> {
  const { siteName } = await getSiteBranding()
  return {
    title: `Política de Tratamiento de Datos Personales y Privacidad · ${siteName}`,
    description: `Política de Tratamiento de Datos Personales y Privacidad de ${siteName} en cumplimiento de la Ley 1581 de 2012 y el Decreto 1377 de 2013 (Colombia).`,
    alternates: {
      canonical: '/privacidad',
    },
  }
}

export default async function PrivacidadPage() {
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
          <span className="eyebrow">Cumplimiento Legal · Ley 1581 de 2012 (Colombia)</span>
          <h1 style={{ fontSize: 'clamp(1.75rem, 3.5vw, 2.5rem)', margin: '8px 0 20px' }}>
            Política de Tratamiento de Datos Personales y Privacidad
          </h1>
          <p style={{ color: 'var(--text-muted)', marginBottom: 28 }}>
            En cumplimiento de lo dispuesto por el artículo 15 de la Constitución Política de Colombia, la{' '}
            <strong>Ley Estatutaria 1581 de 2012</strong>, el <strong>Decreto Reglamentario 1377 de 2013</strong> (compilado en el Decreto Único 1074 de 2015) y demás normas concordantes sobre Habeas Data,{' '}
            <strong>{siteName}</strong> informa a sus clientes, comensales, usuarios y colaboradores los lineamientos bajo los cuales recolecta, almacena, utiliza y protege sus datos personales.
          </p>

          <section style={{ marginBottom: 28 }}>
            <h2 style={{ fontSize: '1.25rem', marginBottom: 10 }}>
              1. Identificación del Responsable y del Encargado del Tratamiento
            </h2>
            <p>
              <strong>Responsable del Tratamiento (El Establecimiento):</strong>
            </p>
            <ul style={{ paddingLeft: 20, color: 'var(--text-muted)' }}>
              <li><strong>Nombre comercial:</strong> {siteName}</li>
              <li><strong>Razón social / Propietario:</strong> {legal_company_name}</li>
              <li><strong>NIT / Identificación tributaria:</strong> {legal_nit}</li>
              <li><strong>Domicilio y dirección física:</strong> {business_address_street}, {business_address_city}</li>
              <li><strong>Correo electrónico para Habeas Data:</strong>{' '}
                <a href={mailtoHref} style={{ textDecoration: 'underline', fontWeight: 600 }}>
                  {legal_contact_email}
                </a>
              </li>
            </ul>
            <p style={{ color: 'var(--text-muted)' }}>
              <strong>Encargado Tecnológico:</strong> La infraestructura de carta digital interactiva, alojamiento en la nube y base de datos opera como plataforma tecnológica de software como servicio (SaaS) administrada, actuando exclusivamente bajo las instrucciones y parámetros de seguridad definidos por el Establecimiento Responsable.
            </p>
          </section>

          <section style={{ marginBottom: 28 }}>
            <h2 style={{ fontSize: '1.25rem', marginBottom: 10 }}>
              2. Datos Personales Recolectados
            </h2>
            <p style={{ color: 'var(--text-muted)' }}>
              La plataforma recolecta únicamente los datos estrictamente necesarios según la interacción elegida por el usuario:
            </p>
            <ul style={{ paddingLeft: 20, color: 'var(--text-muted)' }}>
              <li>
                <strong>Pedidos en mesa y llamadas de servicio:</strong> Identificador de mesa vinculada por código QR, productos seleccionados, notas de preparación y estado operativo de la comanda (no requiere registro de datos personales identificables del comensal).
              </li>
              <li>
                <strong>Pedidos a domicilio por WhatsApp:</strong> Nombre completo del destinatario, dirección de entrega, teléfono de contacto y preferencia de medio de pago suministrados voluntariamente para despachar el pedido.
              </li>
              <li>
                <strong>Opiniones y recomendaciones voluntarias:</strong> Nombre o alias que el usuario decida mostrar públicamente, calificación en estrellas, número de mesa opcional y comentario sobre la experiencia.
              </li>
              <li>
                <strong>Personal autorizado (Panel <code>/staff</code>):</strong> Correo electrónico, credenciales cifradas de autenticación y rol operativo asignado por la administración del establecimiento.
              </li>
              <li>
                <strong>Cookies técnicas y almacenamiento local (LocalStorage):</strong> Preferencias estrictamente funcionales en el navegador del dispositivo (idioma Español/Inglés, tema visual claro/oscuro, productos en el carrito activo y recordatorio opcional de datos de entrega en el propio dispositivo del usuario).
              </li>
            </ul>
          </section>

          <section style={{ marginBottom: 28 }}>
            <h2 style={{ fontSize: '1.25rem', marginBottom: 10 }}>
              3. Finalidad del Tratamiento
            </h2>
            <p style={{ color: 'var(--text-muted)' }}>
              Los datos recolectados serán tratados exclusivamente para las siguientes finalidades legítimas:
            </p>
            <ul style={{ paddingLeft: 20, color: 'var(--text-muted)' }}>
              <li>Gestionar, preparar y entregar las comandas solicitadas en mesa o en barra dentro del establecimiento.</li>
              <li>Atender oportunamente las solicitudes de llamado a mesero o solicitud de cuenta generadas desde las mesas activas.</li>
              <li>Estructurar y facilitar el envío de pedidos a domicilio a través del canal oficial de WhatsApp del establecimiento.</li>
              <li>Moderar y publicar las reseñas, calificaciones y recomendaciones enviadas voluntariamente por los clientes.</li>
              <li>Garantizar la seguridad informática, prevención de fraude o spam (mediante controles de frecuencia y validación de sesión) y control de acceso del personal autorizado.</li>
            </ul>
            <p style={{ color: 'var(--text-muted)' }}>
              En ningún caso {siteName} comercializa, vende, alquila ni cede bases de datos personales a terceros con fines publicitarios no autorizados.
            </p>
          </section>

          <section style={{ marginBottom: 28 }}>
            <h2 style={{ fontSize: '1.25rem', marginBottom: 10 }}>
              4. Derechos de los Titulares de los Datos (Habeas Data)
            </h2>
            <p style={{ color: 'var(--text-muted)' }}>
              De conformidad con el artículo 8 de la Ley 1581 de 2012, el Titular de los datos personales tiene los siguientes derechos:
            </p>
            <ul style={{ paddingLeft: 20, color: 'var(--text-muted)' }}>
              <li>Conocer, actualizar y rectificar sus datos personales frente al Responsable o Encargado del Tratamiento.</li>
              <li>Solicitar prueba de la autorización otorgada, salvo cuando expresamente se exceptúe como requisito para el Tratamiento.</li>
              <li>Ser informado, previa solicitud, respecto del uso que se le ha dado a sus datos personales.</li>
              <li>Presentar ante la Superintendencia de Industria y Comercio (SIC) quejas por infracciones a lo dispuesto en la Ley 1581 de 2012, una vez agotado el trámite de consulta o reclamo directo ante el establecimiento.</li>
              <li>Revocar la autorización y/o solicitar la supresión del dato cuando en el Tratamiento no se respeten los principios, derechos y garantías constitucionales y legales.</li>
              <li>Acceder en forma gratuita a sus datos personales que hayan sido objeto de Tratamiento.</li>
            </ul>
          </section>

          <section style={{ marginBottom: 28 }}>
            <h2 style={{ fontSize: '1.25rem', marginBottom: 10 }}>
              5. Procedimiento y Canal de Atención de Peticiones, Quejas y Reclamos (PQR)
            </h2>
            <p style={{ color: 'var(--text-muted)' }}>
              Para ejercer sus derechos de consulta, actualización, rectificación, supresión de datos (por ejemplo, eliminación de una reseña publicada) o revocatoria de autorización, el Titular puede enviar su solicitud al canal oficial de privacidad:
            </p>
            <div
              style={{
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 12,
                padding: 16,
                margin: '12px 0',
              }}
            >
              <div><strong>Correo electrónico de contacto:</strong> <a href={mailtoHref} style={{ textDecoration: 'underline' }}>{legal_contact_email}</a></div>
              <div><strong>Atención presencial:</strong> {business_address_street}, {business_address_city}</div>
            </div>
            <p style={{ color: 'var(--text-muted)' }}>
              Las consultas serán atendidas en un término máximo de diez (10) días hábiles contados a partir de la fecha de recibo, y los reclamos en un término máximo de quince (15) días hábiles, conforme a los artículos 14 y 15 de la Ley 1581 de 2012.
            </p>
          </section>

          <section>
            <h2 style={{ fontSize: '1.25rem', marginBottom: 10 }}>
              6. Vigencia de la Política y Última Actualización
            </h2>
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>
              La presente Política de Tratamiento de Datos Personales rige a partir de su publicación y los datos suministrados se conservarán únicamente durante el tiempo razonable y necesario para cumplir las finalidades operativas y legales aquí descritas.{' '}
              <strong>Última actualización:</strong> Noviembre de 2026.
            </p>
          </section>
        </article>

        <div style={{ marginTop: 28, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <Link href="/" className="btn btn-outline">
            ← Volver a la carta digital
          </Link>
          <Link href="/terminos" style={{ fontSize: '0.9rem', fontWeight: 600, textDecoration: 'underline' }}>
            Ver Términos y Condiciones de Uso →
          </Link>
        </div>
      </main>
      <Footer branding={branding} />
    </>
  )
}

