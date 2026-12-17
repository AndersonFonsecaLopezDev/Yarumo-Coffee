'use client'

import { useState, useMemo } from 'react'

type HelpTopic = {
  id: string
  category: 'orders' | 'menu' | 'ar3d' | 'qr' | 'promotions' | 'reviews' | 'settings' | 'faq'
  title: string
  badge: string
  summary: string
  steps: string[]
  tips?: string[]
}

const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'orders-flow',
    category: 'orders',
    title: 'Flujo de Comandas y Pedidos en Mesa',
    badge: 'Operación Diaria',
    summary: 'Cómo recibir, preparar, cobrar y entregar los pedidos realizados por los clientes desde el código QR.',
    steps: [
      'Entrada del pedido: Cuando un cliente pide desde su celular, la comanda aparece al instante en "Actividad" en estado "Pendiente" y suena la alerta sonora (puedes silenciarla con la campana del encabezado).',
      'Recibir comanda: El barista o mesero toca "Recibir" para confirmar que vio el pedido. El cliente ve el cambio en tiempo real.',
      'Pasar a preparación: Al iniciar la preparación, toca "A preparación". El cliente visualiza el progreso junto al tiempo estimado de espera.',
      'Entregar y registrar pago: Al llevar el pedido a la mesa, toca "Entregar ✓" y selecciona el método de pago (Efectivo, Transferencia o Tarjeta) para que sume al cierre de caja.',
      'Cancelar comanda: Si un producto se agotó o el cliente cancela, usa el botón "✕" y confirma la cancelación.',
    ],
    tips: [
      'Las comandas se sincronizan en vivo vía WebSockets de Supabase sin recargar la página.',
      'Usa el selector segmentado (Todo / Comandas / Solicitudes) y los filtros de estado, mesa y método de pago para enfocarte en lo pendiente.',
    ],
  },
  {
    id: 'daily-sales-manual',
    category: 'orders',
    title: 'Comandas Manuales, Pagos y Cierre de Caja',
    badge: 'Caja y Ventas',
    summary: 'Cómo tomar pedidos directos en barra o mesa y exportar el resumen diario de ventas.',
    steps: [
      'Tomar comanda manual: En "Actividad", haz clic en "+ Solicitar comanda manual", elige la mesa, agrega los productos (con notas o variantes) y confirma el pedido.',
      'Cambiar método de pago: Desde cada tarjeta de comanda puedes actualizar o corregir el método de pago (Efectivo, Transferencia, Tarjeta o Sin definir) en cualquier momento.',
      'Consultar cierre diario: En el panel "Resumen de Ventas Diarias" (zona horaria America/Bogotá) selecciona la fecha para ver el total vendido y el desglose por medio de pago.',
      'Imprimir o exportar: Usa "Imprimir reporte" para generar la vista imprimible / PDF, o "CSV" para descargar la tabla de ventas del día en Excel.',
    ],
    tips: [
      'Solo las comandas marcadas como "Entregado" se contabilizan en el Resumen de Ventas Diarias.',
    ],
  },
  {
    id: 'service-requests',
    category: 'orders',
    title: 'Llamados de Mesero y Solicitudes de Cuenta',
    badge: 'Atención al Cliente',
    summary: 'Cómo gestionar cuando un comensal solicita asistencia o pide la cuenta desde su mesa.',
    steps: [
      'Alerta de servicio: En la sección "Llamados y Cuentas" de "Actividad" verás tarjetas con el número de mesa, el tipo de solicitud (Llamar mesero o Pide la cuenta) y el tiempo transcurrido.',
      'Tomar pedido rápido: Si el cliente llamó al mesero para ordenar, puedes tocar "+ Pedido" directamente en la tarjeta para abrir una comanda manual ya vinculada a esa mesa.',
      'Marcar como atendido: Una vez atendida la mesa, presiona "Atendido ✓" para archivar la solicitud y mantener despejada la vista.',
    ],
    tips: [
      'Las solicitudes de cuenta tienen prioridad alta: acércate con el datáfono o el detalle de pago de inmediato.',
      'Si una solicitud supera los 5 minutos sin atención, su indicador de espera se resalta visualmente.',
    ],
  },
  {
    id: 'menu-crud',
    category: 'menu',
    title: 'Productos del Menú, Acciones Masivas e Impresión',
    badge: 'Catálogo',
    summary: 'Cómo crear y editar productos, alternar disponibilidad, aplicar acciones en lote e imprimir la carta física.',
    steps: [
      'Crear o editar producto: En "Menú", llena el formulario lateral con nombre, descripción, precio en COP, categoría, orden numérico y foto principal (WebP, JPG o PNG, máx. 5 MB).',
      'Disponibilidad rápida: En la lista de productos (vista en Tarjetas o Tabla), haz clic en "Disponible" / "Agotado" para pausar o reactivar un ítem al instante sin borrarlo.',
      'Acciones masivas: Marca las casillas de varios productos (o "Seleccionar todos") para activarlos, agotarlos o eliminarlos en lote.',
      'Imprimir carta física: Usa el botón "Imprimir Carta" en la parte superior derecha para abrir la vista previa lista para imprimir o guardar en PDF.',
    ],
    tips: [
      'El campo "Orden" determina la posición numérica del producto dentro de su categoría.',
      'Las fotos con relación 4:3 o cuadradas y buena luz natural se ven mejor en dispositivos móviles.',
    ],
  },
  {
    id: 'menu-variants',
    category: 'menu',
    title: 'Variantes y Opciones de Producto',
    badge: 'Personalización',
    summary: 'Cómo configurar tamaños, tipos de leche, temperaturas o adiciones con recargo opcional por producto.',
    steps: [
      'Abrir configurador: En la pestaña "Menú", haz clic en "⚙ Variantes" en el producto que deseas personalizar.',
      'Crear grupo de opciones: Define el nombre del grupo (ej: "Tipo de leche", "Tamaño", "Adiciones"), si es obligatorio u opcional, y si permite selección única o múltiple.',
      'Agregar opciones y precios: Añade cada alternativa con su recargo adicional en COP (0 si no tiene costo extra) y guarda los cambios.',
      'Verificar en carta: Al tocar el producto en el menú público, el cliente podrá elegir sus opciones y el precio final se calculará automáticamente.',
    ],
  },
  {
    id: 'ar-3d-capture',
    category: 'ar3d',
    title: 'Modelado 3D y Realidad Aumentada ("Ver en tu mesa")',
    badge: '3D y AR',
    summary: 'Cómo escanear, escalar y optimizar modelos 3D reales de tus productos para que los clientes los vean a tamaño real sobre su mesa.',
    steps: [
      'Priorizar productos ideales: Comienza con 5 a 8 productos estrella con volumen y textura rica (croissants, tortas, brownies, pizzetas, cappuccino con arte latte, sándwiches). Evita al inicio botellas o vasos de vidrio transparente.',
      'Escanear el producto: Usa apps como Polycam, KIRI Engine, Luma AI o Apple Object Capture (iPhone Pro). Captura de 60 a 100 fotos rodeando el producto en 3 alturas (bajo ~15°, medio ~45° y cenital ~80°) sobre una superficie mate y con luz natural difusa sin flash.',
      'Limpiar y ajustar escala real en Blender: Elimina restos de la mesa, configura unidades métricas en metros y ajusta el tamaño exacto medido con regla (ej: plato de cappuccino ~0.14 m, croissant ~0.15 m, pizzeta ~0.28 m). Aplica escala (Ctrl + A → Scale) y apoya la base exactamente en Y = 0 al exportar a .glb.',
      'Comprimir para carga rápida: Optimiza con gltf-transform usando compresión Draco o Meshopt y texturas WebP de máximo 1024 px. El archivo .glb debe pesar menos de 3 MB (ideal < 1.5 MB).',
      'Generar .usdz para iPhone (opcional pero recomendado): Convierte el .glb con Apple Reality Converter (macOS), Blender 4+ o expórtalo directo desde Polycam/Luma AI (peso máximo 5 MB, ideal < 2.5 MB).',
    ],
    tips: [
      'Si no subes .usdz, el visor genera una conversión automática en iOS desde el .glb, pero subir el .usdz mejora los materiales y acelera la carga en iPhone.',
      'Consulta el archivo GUIA_MODELOS_3D.md del proyecto para ver los comandos exactos de gltf-transform y la consulta SQL de analíticas AR.',
    ],
  },
  {
    id: 'ar-3d-upload',
    category: 'ar3d',
    title: 'Subir Modelos 3D (.glb / .usdz) y Probar en Celular',
    badge: '3D y AR',
    summary: 'Cómo vincular archivos 3D a un producto desde el panel administrativo y verificar la experiencia en iPhone y Android.',
    steps: [
      'Editar el producto: Ingresa con rol owner o manager a la pestaña "Menú" y haz clic en "Editar" en el producto correspondiente.',
      'Abrir sección 3D: Despliega la sección "Realidad Aumentada 3D (\'Ver en tu mesa\') — Opcional" dentro del formulario del producto.',
      'Cargar archivos: Sube tu archivo .glb (obligatorio para activar el visor) y opcionalmente el archivo .usdz para iPhone. El sistema los almacena automáticamente en el bucket público "product-models" con caché optimizada.',
      'Guardar y probar: Haz clic en "Actualizar". En Android (Chrome) abre el botón "Ver en tu mesa" para probar WebXR / Scene Viewer; en iPhone (Safari) verifica AR Quick Look; en escritorio se mostrará el visor 3D interactivo para rotar y hacer zoom.',
    ],
    tips: [
      'Antes de publicar, comprueba sobre una mesa física que el producto no flote ni se hunda (base en y = 0) y que su tamaño coincida con el real.',
      'Mantén siempre una buena fotografía principal en el producto, ya que sirve como póster de carga y respaldo visual.',
    ],
  },
  {
    id: 'categories-management',
    category: 'menu',
    title: 'Organización de Categorías y Pestañas',
    badge: 'Navegación',
    summary: 'Cómo crear nuevas secciones (ej: Temporada, Repostería, Filtrados) y controlar el orden en la carta.',
    steps: [
      'Ir a "Categorías": Encontrarás el listado de secciones activas del menú.',
      'Crear o editar: Define el nombre de la categoría y su orden numérico de aparición.',
      'Activar o desactivar: Si una sección es temporal, puedes desactivarla para ocultarla junto con sus productos sin eliminarlos.',
    ],
    tips: [
      'Las categorías con menor número de orden aparecen primero de izquierda a derecha en la carta del cliente.',
    ],
  },
  {
    id: 'promotions-tab',
    category: 'promotions',
    title: 'Creación de Promociones y Combos',
    badge: 'Marketing',
    summary: 'Cómo publicar ofertas destacadas visibles en la parte superior del menú digital.',
    steps: [
      'Nueva promoción: En la pestaña "Promociones", completa el formulario con título llamativo (ej: "Tarde de Café & Croissant"), descripción y etiqueta destacada (ej: "2x1", "Especial").',
      'Vincular producto: Asocia la promoción a un producto existente para que el cliente pueda añadirlo al carrito en un toque.',
      'Programar vigencia: Configura fechas opcionales de inicio y fin, y activa o pausa la promoción cuando lo necesites.',
    ],
  },
  {
    id: 'recommendations-moderation',
    category: 'reviews',
    title: 'Moderación de Opiniones y Reseñas de Clientes',
    badge: 'Reputación',
    summary: 'Cómo revisar y aprobar las calificaciones enviadas por los comensales antes de que se muestren públicamente.',
    steps: [
      'Revisar pendientes: En la pestaña "Opiniones", filtra por estado (Pendiente, Visible, Oculto) o calificación en estrellas (1 a 5).',
      'Publicar: Si la reseña es genuina y respetuosa, haz clic en "Publicar" para mostrarla en la carta y en /recomendaciones.',
      'Ocultar: Si contiene lenguaje inapropiado o spam, haz clic en "Ocultar".',
    ],
  },
  {
    id: 'qr-codes',
    category: 'qr',
    title: 'Generación y Descarga de Códigos QR para Mesas',
    badge: 'Mesas',
    summary: 'Cómo generar los códigos QR actualizados de tus mesas y descargarlos listos para imprimir.',
    steps: [
      'Generar códigos: En la pestaña "Mesas y QR", presiona "Generar Códigos QR" para crear las imágenes en alta resolución vinculadas al token único de cada mesa.',
      'Descargar individual o en lote: Descarga el PNG de una mesa específica o usa "Descargar Todos ↓" para bajar todas las mesas activas.',
      'Verificar antes de imprimir: Escanea el QR con un celular y confirma que abre la carta con el parámetro ?mesa=TOKEN correspondiente.',
    ],
    tips: [
      'Cada mesa usa un token único de seguridad para validar que el pedido proviene del establecimiento.',
      'Imprime los QR con un tamaño mínimo de 6 × 6 cm y buen contraste para lectura rápida con poca luz.',
    ],
  },
  {
    id: 'settings-store',
    category: 'settings',
    title: 'Configuración del Sitio, Marca, Colores y Datos Legales',
    badge: 'Ajustes',
    summary: 'Cómo personalizar toda la identidad visual, operación e información pública desde el menú lateral de Ajustes.',
    steps: [
      'Identidad y Marca: Cambia el Nombre del Sitio, sube el Ícono cuadrado (512×512 px para Favicon y PWA) y actualiza la Foto de Portada del Menú (Hero).',
      'Operación y Colores: Configura el número de WhatsApp para domicilios, el tiempo estimado de espera (ej: 15–20 min) y los Colores de Marca (primario y acento en Hex) sin tocar código.',
      'Negocio y Legal: Edita el eslogan y descripción bilingüe (Español / Inglés), dirección física, horarios, enlaces de redes sociales, razón social, NIT y correo de Habeas Data.',
    ],
    tips: [
      'Los cambios guardados en Ajustes revalidan la carta pública automáticamente en pocos segundos.',
    ],
  },
  {
    id: 'faq-offline',
    category: 'faq',
    title: '¿Qué hacer si se cae el Internet o falla el WiFi?',
    badge: 'Contingencia',
    summary: 'Procedimiento operativo ante interrupciones de conectividad en la cafetería.',
    steps: [
      'Carta offline (PWA): Quienes ya abrieron la carta pueden seguir consultando productos y precios aunque pierdan conexión temporalmente.',
      'Respaldo por WhatsApp: Si el WiFi local impide enviar comandas en vivo, los clientes pueden usar el pedido por WhatsApp con su carrito preformateado.',
      'Recuperación en Staff: Cuando vuelva el internet, presiona el botón "Refrescar" en la barra superior de Staff para sincronizar todas las comandas pendientes.',
    ],
  },
  {
    id: 'faq-roles',
    category: 'faq',
    title: 'Diferencias entre Roles (Owner, Manager y Staff)',
    badge: 'Seguridad',
    summary: 'Niveles de acceso y permisos dentro del panel administrativo.',
    steps: [
      'Staff / Barista: Operación diaria en "Actividad" (comandas, pagos y llamados), disponibilidad rápida del menú y moderación de opiniones.',
      'Manager: Además de la operación diaria, puede gestionar productos, variantes, modelos 3D, categorías, promociones, códigos QR y usuarios.',
      'Owner (Propietario): Control total del sistema, incluyendo administración de cuentas y toda la configuración en "Ajustes".',
    ],
  },
]

export default function HelpTab() {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [openTopicId, setOpenTopicId] = useState<string>('orders-flow')

  const filteredTopics = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    return HELP_TOPICS.filter((t) => {
      const matchCat = selectedCategory === 'all' || t.category === selectedCategory
      if (!matchCat) return false
      if (!q) return true
      return (
        t.title.toLowerCase().includes(q) ||
        t.badge.toLowerCase().includes(q) ||
        t.summary.toLowerCase().includes(q) ||
        t.steps.some((s) => s.toLowerCase().includes(q)) ||
        (t.tips?.some((tip) => tip.toLowerCase().includes(q)) ?? false)
      )
    })
  }, [searchQuery, selectedCategory])

  return (
    <div className="tab-pane help-tab-pane">
      <div style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: '1.6rem', marginBottom: 6 }}>Centro de Ayuda y Manuales de Operación</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem' }}>
          Guías actualizadas paso a paso para baristas y administradores: comandas, caja, catálogo, modelos 3D y ajustes de Yarumo Coffee.
        </p>
      </div>

      {/* Buscador de instructivos */}
      <div
        style={{
          background: 'var(--surface-card)',
          padding: 16,
          borderRadius: 16,
          border: '1px solid var(--border)',
          marginBottom: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div style={{ position: 'relative' }}>
          <input
            type="text"
            className="input"
            placeholder="Buscar en manuales (ej: 3D, glb, variantes, caja, pagos, wifi, roles)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              padding: '12px 16px',
              fontSize: '0.95rem',
              borderRadius: 12,
              border: '1px solid var(--border)',
              background: 'var(--surface)',
              color: 'var(--text)',
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Limpiar búsqueda"
              style={{
                position: 'absolute',
                right: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--text-muted)',
              }}
            >
              ✕
            </button>
          )}
        </div>

        {/* Filtros por tema */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {[
            { id: 'all', label: 'Todos' },
            { id: 'orders', label: 'Comandas y Caja' },
            { id: 'menu', label: 'Menú y Variantes' },
            { id: 'ar3d', label: 'Modelos 3D y AR' },
            { id: 'promotions', label: 'Promociones' },
            { id: 'reviews', label: 'Opiniones' },
            { id: 'qr', label: 'Mesas y QR' },
            { id: 'settings', label: 'Ajustes' },
            { id: 'faq', label: 'Preguntas Frecuentes' },
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              style={{
                padding: '6px 14px',
                borderRadius: 20,
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
                border: selectedCategory === cat.id ? '1.5px solid var(--ink)' : '1px solid var(--border)',
                background: selectedCategory === cat.id ? 'var(--ink)' : 'transparent',
                color: selectedCategory === cat.id ? 'var(--lime)' : 'var(--text)',
                transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease',
              }}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lista de temas interactiva (Accordion) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {filteredTopics.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
            <p>No se encontraron temas que coincidan con &quot;{searchQuery}&quot;.</p>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                setSearchQuery('')
                setSelectedCategory('all')
              }}
              style={{ marginTop: 12 }}
            >
              Ver todos los manuales
            </button>
          </div>
        ) : (
          filteredTopics.map((topic) => {
            const isOpen = openTopicId === topic.id
            return (
              <div
                key={topic.id}
                style={{
                  background: 'var(--surface-card)',
                  borderRadius: 16,
                  border: isOpen ? '1.5px solid var(--ink)' : '1px solid var(--border)',
                  overflow: 'hidden',
                  transition: 'border-color 0.2s ease',
                }}
              >
                {/* Cabecera del tema */}
                <button
                  type="button"
                  onClick={() => setOpenTopicId(isOpen ? '' : topic.id)}
                  style={{
                    width: '100%',
                    padding: '18px 20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 16,
                    background: 'transparent',
                    border: 'none',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        padding: '3px 8px',
                        borderRadius: 6,
                        background: 'rgba(24, 54, 47, 0.08)',
                        color: 'var(--text)',
                      }}
                    >
                      {topic.badge}
                    </span>
                    <strong style={{ fontSize: '1.05rem', color: 'var(--text)' }}>{topic.title}</strong>
                  </div>
                  <span
                    style={{
                      fontSize: '1.2rem',
                      color: 'var(--text-muted)',
                      transform: isOpen ? 'rotate(180deg)' : 'none',
                      transition: 'transform 0.2s ease',
                    }}
                  >
                    ▼
                  </span>
                </button>

                {/* Contenido desplegable */}
                {isOpen && (
                  <div
                    style={{
                      padding: '0 20px 20px',
                      borderTop: '1px solid var(--border)',
                      paddingTop: 16,
                    }}
                  >
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem', marginBottom: 16, lineHeight: 1.5 }}>
                      {topic.summary}
                    </p>

                    <h4 style={{ fontSize: '0.9rem', marginBottom: 10, color: 'var(--text)' }}>
                      Pasos del procedimiento:
                    </h4>
                    <ol style={{ paddingLeft: 20, margin: '0 0 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {topic.steps.map((step, idx) => (
                        <li key={idx} style={{ fontSize: '0.9rem', lineHeight: 1.5, color: 'var(--text)' }}>
                          {step}
                        </li>
                      ))}
                    </ol>

                    {topic.tips && topic.tips.length > 0 && (
                      <div
                        style={{
                          background: 'rgba(217, 232, 106, 0.1)',
                          border: '1px solid rgba(217, 232, 106, 0.35)',
                          padding: '12px 14px',
                          borderRadius: 10,
                          marginTop: 12,
                        }}
                      >
                        <strong style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text)', marginBottom: 4 }}>
                          Buenas prácticas del Barista:
                        </strong>
                        <ul style={{ paddingLeft: 18, margin: 0 }}>
                          {topic.tips.map((tip, idx) => (
                            <li key={idx} style={{ fontSize: '0.85rem', color: 'var(--text)' }}>
                              {tip}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>

      {/* Soporte y ayuda directa */}
      <div
        style={{
          marginTop: 32,
          padding: 20,
          background: 'var(--ink)',
          color: 'var(--cream)',
          borderRadius: 16,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div>
          <strong style={{ fontSize: '1.1rem', display: 'block', marginBottom: 4 }}>
            ¿Necesitas ayuda técnica adicional?
          </strong>
          <span style={{ fontSize: '0.9rem', opacity: 0.85 }}>
            Soporte técnico para el sistema de carta digital y comanderas de Yarumo Coffee.
          </span>
        </div>
        <a
          href="https://wa.me/573192208938?text=Hola,%20necesito%20soporte%20técnico%20con%20el%20sistema%20de%20Yarumo%20Coffee"
          target="_blank"
          rel="noreferrer"
          className="btn"
          style={{
            background: 'var(--lime)',
            color: 'var(--ink)',
            fontWeight: 800,
            padding: '10px 20px',
            borderRadius: 24,
            textDecoration: 'none',
          }}
        >
          💬 Contactar Soporte Técnico
        </a>
      </div>
    </div>
  )
}
